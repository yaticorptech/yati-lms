/**
 * @description Main Express server entry point, configures middleware, routes, CORS and scheduled jobs
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./src/config/db');

// Connect to database
connectDB();
// Guardian requests whose parent address bounced: see src/utils/bounceWatcher.js.
if (process.env.NODE_ENV !== 'test') require('./src/utils/bounceWatcher').start();
// Keeps online games moving when nobody is looking: turn timeouts, join windows, match start times.
if (process.env.NODE_ENV !== 'test') require('./src/competitions/services/sweeper').start();

const app = express();

// Trust proxy for rate limiting behind proxies (Railway, Heroku, etc.)
app.set('trust proxy', 1);

 
// Build the list of CORS-allowed origins from env vars
// ALLOWED_ORIGINS can be a comma-separated list of production domains
// e.g. ALLOWED_ORIGINS=https://student.yourdomain.com,https://admin.yourdomain.com
const buildAllowedOrigins = () => {
    const origins = new Set();

    // Hardcoded production origins (fallback)
    origins.add('https://yaticorp-lms-admin.vercel.app');
    origins.add('https://yaticorp-lms-student.vercel.app');

    // Add from individual env vars
    if (process.env.FRONTEND_URL) origins.add(process.env.FRONTEND_URL.trim());
    if (process.env.ADMIN_URL) origins.add(process.env.ADMIN_URL.trim());

    // Add from comma-separated ALLOWED_ORIGINS env var
    if (process.env.ALLOWED_ORIGINS) {
        process.env.ALLOWED_ORIGINS.split(',').forEach(o => origins.add(o.trim()));
    }

    return [...origins];
};

const allowedOrigins = buildAllowedOrigins();
console.log('CORS allowed origins:', allowedOrigins);

// Middleware
app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, Postman, server-to-server)
        if (!origin) return callback(null, true);

        // Dynamically allow any localhost or 127.0.0.1 variant for development
        const isLocalhost = origin.startsWith('http://localhost:') || 
                           origin.startsWith('http://127.0.0.1:') ||
                           origin === 'http://localhost' ||
                           origin === 'http://127.0.0.1';

        // The mobile apps (Capacitor): the iOS shell sends capacitor://localhost,
        // the Android shell https://localhost. Neither is a website anyone can
        // host, so allowing them opens nothing to the public web.
        const isMobileApp = origin === 'capacitor://localhost' || origin === 'https://localhost';

        if (isLocalhost || isMobileApp || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        console.warn(`CORS blocked request from origin: ${origin}`);
        const corsError = new Error(`CORS policy does not allow access from origin: ${origin}`);
        corsError.status = 403;
        return callback(corsError, false);
    },
    credentials: true,
    // Read by the student app to refresh the wallet balance after a priced feature.
    exposedHeaders: ['X-Wallet-Charged', 'X-AI-Credits'],
    // Every API call carries a token, so the browser asks first (an OPTIONS
    // request) — and without this it asked again before every single call,
    // doubling the requests a page makes (found in QA, 2026-10-16). Two hours is
    // the longest Chrome will remember an answer.
    maxAge: 7200
}));
// The teacher side saves whole thesis chapters, which run past the default
// 100 KB. Parsed here first, with room for them; the parser below then
// leaves these requests alone.
// A Word file for the plagiarism library comes whole (as base64) from a
// browser that cannot read it itself: room for the 15 MB the upload allows.
app.post('/api/teacher/plagiarism/sources', express.json({ limit: '21mb' }));
app.use('/api/teacher', express.json({ limit: '3mb' }));
// The Certificate Builder sends its logo, signatures and seal as pictures in the request (2026-10-31).
app.use(['/api/competitions/admin/certificates', '/api/competitions/org/certificates'], express.json({ limit: '6mb' }));
// An influencer's profile carries their channel logo (src/influencers).
app.use('/api/influencer', express.json({ limit: '2mb' }));
app.use('/api/admin/influencer-campaigns', express.json({ limit: '2mb' }));   // product cover images
app.use(express.json());

// const { globalLimiter } = require('./src/middleware/rateLimiter');
// app.use('/api', globalLimiter);

// Basic Route
app.get('/', (req, res) => {
    res.send('YATICORPX3 API is running...');
});

// Serve Static Files
const path = require('path');
app.use(express.static(path.join(__dirname, 'public')));

// Import Routes
app.use('/api/i18n', require('./src/routes/i18nMissing'));        // text the app could not translate yet
app.use('/api/auth/demo', require('./src/routes/demoDashboardRoutes'));   // a demo card's teacher and organisation dashboards
app.use('/api/auth', require('./src/routes/authRoutes'));       // All credential/auth routes
app.use('/api/admin/teachers', require('./src/teacher/admin'));   // before /api/admin's own routes
app.use('/api/admin/demo-cards', require('./src/routes/demoCardRoutes'));   // presentation cards (Admin → Demo cards)
app.use('/api/admin/influencers', require('./src/influencers/admin'));   // Admin → Influencers → Applications
app.use('/api/admin/influencer-campaigns', require('./src/influencers/adminCampaigns'));   // Products, Quotes, Script approval, Video verify
app.use('/api/admin', require('./src/routes/adminRoutes'));
app.use('/api/influencer', require('./src/influencers'));   // influencer sign-up (Google), profile, approval
app.use('/api/user', require('./src/routes/userRoutes'));
app.use('/api/sync', require('./src/routes/syncRoutes'));
app.use('/api/certificates', require('./src/routes/certificateRoutes'));
app.use('/api/vdocipher', require('./src/routes/vdoCipherRoutes'));
app.use('/api/bunny', require('./src/routes/bunnyRoutes'));
app.use('/api/tickets', require('./src/routes/ticketRoutes'));
app.use('/api/community', require('./src/routes/communityRoutes'));
// Career Path (FuturePath) — student-only AI roadmap section. One mount; the
// module's own router fans out to /goals, /roadmap, /tasks, /chat and the rest.
app.use('/api/career', require('./src/career'));
// Jobs (CareerCompass) — the student job board. One mount; the module's own
// router fans out to /recommend, /roles, /meta and the admin half.
app.use('/api/jobs', require('./src/jobboard'));
// Rewards — streaks, XP, leaderboard, badges, reward points and the wallet.
// One mount; the module's own router fans out and carries the admin half.
app.use('/api/rewards', require('./src/rewards'));
// My Learning Bio — the AI-written, data-backed profile on the dashboard.
app.use('/api/learning-bio', require('./src/learningbio'));
// Organizations — schools, colleges and companies that bring their own students.
// One mount; the module's own router fans out to the public registration form,
// the superadmin's approval queue, the organization admin's dashboard and the
// student's "join an organization" endpoints, each behind its own guard.
app.use('/api/organizations', require('./src/organizations'));

// Connecting a student's own Google account, so the work they do here lands in
// their Drive and their calendar rather than only in this database. Off unless
// GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set; the UI hides it entirely
// when they are not, rather than offering a button that cannot work.
app.use('/api/integrations/google', require('./src/integrations/google/routes'));
// Interview Ready — preparation, AI mock interviews and evaluation.
app.use('/api/interview', require('./src/interview'));
// Linguistic Ability: English learning, its admin content and teacher reviews.
app.use('/api/linguistic', require('./src/linguistic'));
// Indic speech: AI4Bharat Indic Parler-TTS (yaticorp-lms-tts), cached on disk; off unless INDIC_TTS_URL is set.
app.use('/api/tts', require('./src/tts'));
// Games & Competitions: online Chess, Ludo, Carrom and UNO, friendly rooms and
// inter-college competitions run by the platform admin (src/competitions).
app.use('/api/competitions', require('./src/competitions'));
// Live updates: competitions, games and leaderboards refresh on open pages without a reload.
app.use('/api/live', require('./src/live'));

// The teacher dashboard: research methodologies, research path, publications,
// thesis writing, plagiarism and independent writing (src/teacher).
app.use('/api/teacher', require('./src/teacher'));
// The parent dashboard (2026-11-19): a parent signs in with their own card and follows their children (src/parent).
app.use('/api/parent', require('./src/parent'));
// Digital Wellbeing (2026-12-18): the Android app posts a student's phone-use summary here (under-18, opt-in); the
// parent reads it inside their dashboard. src/wellbeing.
app.use('/api/wellbeing', require('./src/wellbeing'));
// Public share links for Career Path milestone badges: /b/<code> renders the
// page a student's followers open, /b/<code>/image.png is what LinkedIn, X and
// WhatsApp embed. Deliberately outside /api and deliberately unauthenticated —
// a social crawler has no session. Short path because it is a link people see.
app.use('/b', require('./src/career/routes/publicBadgeRoutes'));

// Error handler — must come after every route so next(err) lands here instead
// of Express's default HTML "Internal Server Error" page.
const { errorHandler } = require('./src/middleware/errorHandler');
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

// An HTTP server of our own, so Socket.IO (live games, src/competitions/realtime.js)
// shares the port with the API. It allows the same origins as the API's CORS.
const httpServer = require('http').createServer(app);
require('./src/competitions/realtime').init(httpServer, {
    allowOrigin: (origin) => origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')
        || origin === 'capacitor://localhost' || origin === 'https://localhost' || allowedOrigins.includes(origin)
});
httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// ── Scheduled Jobs ──────────────────────────────────────────────────────────
const { cleanupResolvedTickets } = require('./src/jobs/ticketCleanup');

// Run ticket cleanup every hour
setInterval(cleanupResolvedTickets, 60 * 60 * 1000);

// Also run once on startup
cleanupResolvedTickets();

// Job index maintenance — nightly ingest, retire 45-day-stale listings, and a
// bounded geocode top-up, so the index stays alive without anyone remembering
// to run npm scripts. Opt out with JOBS_AUTO_INGEST=false.
//
// Job alerts — "N new jobs match your last search", into the student bell.
// Scheduled after maintenance so a first boot announces jobs it just fetched.
//
// Both intervals fire far more often than the runs happen: a database-backed
// claim inside each service enforces once-a-day, so redeploys and second
// instances cannot double-run. The first calls wait out boot so the database
// connection is settled and crash loops don't hammer the boards.
const { runScheduledMaintenance } = require('./src/jobboard/services/maintenanceService');
const { runJobAlerts } = require('./src/jobboard/services/alertService');
setTimeout(runScheduledMaintenance, 5 * 60 * 1000);
setInterval(runScheduledMaintenance, 6 * 60 * 60 * 1000);
setTimeout(runJobAlerts, 15 * 60 * 1000);
setInterval(runJobAlerts, 6 * 60 * 60 * 1000);

// Rewards — pay out finished leaderboard weeks/months and refresh the
// standings snapshot. Once-only per period via a database claim, so the
// half-hourly interval and a second instance cannot double-pay.
const { runScheduled: runRewardJobs } = require('./src/rewards/services/jobs');
setTimeout(runRewardJobs, 2 * 60 * 1000);
setInterval(runRewardJobs, 30 * 60 * 1000);
