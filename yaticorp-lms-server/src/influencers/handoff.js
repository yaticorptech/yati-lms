/**
 * Google sign-in for influencers in the mobile app (2026-12-09). Google refuses to sign in inside an
 * app's web view, so the app hands the sign-in to the phone's browser and waits for the answer here:
 *
 *   POST /auth/handoff                      the app: a new hand-off → { id, secret, expiresIn }
 *   POST /auth/handoff/:id/complete         the website, in the phone's browser: { accessToken } from
 *                                           Google; checked exactly as POST /auth/google, answer kept
 *   GET  /auth/handoff/:id?secret=…         the app, every few seconds: { pending } until the answer is
 *                                           there, then { result } (the /auth/google answer), once
 *
 * The id travels in the browser's address, so it only lets the website deliver an answer; reading the
 * answer needs the secret, which never leaves the app. Kept in memory for 10 minutes (no collection:
 * the cluster is at its collection limit); a server restart means "try again".
 */
const crypto = require('crypto');
const { google } = require('./auth');

const TTL = 10 * 60 * 1000;
const MAX = 5000;
const waiting = new Map();   // id → { secret, at, result }

const sweep = () => {
    const now = Date.now();
    for (const [id, h] of waiting) if (now - h.at > TTL) waiting.delete(id);
};
const live = (id) => {
    const h = waiting.get(String(id || ''));
    if (!h) return null;
    if (Date.now() - h.at > TTL) { waiting.delete(String(id)); return null; }
    return h;
};
const EXPIRED = { code: 'HANDOFF_EXPIRED', message: 'This sign-in expired. Go back to the app and tap Continue with Google again.' };
const sameSecret = (a, b) => {
    const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || ''));
    return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};

const start = (_req, res) => {
    sweep();
    if (waiting.size >= MAX) return res.status(503).json({ message: 'Too many sign-ins at once. Please try again in a minute.' });
    const id = crypto.randomBytes(16).toString('hex');
    const secret = crypto.randomBytes(24).toString('hex');
    waiting.set(id, { secret, at: Date.now(), result: null });
    return res.status(201).json({ id, secret, expiresIn: TTL / 1000 });
};

const complete = async (req, res) => {
    const h = live(req.params.id);
    if (!h) return res.status(410).json(EXPIRED);
    if (h.result) return res.json({ ok: true, needsRegistration: !!h.result.needsRegistration });
    // The same checks and answers as POST /auth/google, caught instead of sent.
    let status = 200;
    let body = null;
    const capture = { status(code) { status = code; return capture; }, json(b) { body = b; return capture; } };
    await google(req, capture);
    if (status >= 300 || !body) return res.status(status >= 300 ? status : 500).json(body || { message: 'Google sign-in failed just now. Please try again.' });
    h.result = body;
    return res.json({ ok: true, needsRegistration: !!body.needsRegistration });
};

const poll = (req, res) => {
    const h = live(req.params.id);
    if (!h || !sameSecret(h.secret, req.query.secret)) return res.status(410).json(EXPIRED);
    if (!h.result) return res.json({ pending: true });
    waiting.delete(String(req.params.id));
    return res.json({ result: h.result });
};

module.exports = { start, complete, poll };
