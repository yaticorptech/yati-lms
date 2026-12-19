/**
 * @description Student login with auto org detection from card number
 */
const User = require('../models/User');
const { findUserByCardNumber } = require('../utils/cardNumber');
const Enrollment = require('../models/Enrollment');
const generateToken = require('../utils/generateToken');
const jwt = require('jsonwebtoken');
const { deviceOf, admitDevice, replaceDevice, startSession } = require('../services/deviceGuard');
const { kindOf, byPhone, SHARED_PHONE, TOO_MANY_ON_PHONE, PASSWORD_NOT_SET } = require('../utils/signInLookup');

/** 409 with the devices in the way and a short ticket to swap one out (replaceDeviceLogin). */
const refuseDevice = (res, user, device, conflict) => res.status(409).json({
    code: 'DEVICE_LIMIT',
    message: `New device found. You can sign in on only 1 ${conflict.kind === 'mobile' ? 'mobile' : `computer${conflict.residential ? ' (2 with your residential card)' : ''}`} at a time.`,
    ...conflict,
    ticket: jwt.sign({ id: String(user._id), purpose: 'device-swap', did: device.deviceId }, process.env.JWT_SECRET, { expiresIn: '15m' })
});

/** A sign-in that got through: counted, joined to its organization, answered with the token. */
const finishLogin = async (req, res, user, extra = {}) => {
    const { deviceId } = deviceOf(req);
    // Counted before the response is shaped, so `loginCount` below is
    // this sign-in's number rather than the previous one — the client
    // uses it to tell a returning student from a brand new one.
    // A targeted $inc, not save(): save() validates the whole record,
    // and an older account missing a field today's schema requires
    // (a phone, say) failed it — so a right password answered 500.
    await User.updateOne({ _id: user._id }, { $inc: { loginCount: 1 } });
    const loginCount = (user.loginCount || 0) + 1;
    // A card an organization scanned in brings its student into it (organizations/services/cardLink.js).
    await require('../organizations/services/cardLink').joinByCard(user);

    res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        cardNumber: user.cardNumber,
        profilePicture: user.profilePicture || '',
        credits: user.credits || 0,
        // Saved with the rest on the device, so the Dashboard's
        // banner opens on the student's own level rather than on
        // "Level 1" until the profile has loaded.
        xp: user.xp || 0,
        level: user.level || 1,
        loginCount,
        role: 'student',
        token: generateToken(user._id, 'student', { did: deviceId, sid: await startSession(user) }),
        // A demo (presentation) card: the app keeps its compulsory prompts out of the way (2026-11-19).
        ...(require('../services/fullAccess').hasFullAccess(user) ? { demoCard: true } : {}),
        // A demo card's scan: the app then offers every dashboard (services/demoDashboards.js).
        ...extra
    });
};

/** Past the password: active, on an allowed device, then in. */
const admit = async (req, res, user) => {
    if (user.status !== 'active') return res.status(401).json({ message: 'User account is not active' });
    // Only 2 devices (services/deviceGuard.js): a new one past the limit is stopped here,
    // with what the student needs to swap it in.
    const device = deviceOf(req);
    const admitted = await admitDevice(user, device);
    if (!admitted.ok) return refuseDevice(res, user, device, admitted.conflict);
    return finishLogin(req, res, user);
};

// @desc    Auth user & get token
// @route   POST /api/auth/student/login  { login, password } — or { cardNumber, password } (older apps)
// @access  Public
//
// `login` is whatever was typed in the one sign-in box (2026-10-30): a card
// number or a mobile number (utils/signInLookup). A teacher's card or number
// is answered TEACHER_CARD / TEACHER_ACCOUNT, and the app signs in there.
const loginUser = async (req, res) => {
    const { password } = req.body;
    const typed = req.body.login ?? req.body.cardNumber;
    const k = kindOf(typed);

    try {
        if (k.kind === 'empty' || typeof password !== 'string' || !password) {
            return res.status(400).json({ message: 'Enter your card number or mobile number, and your password.' });
        }
        // No one signs in by email here (2026-10-31): students and teachers use a card or mobile number.
        if (k.kind === 'email') return res.status(401).json({ code: 'USE_CARD_OR_PHONE', message: 'Sign in with your card number or mobile number, not your email.' });

        if (k.kind === 'phone' || (k.kind === 'card-or-phone' && !(await findUserByCardNumber(k.value)) && !(await require('../teacher/auth').findTeacherByCard(k.value)) && !(await require('../parent/auth').findParentByCard(k.value)))) {
            const found = await byPhone(User, k.digits, password);
            if (found.account) return admit(req, res, found.account);
            if (found.shared) return res.status(409).json({ code: 'PHONE_SHARED', message: SHARED_PHONE });
            if (found.tooMany) return res.status(409).json({ code: 'PHONE_SHARED', message: TOO_MANY_ON_PHONE });
            // Not a student's number with this password: a teacher's, perhaps.
            const teacher = await byPhone(require('../teacher/models').Teacher, k.digits, password);
            if (teacher.account || teacher.shared) return res.status(401).json({ code: 'TEACHER_ACCOUNT', message: 'This is a teacher account.' });
            if (teacher.pending && !found.wrongPassword) return res.status(401).json({ code: 'PASSWORD_NOT_SET', message: PASSWORD_NOT_SET });
            // A parent's mobile number (2026-11-19), often the child's too: the app tries the parent sign-in, which says
            // "wrong password" itself if that is not it either.
            if (k.digits.length >= 10 && await require('../models/Card').exists({ 'parent.password': { $exists: true }, 'parent.phone': { $regex: `${k.digits.slice(-10).split('').join('\\D*')}$` } })) {
                return res.status(401).json({ code: 'PARENT_ACCOUNT', message: 'This is a parent account.' });
            }
            if (found.wrongPassword || teacher.wrongPassword) return res.status(401).json({ code: 'WRONG_PASSWORD', message: 'Wrong password. Try again, or use Forgot password.' });
            // A 12-digit entry may be either (2026-11-16: an unknown card was told "mobile number").
            return res.status(401).json({ code: 'NO_ACCOUNT', message: k.kind === 'card-or-phone'
                ? 'No account found with this card number or mobile number. Check it, or sign up.'
                : 'No account found with this mobile number. Check the number, use your card number, or sign up.' });
        }

        const cardNumber = k.value;
        const user = await findUserByCardNumber(cardNumber);

        if (user && (await user.matchPassword(password))) {
            return admit(req, res, user);
        } else if (!user && await require('../teacher/auth').findTeacherByCard(cardNumber)) {
            // A teacher's card: the app signs in on the teacher side.
            res.status(401).json({ code: 'TEACHER_CARD', message: 'This card is registered to a teacher account.' });
        } else if (!user && await require('../parent/auth').findParentByCard(cardNumber)) {
            // A parent's card (2026-11-19): the app signs in on the parent side.
            res.status(401).json({ code: 'PARENT_CARD', message: 'This card is registered to a parent account.' });
        } else if (user) {
            // The card is right: say it is the password, so they reset it rather than re-scan.
            res.status(401).json({ code: 'WRONG_PASSWORD', message: 'Wrong password. Try again, or use Forgot password.' });
        } else {
            res.status(401).json({ code: 'NO_ACCOUNT', message: 'No account found with this card number or mobile number. Check it, or sign up.' });
        }
    } catch (error) {
        // The details stay in the server's log, not in the student's browser (2026-11-16).
        console.error('[auth] sign-in failed:', error);
        res.status(500).json({ message: 'Could not sign you in just now. Please try again.' });
    }
};

// @desc    Get user profile & enrollments
// @route   GET /api/user/profile
// @access  Private/User
const getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('-password');
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        await tidyStoredEmail(user);

        // Fetch user enrollments and populate related courses or bundles
        const enrollments = await Enrollment.find({ userId: req.user._id })
            .populate('courseId', 'title thumbnail isPublished')
            .populate('bundleId', 'title thumbnail isPublished');

        // The number in the card's QR code: on the account, or else the card's own record.
        let qrNumber = user.qrNumber || '';
        if (!qrNumber && user.cardNumber) {
            qrNumber = (await require('../models/Card').findOne({ CardNumber: String(user.cardNumber).trim() }).select('qrCodeNumber').lean())?.qrCodeNumber || '';
        }

        // ?career=1 (Career Path's pages): its own XP and level as well (rewards/services/xpService.js careerXpOf).
        const career = req.query.career === '1' ? await require('../rewards/services/xpService').careerXpOf(user._id).catch(() => null) : null;
        res.json({
            user: { ...user.toObject(), qrNumber, ...(require('../services/fullAccess').hasFullAccess(user) ? { demoCard: true } : {}), ...(career ? { careerXp: career.xp, careerLevel: career.level } : {}) },
            enrollments
        });
    } catch (error) {
        console.error('[profile] read failed:', error.message);
        res.status(500).json({ message: 'Server error' });
    }
};

// Emails are kept trimmed and lower-case, as sign-up stores them, and no two
// accounts may share one in any mix of capitals. The database's own unique
// index only refuses an exact match, so the comparison is made here.
const EMAIL_TAKEN = 'An account already uses this email address. Use another one.';
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const emailTaken = (email, exceptId) =>
    User.exists({ email: new RegExp(`^\\s*${escapeRegExp(email)}\\s*$`, 'i'), _id: { $ne: exceptId } });

// An older account — or one whose email was edited before the profile save
// tidied it — may still hold capitals or spaces. Put right on read, unless
// another account already has the tidy form: two accounts sharing an address
// are left for an administrator, never merged by guesswork.
const tidyStoredEmail = async (user) => {
    const clean = String(user.email || '').trim().toLowerCase();
    if (!clean || clean === user.email) return;
    if (await emailTaken(clean, user._id)) return;
    try {
        await User.updateOne({ _id: user._id }, { $set: { email: clean } });
        user.email = clean;
    } catch { /* taken in the meantime: left as it was */ }
};

// The same rules as the Edit Profile form. They were only ever checked in the
// browser, so a request made any other way saved a name of spaces, "abc" as a
// phone or an email with no @. Only the fields sent are checked: the photo
// picker sends the picture alone.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARACTERS = /^\+?[\d\s().-]+$/;
const readDetails = (body) => {
    const changes = {};
    const errors = {};
    if (body.name !== undefined) {
        const name = String(body.name ?? '').trim();
        if (!name) errors.name = 'Name is required';
        else if (name.length < 2) errors.name = 'Name must be at least 2 characters';
        else if (name.length > 60) errors.name = 'Name must be 60 characters or less';
        else changes.name = name;
    }
    if (body.email !== undefined) {
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!email) errors.email = 'Email is required';
        else if (email.length > 254 || !EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address (e.g. name@domain.com)';
        else changes.email = email;
    }
    if (body.phone !== undefined) {
        const phone = String(body.phone ?? '').trim();
        const digits = phone.replace(/\D/g, '').length;
        if (!phone) errors.phone = 'Phone number is required';
        else if (!PHONE_CHARACTERS.test(phone) || digits < 7 || digits > 15) errors.phone = 'Phone must be 7–15 digits (international format supported, e.g. +91 98765 43210)';
        else changes.phone = phone;
    }
    return { changes, errors };
};

// Pictures set through the plain profile update must be one of the avatar
// illustrations bundled with the student app, a DiceBear avatar, or a
// Cloudinary upload we already hold — never empty: a profile picture is
// compulsory, so it can be changed but not removed.
// Anything else could turn the avatar into a link to any image online.
// Bundled avatars arrive as a relative path; when FRONTEND_URL is set they
// are stored absolute so the admin panel, on its own origin, can show them.
const ALLOWED_PICTURE_HOSTS = ['api.dicebear.com', 'res.cloudinary.com'];
// The avatar files shipped with the student app. The extension is open
// because the artwork has been re-encoded before (PNG → JPEG) and a picture
// a student already saved must keep working across that change.
const BUNDLED_AVATAR = /^\/avatars\/(boys|girls|kids|elders)\/([1-9]|1\d)\.(png|jpe?g|webp)$/i;
const frontendHost = () => {
    try { return new URL(process.env.FRONTEND_URL).hostname; } catch { return null; }
};
/** A ready-made avatar (bundled illustration or DiceBear), not a real photo. */
const isAvatarPicture = (value) => {
    const v = String(value || '');
    if (/api\.dicebear\.com/i.test(v)) return true;
    try { return BUNDLED_AVATAR.test(new URL(v, 'http://x').pathname); } catch { return false; }
};
const normalizePictureUrl = (value) => {
    if (value === '') return '';
    if (BUNDLED_AVATAR.test(value)) {
        const base = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
        return base ? `${base}${value}` : value;
    }
    try {
        const url = new URL(value);
        const hosts = [...ALLOWED_PICTURE_HOSTS, frontendHost()].filter(Boolean);
        if (url.protocol !== 'https:' && url.hostname !== frontendHost()) return null;
        if (!hosts.includes(url.hostname)) return null;
        if (url.hostname === frontendHost() && !BUNDLED_AVATAR.test(url.pathname)) return null;
        return value;
    } catch {
        return null;
    }
};

// @desc    Update user profile
// @route   PUT /api/user/profile
// @access  Private/User
const updateUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('email organizationId cardNumber').lean();
        if (!user) return res.status(404).json({ message: 'User not found' });
        // A demo (presentation) card is in the demo organisation only to show it: no photo in uniform is asked of it (2026-11-19).
        const demoCard = require('../services/fullAccess').hasFullAccess(user);

        if (req.body.profilePicture !== undefined) {
            const pic = normalizePictureUrl(String(req.body.profilePicture || '').trim());
            // In an institution (2026-11-16) the picture is their real photo in uniform: it is the one on
            // the admit card and marks card, so a ready-made avatar is refused.
            if (pic && user.organizationId && !demoCard && isAvatarPicture(pic)) {
                return res.status(400).json({ code: 'UNIFORM_PHOTO_REQUIRED', message: 'Your institution needs your real photo in uniform. Please upload a photo instead of an avatar.' });
            }
            if (pic === '') {
                return res.status(400).json({ message: 'A profile picture is required. Upload a photo or choose an avatar.' });
            }
            if (pic === null) {
                return res.status(400).json({ message: 'Profile picture must be an uploaded photo or a chosen avatar' });
            }
        }
        const { changes, errors } = readDetails(req.body);
        const wrong = Object.keys(errors);
        if (wrong.length) return res.status(400).json({ message: errors[wrong[0]], field: wrong[0], errors });
        if (req.body.profilePicture !== undefined) changes.profilePicture = normalizePictureUrl(String(req.body.profilePicture).trim());

        // Another student's address, in any capitals, is refused in words.
        // It used to reach the database's unique index and come back as a
        // 500 "Server error" carrying the raw duplicate-key text.
        if (changes.email && changes.email !== user.email && await emailTaken(changes.email, user._id)) {
            return res.status(400).json({ field: 'email', code: 'EMAIL_TAKEN', message: EMAIL_TAKEN });
        }

        // No password here. It used to be taken as-is — no current
        // password asked for, no strength rules, and no end to other
        // sessions. Changing it is PUT /api/user/update-password's job.

        // Only the fields sent are written, in one targeted update: save()
        // validated the whole record, so an older account missing a field
        // today's schema requires could not change anything at all.
        const updatedUser = Object.keys(changes).length
            ? await User.findByIdAndUpdate(user._id, { $set: changes }, { returnDocument: 'after' })
            : await User.findById(user._id);

        // No token either. A fresh thirty-day one came back with every
        // save, and the photo picker kept it — so a superadmin's two-hour
        // view-as-student turned into a month-long session. The token the
        // student already holds is unchanged by a profile edit.
        res.json({
            _id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
            phone: updatedUser.phone,
            cardNumber: updatedUser.cardNumber,
            profilePicture: updatedUser.profilePicture || '',
            credits: updatedUser.credits || 0,
            xp: updatedUser.xp || 0,
            level: updatedUser.level || 1,
            role: 'student'
        });
    } catch (error) {
        // Two saves racing for the same address: the index has the last word.
        if (error?.code === 11000 && error.keyPattern?.email) {
            return res.status(400).json({ field: 'email', code: 'EMAIL_TAKEN', message: EMAIL_TAKEN });
        }
        console.error('[profile] update failed:', error.message);
        res.status(500).json({ message: 'Your details could not be saved just now. Please try again.' });
    }
};

// @desc    Upload / update profile picture (server-side → Bunny Storage → MongoDB)
// @route   POST /api/user/profile/picture
// @access  Private/User
// Stored on Bunny, where the platform's other images live. It was Cloudinary,
// until that account was disabled ("401 disabled customer") and every upload
// failed. The student app crops the photo square and shrinks it first.
const uploadProfilePicture = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No image file provided' });
        }

        // Looked up at call time, so a test can stand in for the storage.
        const { uploadToBunny } = require('../utils/bunnyStorage');
        const profilePicture = await uploadToBunny(req.file.buffer, 'profile.jpg', 'profile-pictures');

        // Save URL to MongoDB
        const user = await User.findByIdAndUpdate(
            req.user._id,
            { profilePicture },
            { new: true }
        );

        res.json({ profilePicture: user.profilePicture });
    } catch (error) {
        console.error('Profile picture upload error:', error.message);
        res.status(502).json({ message: 'Your photo could not be saved just now. Please try again, or pick an avatar.' });
    }
};

// @desc    Remove one device (the yearly removal) and sign in on this one in its place
// @route   POST /api/auth/student/login/replace-device
// @access  Public, with the ticket from a DEVICE_LIMIT refusal
const replaceDeviceLogin = async (req, res) => {
    try {
        const { ticket, removeDeviceId } = req.body || {};
        let claim;
        try { claim = jwt.verify(String(ticket || ''), process.env.JWT_SECRET); } catch { claim = null; }
        if (!claim || claim.purpose !== 'device-swap') return res.status(401).json({ message: 'That took too long. Sign in again.' });
        const device = deviceOf(req);
        if (device.deviceId !== claim.did) return res.status(401).json({ message: 'Sign in again on this device.' });
        const user = await User.findById(claim.id);
        if (!user || user.status !== 'active') return res.status(401).json({ message: 'User account is not active' });
        const done = await replaceDevice(user._id, String(removeDeviceId || ''), device);
        if (done.error) return res.status(done.status).json({ message: done.error, canRemoveAt: done.canRemoveAt || null });
        return finishLogin(req, res, user);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

module.exports = {
    finishLogin,
    loginUser,
    replaceDeviceLogin,
    getUserProfile,
    updateUserProfile,
    uploadProfilePicture,
    // The same rule for a teacher's picture (src/teacher/auth.js).
    normalizePictureUrl,
};
