/**
 * Sign in with Apple for influencers (2026-12-29), beside Google's (auth.js).
 *
 * The iPhone/iPad app shows Apple's own sheet, the website Apple's pop-up; both end with an identity token:
 * a JWT signed by Apple. We check its signature against Apple's published keys, that it was issued for OUR
 * app (the bundle id) or website (the Services ID), and that it carries the nonce we handed out a moment ago,
 * so a token from an earlier sign-in cannot be sent again.
 *
 *   APPLE_BUNDLE_ID    the iOS app's bundle id(s), comma separated. Default: com.yaticorp.x3
 *   APPLE_SERVICE_ID   the Services ID for the website's button. Unset: the website shows no Apple button.
 *
 * Deleting an account (deletion.js): Apple expects the app to revoke the person's Sign in with Apple tokens,
 * so the app leaves their Apple ID's list of apps. That needs a key of ours, from the Apple Developer account
 * (Certificates, IDs & Profiles → Keys → a key with "Sign in with Apple" turned on):
 *
 *   APPLE_TEAM_ID      the developer team's ID (10 characters)
 *   APPLE_KEY_ID       that key's ID (10 characters)
 *   APPLE_PRIVATE_KEY  the contents of its .p8 file (line breaks may be written as \n)
 *
 * With the three set, each Apple sign-in swaps Apple's one-time authorization code for a refresh token, kept
 * sealed on the account (appleGrant), and deleting the account revokes it. Without them nothing is kept and
 * nothing is revoked: sign-in and deletion work the same otherwise.
 */
const crypto = require('crypto');
const axios = require('axios');
const jwt = require('jsonwebtoken');

const { seal, open } = require('../jobboard/utils/secretBox');

const ISSUER = 'https://appleid.apple.com';
const KEYS_URL = 'https://appleid.apple.com/auth/keys';
const TOKEN_URL = 'https://appleid.apple.com/auth/token';
const REVOKE_URL = 'https://appleid.apple.com/auth/revoke';
const KEYS_TTL = 60 * 60 * 1000;
const NONCE_KIND = 'influencer-apple-nonce';

class AppleError extends Error {}

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const serviceId = () => String(process.env.APPLE_SERVICE_ID || '').trim();
/** Who an identity token may have been issued for. */
const audiences = () => [...new Set([...list(process.env.APPLE_BUNDLE_ID || 'com.yaticorp.x3'), serviceId()].filter(Boolean))];

// Apple's signing keys, by key id. Apple rotates them, so an unknown id refetches (at most once a minute).
let keys = { at: 0, byKid: new Map() };
const loadKeys = async (force = false) => {
    if (!force && keys.byKid.size && Date.now() - keys.at < KEYS_TTL) return keys.byKid;
    const { data } = await axios.get(KEYS_URL, { timeout: 8000 });
    const byKid = new Map();
    for (const k of data?.keys || []) {
        if (k?.kty === 'RSA' && k.kid) byKid.set(k.kid, crypto.createPublicKey({ key: k, format: 'jwk' }));
    }
    if (!byKid.size) throw new Error('Apple published no signing keys');
    keys = { at: Date.now(), byKid };
    return byKid;
};
const keyFor = async (kid) => {
    const known = (await loadKeys()).get(kid);
    if (known || Date.now() - keys.at < 60 * 1000) return known || null;
    return (await loadKeys(true)).get(kid) || null;
};

/** A nonce for one sign-in: `nonce` goes to Apple, `proof` comes back to us with Apple's token. Ten minutes. */
const newNonce = () => {
    const nonce = crypto.randomBytes(16).toString('hex');
    return { nonce, proof: jwt.sign({ kind: NONCE_KIND, nonce }, process.env.JWT_SECRET, { expiresIn: '10m' }) };
};

const truthy = (v) => v === true || v === 'true';

/**
 * Apple's identity token + our nonce proof → { sub, email, privateEmail }, or throws AppleError.
 * `email` is '' when Apple shared none, or one it has not verified.
 */
const verifyAppleToken = async (identityToken, proof) => {
    const AGAIN = 'Apple could not confirm your sign-in. Please try again.';
    if (typeof identityToken !== 'string' || identityToken.length < 20 || identityToken.length > 8000) throw new AppleError('Apple sign-in did not finish. Please try again.');
    let expected;
    try {
        expected = jwt.verify(String(proof || ''), process.env.JWT_SECRET);
        if (expected.kind !== NONCE_KIND || !expected.nonce) throw new Error('wrong proof');
    } catch {
        throw new AppleError('Your Apple sign-in took too long. Tap Continue with Apple again.');
    }
    const header = jwt.decode(identityToken, { complete: true })?.header;
    if (!header?.kid || header.alg !== 'RS256') throw new AppleError(AGAIN);
    let key;
    try { key = await keyFor(header.kid); } catch { throw new AppleError('Apple could not be reached to confirm your sign-in. Please try again.'); }
    if (!key) throw new AppleError(AGAIN);
    let claims;
    try {
        claims = jwt.verify(identityToken, key, { algorithms: ['RS256'], issuer: ISSUER, audience: audiences() });
    } catch (e) {
        throw new AppleError(/audience/i.test(e.message || '') ? 'This Apple sign-in was not made for this app.' : AGAIN);
    }
    if (!claims.sub || claims.nonce !== expected.nonce) throw new AppleError(AGAIN);
    const email = claims.email && truthy(claims.email_verified) ? String(claims.email).toLowerCase() : '';
    return { sub: String(claims.sub), email, privateEmail: truthy(claims.is_private_email) };
};

// ── Revoking on account deletion ────────────────────────────────────────────
const canRevoke = () => !!(process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY);
const privateKey = () => {
    const k = String(process.env.APPLE_PRIVATE_KEY).replace(/\\n/g, '\n').trim();
    return k.includes('BEGIN') ? k : `-----BEGIN PRIVATE KEY-----\n${k}\n-----END PRIVATE KEY-----`;
};
/** The "client secret" Apple's token endpoints ask for: a five-minute JWT signed with our key, for one client id. */
const clientSecret = (clientId) => jwt.sign({}, privateKey(), {
    algorithm: 'ES256', keyid: process.env.APPLE_KEY_ID, issuer: process.env.APPLE_TEAM_ID, audience: ISSUER, subject: clientId, expiresIn: '5m'
});
const post = (url, fields) => axios.post(url, new URLSearchParams(fields).toString(), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 8000 });

/**
 * At sign-in: Apple's one-time authorization code → a refresh token, sealed with the client id it was issued
 * for (the app's bundle id or the website's Services ID: the token's audience). '' when revoking is not set up
 * or Apple refuses the code. Never throws: sign-in goes on without it. Call only with a token already verified.
 */
const grantFor = async (code, identityToken, redirectUri) => {
    if (!canRevoke() || typeof code !== 'string' || code.length < 10 || code.length > 2000) return '';
    try {
        const aud = jwt.decode(identityToken)?.aud;
        const clientId = audiences().find((a) => a === aud);
        if (!clientId) return '';
        // The website's pop-up names a return address; Apple wants the same one again here.
        const web = clientId === serviceId() && typeof redirectUri === 'string' && /^https:\/\/[^\s]{1,300}$/.test(redirectUri);
        const { data } = await post(TOKEN_URL, {
            client_id: clientId, client_secret: clientSecret(clientId), code, grant_type: 'authorization_code', ...(web ? { redirect_uri: redirectUri } : {})
        });
        return data?.refresh_token ? seal(JSON.stringify({ t: data.refresh_token, c: clientId })) : '';
    } catch (e) {
        console.warn('[influencer] apple code exchange failed:', e.response?.data?.error || e.message);
        return '';
    }
};

/**
 * On deletion: revoke what grantFor kept. Answers 'revoked', 'not_configured' (the three settings are missing),
 * 'no_token' (the account never signed in with Apple while they were set) or 'failed'. Never throws.
 */
const revokeGrant = async (grant) => {
    if (!canRevoke()) return 'not_configured';
    let kept = null;
    try { kept = JSON.parse(open(grant) || 'null'); } catch { /* unreadable: treated as none */ }
    if (!kept?.t || !kept?.c) return 'no_token';
    try {
        await post(REVOKE_URL, { client_id: kept.c, client_secret: clientSecret(kept.c), token: kept.t, token_type_hint: 'refresh_token' });
        return 'revoked';
    } catch (e) {
        console.warn('[influencer] apple revoke failed:', e.response?.data?.error || e.message);
        return 'failed';
    }
};

module.exports = { AppleError, verifyAppleToken, newNonce, serviceId, audiences, canRevoke, grantFor, revokeGrant };
