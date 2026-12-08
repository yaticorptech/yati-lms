/**
 * @author Preethesh Kulal
 * @description Protected student API routes for profile, courses, progress and community
 */
const express = require('express');
const router = express.Router();
const { getUserProfile, updateUserProfile, uploadProfilePicture } = require('../controllers/userAuthController');
const { protectUser } = require('../middleware/authMiddleware');
// Wallet rules: priced features charge the wallet first, refunded if they fail.
const { chargeWallet } = require('../rewards/services/walletRuleService');
const { xpOnSuccess, today } = require('../rewards/services/xpHooks');
const { authLimiter } = require('../middleware/rateLimiter');
const { updatePassword } = require('../controllers/userPasswordController');
const { upload } = require('../middleware/uploadMiddleware');
const { getMyCourses, getCourseOutline, getJobsAccess, getBundles, getBundleContent, getCourseContent, updateProgress, getAvailableCourses, getOrganizationCourses, enrollCourse, searchContent } = require('../controllers/userCourseController');
const { createTicket, getMyTickets, reopenMyTicket } = require('../controllers/ticketController');
const { getMyCertificates } = require('../controllers/certificateController');
const { getAnnouncementsForUser, clearUserNotifications } = require('../controllers/announcementController');

// Profile routes
router.get('/profile', protectUser, getUserProfile);
router.put('/profile', protectUser, updateUserProfile);
router.put('/update-password', protectUser, updatePassword);
// Delete my account (required by Google Play and the App Store). The password
// confirms it is the student; a wrong one is a 400, not a 401, so the app shows
// the message instead of signing the student out.
router.delete('/me', protectUser, authLimiter, async (req, res) => {
    try {
        const { password } = req.body || {};
        if (typeof password !== 'string' || !password) return res.status(400).json({ message: 'Enter your password to delete your account.' });
        const User = require('../models/User');
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: 'Your account could not be found.' });
        if (!(await user.matchPassword(password))) return res.status(400).json({ code: 'WRONG_PASSWORD', message: 'That password is not right.' });
        await require('../services/accountDeletion').deleteStudentAccount(user._id);
        res.json({ message: 'Your account and its data have been deleted.' });
    } catch (error) {
        console.error('[delete account]', error);
        res.status(500).json({ message: 'Could not delete your account. Try again, or write to support.' });
    }
});
// AI Passport: the book's QR links to the student's card and pays the welcome reward once.
router.get('/passport', protectUser, require('../controllers/passportController').myPassport);
router.post('/passport/claim', protectUser, authLimiter, require('../controllers/passportController').claimMine);
// No passport book: ask an admin for the welcome bonus.
router.post('/passport/request', protectUser, authLimiter, require('../controllers/passportController').requestMine);
// Profile picture upload (server-side → Bunny Storage → MongoDB). A file over
// the limit, or not an image, gets a message the student can act on rather
// than a bare server error.
const pictureFile = (req, res, next) => upload.single('profilePicture')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'That photo is too large. Choose one under 5 MB.' });
    return res.status(400).json({ message: err.message || 'That file could not be read as a photo.' });
});
router.post('/profile/picture', protectUser, xpOnSuccess('profile_picture', () => 'picture'), pictureFile, uploadProfilePicture);

// Course and Progress Routes
router.get('/courses', protectUser, getMyCourses);
router.get('/jobs-access', protectUser, getJobsAccess);
router.get('/courses/available', protectUser, getAvailableCourses);
router.get('/courses/organization', protectUser, getOrganizationCourses);
router.get('/courses/:id', protectUser, getCourseContent);
// What is inside a course, for its Preview: sections and lesson titles, nothing that plays.
router.get('/courses/:id/outline', protectUser, getCourseOutline);
// XP rule (optional): enrolling, once a day however many courses (free ones can be taken in bulk).
router.post('/courses/:id/enroll', protectUser, xpOnSuccess('course_enroll', () => `enroll:${today()}`), enrollCourse);
// Where the student is in a course's videos, so a phone and a laptop pick up
// from the same place.
const { getPlayback, savePlayback } = require('../controllers/playbackController');
router.get('/courses/:id/playback', protectUser, getPlayback);
router.put('/courses/:id/playback', protectUser, savePlayback);
router.post('/progress/update', protectUser, updateProgress);

// Bundle Routes — every published bundle is open to any signed-in student, so
// these are gated on login alone and never on an enrollment record.
router.get('/bundles', protectUser, getBundles);
router.get('/bundles/:id', protectUser, getBundleContent);

// A demo card signed in without its switch pass (number and password, or a browser that lost it):
// a fresh pass, so the Switch dashboard bar still shows (services/demoDashboards.js).
router.get('/demo-pass', protectUser, async (req, res) => {
    if (!require('../services/fullAccess').hasFullAccess(req.user)) return res.status(404).json({ message: 'Not a demo card.' });
    const dashboards = require('../services/demoDashboards');
    await dashboards.linkStudent(req.user);
    res.json({ demoSwitch: dashboards.switchPass(req.user.cardNumber) });
});

// 360: my program, section and mentor, once my organization opens it (src/three60).
router.use('/360', protectUser, require('../three60').student);

// Settings Routes
const userSettingsController = require('../controllers/userSettingsController');
router.get('/settings', protectUser, userSettingsController.getUserSettings);

// Bring your own Gemini key: see, save (after a live check) or remove.
const aiKeyCtrl = require('../controllers/userAiKeyController');
// My devices (services/deviceGuard.js): the list, and removing one (once a year).
// Every id this request could be known by: the token's device, the one the app names, and the
// user-agent stand-in an older request may have registered — so "This device" is always marked.
const currentDeviceId = (req) => {
    const guard = require('../services/deviceGuard');
    let did = '';
    try { did = require('jsonwebtoken').decode(req.headers.authorization.split(' ')[1])?.did || ''; } catch { /* no token */ }
    const here = guard.deviceOf(req).deviceId;
    const ua = guard.deviceOf({ headers: { 'user-agent': req.headers['user-agent'] } }).deviceId;
    return [did, here, ua].filter(Boolean);
};
router.get('/devices', protectUser, async (req, res) => {
    try { res.json(await require('../services/deviceGuard').myDevices(req.user._id, currentDeviceId(req))); }
    catch (e) { res.status(500).json({ message: 'Could not load your devices.' }); }
});
router.delete('/devices/:deviceId', protectUser, async (req, res) => {
    try {
        if (req.impersonatedBy) return res.status(403).json({ message: 'Only the student can remove their devices.' });
        const done = await require('../services/deviceGuard').removeMyDevice(req.user._id, String(req.params.deviceId), currentDeviceId(req));
        if (done.error) return res.status(done.status).json({ message: done.error });
        res.json({ message: `${done.removed} removed. You can add a new device in its place.` });
    } catch (e) { res.status(500).json({ message: 'Could not remove the device.' }); }
});
router.route('/ai-key').get(protectUser, aiKeyCtrl.getAiKey).put(protectUser, aiKeyCtrl.setAiKey).delete(protectUser, aiKeyCtrl.deleteAiKey);

// Quiz Routes
const { getGlobalQuizLive, getQuizForStudent, submitQuizAnswers, getGlobalQuiz, startGlobalQuiz, submitGlobalQuiz, finishGlobalQuiz, getGlobalQuizHistory } = require('../controllers/userQuizController');
router.get('/lessons/:lessonId/quiz', protectUser, getQuizForStudent);
router.post('/lessons/:lessonId/quiz/submit', protectUser, submitQuizAnswers);
// One paper across every course the student can open. Practice: it records nothing.
router.get('/quizzes/global', protectUser, getGlobalQuiz);
// The student's past attempts, with their scores.
router.get('/quizzes/global/history', protectUser, getGlobalQuizHistory);
// Whether a quiz is live (no questions): what the "new Global Quiz" notice checks every minute.
router.get('/quizzes/global/live', protectUser, getGlobalQuizLive);
router.post('/quizzes/global/start', protectUser, startGlobalQuiz);
router.post('/quizzes/global/submit', protectUser, submitGlobalQuiz);
// "Finish the Global Quiz" XP is paid inside finishGlobalQuiz, once per quiz, by
// the request that closes the attempt — not here per day, which a Finish on an
// already-closed attempt could collect again every day.
router.post('/quizzes/global/finish', protectUser, finishGlobalQuiz);

// Ticket Routes
router.post('/tickets', protectUser, createTicket);
router.get('/tickets', protectUser, getMyTickets);
router.post('/tickets/:id/reopen', protectUser, reopenMyTicket);

// Certificate Routes
router.get('/certificates', protectUser, getMyCertificates);

// Achievements — certificates the student uploads themselves (profile frame)
const { listAchievements, createAchievement, updateAchievement, deleteAchievement, achievementFile } = require('../controllers/achievementController');
// The number under each certificate on My Certificates, given once and kept (services/certificateNumbers.js).
router.post('/certificate-numbers', protectUser, async (req, res) => {
    try { res.json({ numbers: await require('../services/certificateNumbers').numbersFor(req.user._id, req.body?.items) }); }
    catch (error) { console.error('[certificates] numbers failed:', error.message); res.status(500).json({ message: 'Could not number your certificates just now.' }); }
});
router.get('/achievements', protectUser, listAchievements);
router.post('/achievements', protectUser, xpOnSuccess('achievement_added', () => `achievement:${today()}`), createAchievement);
router.put('/achievements/:id', protectUser, updateAchievement);
router.delete('/achievements/:id', protectUser, deleteAchievement);
router.get('/achievements/:id/file', protectUser, achievementFile);

// Resume — the student's own file, and the ATS resume built from their courses
const { getResume, uploadResume, deleteResume, getAtsData, downloadAts } = require('../controllers/resumeController');
router.get('/resume', protectUser, getResume);
// Priced under Wallet rules → Upload a resume; refunded if the upload fails.
// Kept in the student's own Google Drive (2026-11-02): linked first, before anything is charged.
router.post('/resume', protectUser, require('../integrations/google/driveStore').requireDriveFor, chargeWallet('upload_resume'), xpOnSuccess('resume_upload', () => 'resume'), uploadResume);
router.delete('/resume', protectUser, deleteResume);
router.get('/resume/ats/data', protectUser, getAtsData);
// Drive linked first (2026-11-05), before the charge.
router.get('/resume/ats', protectUser, require('../integrations/google/driveStore').requireDriveForDownload, chargeWallet('download_resume'), downloadAts);

// Announcements Route (read-only for students)
router.get('/announcements', protectUser, getAnnouncementsForUser);
router.post('/announcements/clear', protectUser, clearUserNotifications);

// Search Route
router.get('/search', protectUser, searchContent);

module.exports = router;
