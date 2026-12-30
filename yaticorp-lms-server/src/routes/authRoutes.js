/**
 * @description Public authentication routes: student/admin login, registration, QR validation
 */
const express = require('express');
const router = express.Router();
const { authLimiter, cardLookupLimiter, loginLimiter, loginCardLimiter } = require('../middleware/rateLimiter');

// ── Registration & Card Validation ──────────────────────────────────────────
const { validateQR, verifyCard, registerStudent, getPublishedContent, scanCard } = require('../controllers/registrationController');

router.get('/published-content', getPublishedContent);
// Reading a card has its own, roomier limit (see rateLimiter.js): a whole
// classroom does it from one IP.
router.post('/validate-qr', cardLookupLimiter, validateQR);
// Scanning the card at sign-in: the QR resolves to the card number to log in with.
router.post('/card-scan', cardLookupLimiter, scanCard);
router.post('/verify-card', authLimiter, verifyCard);
// The AI Passport book's QR, scanned at sign-up: links it to the card and verifies the card.
// The passport QR link, no sign-in: only what that passport is (free, or whose). Linking is done signed in.
router.get('/passport/:code', cardLookupLimiter, require('../controllers/passportController').passportStatus);
router.post('/passport/link', cardLookupLimiter, require('../controllers/passportController').linkAtSignup);
router.post('/register', authLimiter, registerStudent);

// ── Student Login ────────────────────────────────────────────────────────────
// Failed attempts only, counted per IP and per card (see rateLimiter.js).
const { loginUser, replaceDeviceLogin } = require('../controllers/userAuthController');
router.post('/student/login', loginLimiter, loginCardLimiter, loginUser);
// A 3rd device: remove one of the two (once a year) and sign in here instead (services/deviceGuard.js).
router.post('/student/login/replace-device', loginLimiter, replaceDeviceLogin);

// ── Admin view-as-student ────────────────────────────────────────────────────
// The admin panel opens the student app with a short-lived, single-use code
// (adminUserController.openStudentDashboard); the student app trades it here
// for the two-hour session. Public, because the tab it lands in has no session.
const { exchangeAdminAccess } = require('../controllers/adminUserController');
router.post('/admin-access/exchange', authLimiter, exchangeAdminAccess);

// ── Student Password Reset ───────────────────────────────────────────────────
const { forgotPassword, forgotPasswordPreview, resetPassword } = require('../controllers/userPasswordController');
router.post('/student/forgot-password/preview', cardLookupLimiter, forgotPasswordPreview);
router.post('/student/forgot-password', authLimiter, forgotPassword);
router.post('/student/reset-password', authLimiter, resetPassword);

// ── Admin Login ──────────────────────────────────────────────────────────────
const { loginAdmin, verify2FA, setup2FA, enable2FA } = require('../controllers/adminAuthController');
const { protectAdmin } = require('../middleware/authMiddleware');

router.post('/admin/login', authLimiter, loginAdmin);
// Who a signed-in platform admin is. The combined website's orders console (ai-passport/backend, /api/admin/sso)
// asks this before opening for an admin who is already signed in here, so one sign-in serves both panels.
router.get('/admin/me', protectAdmin, (req, res) => {
    res.json({ id: String(req.admin._id), name: req.admin.name, email: req.admin.email, role: req.admin.role });
});

// ── Admin Password Reset (organization admins; see services/adminPasswordReset.js)
const { forgotAdminPassword, resetAdminPassword } = require('../controllers/adminAuthController');
router.post('/admin/forgot-password', authLimiter, forgotAdminPassword);
router.post('/admin/reset-password', authLimiter, resetAdminPassword);
router.post('/admin/verify-2fa', authLimiter, verify2FA);
router.post('/admin/setup-2fa', protectAdmin, setup2FA);
router.post('/admin/enable-2fa', protectAdmin, enable2FA);

module.exports = router;
