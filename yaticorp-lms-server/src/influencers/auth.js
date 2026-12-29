/**
 * Influencer sign-in (2026-11-24): Google (or Apple, 2026-12-29: apple.js) to sign up, then either of them or
 * email + password to sign in.
 *
 * The browser gets a Google access token (Google Identity Services, scope "openid email profile") and sends it
 * here. We check with Google that the token was issued to OUR client id, then read the account's profile.
 * A Google account with no influencer account yet gets a short-lived signed ticket that the registration form
 * sends back with the name, mobile number and password.
 */
const axios = require('axios');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Influencer = require('./model');
const Activity = require('./activity');
const apple = require('./apple');
const generateToken = require('../utils/generateToken');
const { validatePasswordStrength } = require('../middleware/validatePassword');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TICKET_KIND = 'influencer-signup';
// Compared against for unknown emails, so both answers take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// Its own OAuth client (INFLUENCER_GOOGLE_CLIENT_ID); the Drive integration's GOOGLE_CLIENT_ID is the fallback.
const clientId = () => process.env.INFLUENCER_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '';

class GoogleError extends Error {}

/** A Google access token → { sub, email, name, picture }, or throws GoogleError. */
const verifyGoogleToken = async (accessToken) => {
    if (!clientId()) throw new GoogleError('Google sign-in is not set up on this server.');
    if (typeof accessToken !== 'string' || accessToken.length < 20) throw new GoogleError('Google sign-in did not finish. Please try again.');
    let info;
    try {
        info = (await axios.get('https://oauth2.googleapis.com/tokeninfo', { params: { access_token: accessToken }, timeout: 8000 })).data;
    } catch {
        throw new GoogleError('Google could not confirm your sign-in. Please try again.');
    }
    if (info.aud !== clientId() && info.azp !== clientId()) throw new GoogleError('This Google sign-in was not made for this site.');
    const user = (await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 8000 })).data;
    if (!user?.sub || user.sub !== info.sub) throw new GoogleError('Google could not confirm your sign-in. Please try again.');
    if (!user.email || user.email_verified === false) throw new GoogleError('Your Google account needs a verified email address.');
    return { sub: user.sub, email: String(user.email).toLowerCase(), name: user.name || '', picture: user.picture || '' };
};

/** What the influencer's own screens get: never the password. */
// The platforms they linked, with the follower counts from the last channel check (verify.js), for their creator ID
// in the studio (2026-12-12). Only the count and whether the channel was found; the rest of the check stays with admins.
const PLATFORM_KEYS = ['youtube', 'instagram', 'linkedin', 'facebook'];
const channelsOf = (inf) => PLATFORM_KEYS
    .map((platform) => {
        const url = inf.profile?.socials?.[platform];
        if (!url) return null;
        const r = inf.verification?.results?.[platform];
        return {
            platform,
            url,
            followers: typeof r?.followers === 'number' ? r.followers : null,
            found: r?.status ? ['found', 'private'].includes(r.status) : null
        };
    })
    .filter(Boolean);

const view = (inf) => ({
    _id: inf._id,
    role: 'influencer',
    name: inf.name,
    email: inf.email,
    phone: inf.phone,
    googlePicture: inf.googlePicture,
    status: inf.status,
    profile: inf.profile,
    payoutDetails: inf.payoutDetails,
    submittedAt: inf.submittedAt,
    decidedAt: inf.decidedAt,
    rejectionReason: inf.rejectionReason,
    channels: channelsOf(inf),
    createdAt: inf.createdAt
});

// `how`: google | google_app (the mobile app's hand-off, handoff.js) | apple | password — kept in the activity log.
const welcome = async (req, res, inf, how) => {
    if (inf.active === false) return res.status(403).json({ code: 'ACCOUNT_INACTIVE', message: 'This influencer account is not active. Contact support.' });
    await Influencer.updateOne({ _id: inf._id }, { $set: { lastLoginAt: new Date() } });
    Activity.record({ influencer: inf, req, action: 'signin', details: { with: how } });
    return res.json({ ...view(inf), token: generateToken(inf._id, 'influencer') });
};

/** Every influencer route: a token with role 'influencer', for an account still on. */
const protectInfluencer = async (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ message: 'Not authorized, no token' });
    try {
        const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
        if (decoded.role !== 'influencer') return res.status(401).json({ message: 'Not authorized as an influencer' });
        const inf = await Influencer.findById(decoded.id);
        if (!inf || inf.active === false) return res.status(401).json({ message: 'Not authorized or account inactive' });
        const changed = inf.passwordChangedAt;
        if (changed && typeof decoded.iat === 'number' && decoded.iat * 1000 < changed.getTime() - 1000) {
            return res.status(401).json({ code: 'PASSWORD_CHANGED', message: 'Your password was changed. Please sign in again.' });
        }
        // A super admin looking at this creator's dashboard (adminAccess, below): they read everything and change
        // nothing. A quote is a signed document and the payout details say where money goes, so neither can be
        // sent or changed in the creator's name.
        if (decoded.impersonatedBy) {
            if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return res.status(403).json({ code: 'ADMIN_VIEW', message: 'You are viewing this creator’s dashboard as an administrator. Changes are turned off.' });
            req.adminView = String(decoded.impersonatedBy);
        }
        req.influencer = inf;
        // When this session was signed in: a moment ago stands in for the password when deleting the account (deletion.js).
        req.signedInAt = typeof decoded.iat === 'number' ? decoded.iat * 1000 : 0;
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') return res.status(401).json({ message: 'Session expired' });
        return res.status(401).json({ message: 'Not authorized, token invalid' });
    }
};

/**
 * GET /auth/config — what the browser needs to start sign-in: the Google client id, and Apple's Services ID
 * when the website offers Apple too ('' when it does not; the iOS app needs none).
 */
const config = (req, res) => res.json({ googleClientId: clientId(), appleClientId: apple.serviceId() });

// The sign-up ticket's provider, in words.
const PROVIDERS = { google: { field: 'googleId', label: 'Google', account: 'Google account' }, apple: { field: 'appleId', label: 'Apple', account: 'Apple ID' } };

/**
 * POST /auth/google { accessToken } — signs in an existing influencer, or answers
 * { needsRegistration, ticket, email, name, picture } for a Google account that has none yet.
 */
const google = async (req, res) => {
    try {
        const g = await verifyGoogleToken(req.body?.accessToken);
        const existing = await Influencer.findOne({ $or: [{ googleId: g.sub }, { email: g.email }] });
        if (existing) {
            // An account made with Apple, under the email Google has verified: the same person, so Google now opens it too.
            if (!existing.googleId) {
                await Influencer.updateOne({ _id: existing._id }, { $set: { googleId: g.sub, ...(existing.googlePicture ? {} : { googlePicture: g.picture }) } });
                existing.googleId = g.sub;
            }
            if (existing.googleId !== g.sub) return res.status(409).json({ code: 'EMAIL_TAKEN', message: 'This email already has an influencer account with another Google login.' });
            return welcome(req, res, existing, /\/handoff\//.test(req.originalUrl || '') ? 'google_app' : 'google');
        }
        const ticket = jwt.sign({ kind: TICKET_KIND, provider: 'google', ...g }, process.env.JWT_SECRET, { expiresIn: '30m' });
        return res.json({ needsRegistration: true, provider: 'google', ticket, email: g.email, name: g.name, picture: g.picture });
    } catch (error) {
        if (error instanceof GoogleError) return res.status(400).json({ code: 'GOOGLE_FAILED', message: error.message });
        console.error('[influencer] google sign-in failed:', error.message);
        return res.status(500).json({ message: 'Google sign-in failed just now. Please try again.' });
    }
};

/** POST /auth/apple/start — a nonce for one Apple sign-in: { nonce } goes to Apple, { proof } comes back with its token. */
const appleStart = (req, res) => res.json(apple.newNonce());

/**
 * POST /auth/apple { identityToken, proof, name? } — as /auth/google, for an Apple ID. Apple gives the name
 * to the app only, and only the first time, so the app passes it along to pre-fill the account form.
 */
const appleSignIn = async (req, res) => {
    try {
        const a = await apple.verifyAppleToken(req.body?.identityToken, req.body?.proof);
        // Kept so that deleting the account can revoke Apple's tokens ('' until that is set up: apple.js).
        const grant = await apple.grantFor(req.body?.authorizationCode, req.body?.identityToken, req.body?.redirectUri);
        const mine = await Influencer.findOne({ appleId: a.sub });
        if (mine) {
            if (grant) await Influencer.updateOne({ _id: mine._id }, { $set: { appleGrant: grant } });
            return welcome(req, res, mine, 'apple');
        }
        if (!a.email) return res.status(400).json({ code: 'APPLE_FAILED', message: 'Apple did not share a verified email for this Apple ID, so an account cannot be created with it. Use Google or your email instead.' });
        const sameEmail = await Influencer.findOne({ email: a.email });
        if (sameEmail) {
            if (sameEmail.appleId) return res.status(409).json({ code: 'EMAIL_TAKEN', message: 'This email already has an influencer account with another Apple ID.' });
            // An account made with Google, under the email Apple has verified: the same person, so Apple now opens it too.
            await Influencer.updateOne({ _id: sameEmail._id }, { $set: { appleId: a.sub, ...(grant ? { appleGrant: grant } : {}) } });
            return welcome(req, res, sameEmail, 'apple');
        }
        const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
        // The grant rides in the ticket (sealed: the browser cannot read it) until the account exists.
        const ticket = jwt.sign({ kind: TICKET_KIND, provider: 'apple', sub: a.sub, email: a.email, name, picture: '', ...(grant ? { grant } : {}) }, process.env.JWT_SECRET, { expiresIn: '30m' });
        return res.json({ needsRegistration: true, provider: 'apple', ticket, email: a.email, name, picture: '', privateEmail: a.privateEmail });
    } catch (error) {
        if (error instanceof apple.AppleError) return res.status(400).json({ code: 'APPLE_FAILED', message: error.message });
        if (error?.code === 11000) return res.status(409).json({ code: 'EMAIL_TAKEN', message: 'This Apple ID already has an influencer account.' });
        console.error('[influencer] apple sign-in failed:', error.message);
        return res.status(500).json({ message: 'Apple sign-in failed just now. Please try again.' });
    }
};

/** POST /auth/register { ticket, name, phone, password } — the account, after Google or Apple. */
const register = async (req, res) => {
    try {
        const b = req.body || {};
        let g;
        try {
            g = jwt.verify(String(b.ticket || ''), process.env.JWT_SECRET);
            if (g.kind !== TICKET_KIND) throw new Error('wrong ticket');
        } catch {
            return res.status(400).json({ code: 'TICKET_EXPIRED', message: 'Your sign-in expired. Continue with Google or Apple again.' });
        }
        const via = PROVIDERS[g.provider] || PROVIDERS.google;
        const TAKEN = { code: 'ACCOUNT_EXISTS', message: `This ${via.account} is already registered. Sign in instead.` };
        const name = String(b.name ?? '').trim();
        const phone = String(b.phone ?? '').trim();
        const password = typeof b.password === 'string' ? b.password : '';
        if (name.length < 2 || name.length > 80) return res.status(400).json({ field: 'name', message: 'Please enter your full name.' });
        const phoneDigits = phone.replace(/\D/g, '');
        if (!/^\+?[\d\s().-]+$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) return res.status(400).json({ field: 'phone', message: 'Please enter a valid mobile number.' });
        const weak = validatePasswordStrength(password);
        if (weak) return res.status(400).json({ field: 'password', message: weak });
        if (!EMAIL_PATTERN.test(g.email)) return res.status(400).json({ message: `Your ${via.account} has no usable email.` });

        if (await Influencer.exists({ $or: [{ [via.field]: g.sub }, { email: g.email }] })) return res.status(409).json(TAKEN);
        const hash = await bcrypt.hash(password, await bcrypt.genSalt(10));
        const inf = await Influencer.create({
            [via.field]: g.sub, email: g.email, name, phone, password: hash, googlePicture: g.picture || '', lastLoginAt: new Date(),
            ...(g.provider === 'apple' && typeof g.grant === 'string' ? { appleGrant: g.grant } : {})
        });
        Activity.record({ influencer: inf, req, action: 'registered', details: { with: g.provider === 'apple' ? 'apple' : 'google' } });
        return res.status(201).json({ ...view(inf), token: generateToken(inf._id, 'influencer') });
    } catch (error) {
        if (error?.code === 11000) return res.status(409).json({ code: 'ACCOUNT_EXISTS', message: 'This account is already registered. Sign in instead.' });
        console.error('[influencer] registration failed:', error.message);
        return res.status(500).json({ message: 'Your account could not be created just now. Please try again.' });
    }
};

/** POST /auth/login { email, password }. */
const login = async (req, res) => {
    try {
        const email = String(req.body?.email ?? req.body?.login ?? '').trim().toLowerCase();
        const password = req.body?.password;
        if (!email || typeof password !== 'string' || !password) return res.status(400).json({ message: 'Enter your email and password.' });
        // One message for an unknown email and a wrong password, so emails can't be probed (2026-11-27).
        const WRONG = { code: 'WRONG_LOGIN', message: 'Wrong email or password. Or continue with Google or Apple.' };
        const inf = await Influencer.findOne({ email });
        if (!inf) { await bcrypt.compare(password, DUMMY_HASH); return res.status(401).json(WRONG); }
        if (inf.lockedUntil && inf.lockedUntil > new Date()) {
            return res.status(429).json({ code: 'LOCKED', message: 'Too many wrong tries. Try again in 15 minutes, or continue with Google or Apple.' });
        }
        if (!(await bcrypt.compare(password, inf.password))) {
            const n = (inf.failedLogins || 0) + 1;
            await Influencer.updateOne({ _id: inf._id }, { $set: n >= 5 ? { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) } : { failedLogins: n } });
            if (n >= 5) Activity.record({ influencer: inf, req, action: 'locked' });
            return res.status(401).json(WRONG);
        }
        if (inf.failedLogins || inf.lockedUntil) await Influencer.updateOne({ _id: inf._id }, { $set: { failedLogins: 0, lockedUntil: null } });
        return welcome(req, res, inf, 'password');
    } catch (error) {
        console.error('[influencer] sign-in failed:', error.message);
        return res.status(500).json({ message: 'Sign-in failed just now. Please try again.' });
    }
};

/**
 * POST /auth/admin-access/exchange { code } — the super admin's one-time code (insights.js, "Open dashboard" on
 * Admin → Influencers → Creators) for a two-hour look at the creator's own portal, as students' and teachers'
 * dashboards open. Not a sign-in by the creator: lastLoginAt and the activity log are left alone, and the
 * session can only read (protectInfluencer). Claimed and spent in one update.
 */
const adminAccess = async (req, res) => {
    try {
        const { hashAccessCode, ADMIN_VIEW_SESSION } = require('../controllers/adminUserController');
        const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
        const gone = () => res.status(410).json({ code: 'ACCESS_CODE_INVALID', message: 'This link has expired or was already used. Go back to the admin panel and press Open dashboard again.' });
        if (!code || code.length > 100) return gone();
        const grant = await require('../models/AdminAccessCode').findOneAndUpdate(
            { codeHash: hashAccessCode(code), usedAt: null, expiresAt: { $gt: new Date() }, kind: 'influencer' },
            { $set: { usedAt: new Date() } },
            { returnDocument: 'after' }
        ).lean();
        if (!grant) return gone();
        const [inf, admin] = await Promise.all([Influencer.findById(grant.userId), require('../models/Admin').findById(grant.adminId).select('name email role')]);
        if (!admin || admin.role !== 'superadmin') return gone();
        if (!inf) return res.status(404).json({ message: 'That creator’s account no longer exists.' });
        if (inf.active === false) return res.status(400).json({ message: 'This account is suspended. Reactivate it to open the dashboard.' });
        const token = jwt.sign({ id: inf._id, role: 'influencer', impersonatedBy: String(admin._id) }, process.env.JWT_SECRET, { expiresIn: ADMIN_VIEW_SESSION });
        console.log(`[admin] ${admin.name || admin.email} (${admin._id}) opened the dashboard of influencer ${inf._id}`);
        return res.json({ ...view(inf), token, viewedBy: grant.adminName || admin.name || 'Super Admin' });
    } catch (error) {
        console.error('[influencer] admin access failed:', error.message);
        return res.status(500).json({ message: 'Could not open the dashboard just now.' });
    }
};

module.exports = { config, google, appleStart, appleSignIn, register, login, adminAccess, protectInfluencer, view };
