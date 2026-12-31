/**
 * @description Root React app with route definitions for student panel and course preview
 */
import React from 'react';
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTrackTrail } from './hooks/useGoBack';
import { useTeacher, hasResearch } from './teacher/useTeacher';
import useJobsAccess from './hooks/useJobsAccess';
import JobsLockedNotice from './jobs/JobsLockedNotice';
import { useContext } from 'react';
import { AuthContext } from './context/AuthContext';
import StudentLayout from './layouts/StudentLayout';
import YatiLoader from './components/YatiLoader';
import LoopWalker from './components/LoopWalker';
import { useLoopHidden, useLoopOnStage, useLoopStageWalk } from './components/loopVisibility';
import { useSayPageOnNav } from './components/loopGuide';
import Login from './pages/Login';
import { loginPathFor } from './utils/sessionExpiry';
import { hasTeacherSession, enterEmbedded } from './teacher/teacherSession';
import { hasParentSession } from './parent/parentSession';
import { hasInfluencerSession } from './influencer/influencerSession';
// A guardian answering a part-time job permission request. Outside the auth
// guard on purpose: a parent has no account and arrives from a link.
const GuardianReview = React.lazy(() => import('./opportunities/application/GuardianReview'));
const Privacy = React.lazy(() => import('./pages/legal/Privacy'));
const AppGoogleReturn = React.lazy(() => import('./pages/AppGoogleReturn'));
// Delete my account: in the app, and the web address Google Play asks for (pages/legal/DeleteAccount.jsx).
const DeleteAccount = React.lazy(() => import('./pages/legal/DeleteAccount'));
const Terms = React.lazy(() => import('./pages/legal/Terms'));
const Jobs = React.lazy(() => import('./pages/Jobs'));
const Scholarships = React.lazy(() => import('./pages/Scholarships'));
// My Learning Bio — the AI-written, data-backed profile behind the dashboard card.
const LearningBioPage = React.lazy(() => import('./learningbio/LearningBioPage'));
const SharedBioPage = React.lazy(() => import('./learningbio/SharedBioPage'));
// Interview Ready — preparation, AI mock interviews, reports and history.
const InterviewDashboard = React.lazy(() => import('./interview/InterviewDashboard'));
// Competitions: online Chess, Rapid Fire, Code Clash and Brain Sprint in inter-college competitions, and Quiz and Hackathon challenges.
// The Competitions section (2026-11-04): a page each — Overview, Competitions, Games (and each game's),
// My Teams, Leaderboard, Results & Certificates, Calendar, My Performance (competitions/hub/).
const CompetitionsOverview = React.lazy(() => import('./competitions/hub/Overview'));
const hubPage = (name) => React.lazy(() => import('./competitions/hub/pages').then((m) => ({ default: m[name] })));
const HUB = {
  game: hubPage('GameDetailPage'), completed: hubPage('CompletedPage'),
  open: hubPage('OpenPage'), upcoming: hubPage('UpcomingPage'),
  teams: hubPage('TeamsPage'), leaderboard: hubPage('LeaderboardPage'), results: hubPage('ResultsPage')
};
// Extra Curricular: NCC, NSS, Scouts & Guides and the organization's clubs.
const ExtraCurricular = React.lazy(() => import('./nccnss/ExtraCurricular'));
const Student360 = React.lazy(() => import('./pages/Student360'));
const StudentWellbeing = React.lazy(() => import('./wellbeing/StudentWellbeing'));
// Tips & Tricks (2026-12-07): AI tools with links, keyboard shortcuts and short tips.
const TipsTricks = React.lazy(() => import('./tips/TipsTricks'));
const CompetitionDetail = React.lazy(() => import('./competitions/CompetitionDetail'));
// Games hours set by the student's organization (2026-11-14).
import GamesGate from './components/GamesGate';
const GamePage = React.lazy(() => import('./competitions/GamePage'));
const QuizPage = React.lazy(() => import('./competitions/QuizPage'));
// Quiz Arena: three-round live quiz contests (competitions/arena/).
const ArenaDetail = React.lazy(() => import('./competitions/arena/ArenaDetail'));
const ArenaPlay = React.lazy(() => import('./competitions/arena/ArenaPlay'));
// Group Brain certificate check, public.
const VerifyCertificate = React.lazy(() => import('./competitions/VerifyCertificate'));
// Any certificate by its number (YATI<card>-001…), open to everyone (2026-11-11).
const VerifyPage = React.lazy(() => import('./certificates/VerifyPage'));
const PracticePage = React.lazy(() => import('./interview/PracticePage'));
const AptitudePage = React.lazy(() => import('./interview/AptitudePage'));
const MockInterview = React.lazy(() => import('./interview/MockInterview'));
const InterviewReport = React.lazy(() => import('./interview/InterviewReport'));
const QuestionReview = React.lazy(() => import('./interview/QuestionReview'));
const InterviewHistory = React.lazy(() => import('./interview/InterviewHistory'));
// Job Preparation's tab strip: Mock Interview, Aptitude Test, Job Search.
const JobPrepShell = React.lazy(() => import('./interview/JobPrepShell'));
// Linguistic Ability: English learning, Beginner to Advanced.
const LinguisticShell = React.lazy(() => import('./linguistic/LingoShell'));
const LinguisticHome = React.lazy(() => import('./linguistic/LinguisticHome'));
const LinguisticPractice = React.lazy(() => import('./linguistic/PracticeHub'));
const LinguisticBadges = React.lazy(() => import('./linguistic/Badges'));
const LinguisticPlacement = React.lazy(() => import('./linguistic/Placement'));
const LinguisticModule = React.lazy(() => import('./linguistic/ModulePage'));
const LinguisticLesson = React.lazy(() => import('./linguistic/LessonPage'));
const LinguisticReview = React.lazy(() => import('./linguistic/Review'));
const LinguisticDaily = React.lazy(() => import('./linguistic/Daily'));
const LinguisticWriting = React.lazy(() => import('./linguistic/MyWriting'));
const LinguisticNotes = React.lazy(() => import('./linguistic/Learnt'));
const LinguisticSections = React.lazy(() => import('./linguistic/Sections'));
const LinguisticRoadmap = React.lazy(() => import('./linguistic/Roadmap'));
const LinguisticLetters = React.lazy(() => import('./linguistic/LettersChart'));
const LinguisticDashboard = React.lazy(() => import('./linguistic/Dashboard'));
const LinguisticIelts = React.lazy(() => import('./linguistic/ielts/IeltsHome'));
const LinguisticIeltsTest = React.lazy(() => import('./linguistic/ielts/IeltsTest'));

/**
 * Signed in, or off to the sign-in page — which is told where the student was
 * heading (?next=), so a shared or bookmarked link still lands there once they
 * have signed in. No loading screen: the saved student is known at once
 * (context/AuthContext), and a login the server no longer accepts is caught by
 * the first request it makes (utils/sessionExpiry).
 */
const ProtectedRoute = ({ children }) => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  // A teacher signed in on this device belongs on the teacher dashboard.
  if (!user && hasTeacherSession()) return <Navigate to="/teacher" replace />;
  // And a parent on the parent dashboard (2026-11-19).
  if (!user && hasParentSession()) return <Navigate to="/parent" replace />;
  // And an influencer on their portal (2026-11-24).
  if (!user && hasInfluencerSession()) return <Navigate to="/influencer" replace />;
  if (!user) return <Navigate to={loginPathFor(`${location.pathname}${location.search}${location.hash}`)} replace />;
  return children;
};

/* The teacher dashboard (src/teacher): its own sign-in, layout and pages. */
/* From the organization panel's Research tab: take the teacher session it hands over, then open the page it asked for. */
const TeacherSso = () => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('token');
  const query = new URLSearchParams(window.location.search);
  const next = query.get('next') || '/teacher';
  if (!token) return <Navigate to="/login?as=teacher" replace />;
  let teacher = null;
  try { teacher = JSON.parse(params.get('teacher') || 'null'); } catch { /* the dashboard reads it again */ }
  // embed=1 inside the panel; without it ("Open in a new tab") the full dashboard.
  enterEmbedded(token, teacher, query.get('embed') === '1');
  return <Navigate to={next.startsWith('/teacher') ? next : '/teacher'} replace />;
};
/* The influencer portal (src/influencer, 2026-11-24): profile set-up, admin approval, then the dashboard. */
const InfluencerPortal = React.lazy(() => import('./influencer/InfluencerPortal'));
// The website's half of the app's Google sign-in for influencers (2026-12-09): opened in the phone's browser.
const InfluencerGoogleHandoff = React.lazy(() => import('./influencer/InfluencerGoogleHandoff'));
// The influencers' own sign-in and join page (2026-12-10), apart from the students' Login and Sign up.
const InfluencerLogin = React.lazy(() => import('./influencer/InfluencerLogin'));
// An influencer deleting their own account (2026-12-29), as students do at /delete-account.
const InfluencerDeleteAccount = React.lazy(() => import('./influencer/InfluencerDeleteAccount'));
// A super admin opening a creator's portal from Admin → Influencers → Creators (2026-12-16).
const InfluencerAdminAccess = React.lazy(() => import('./influencer/InfluencerAdminAccess'));
// The influencers' landing page (2026-12-12): what /influencer shows anyone not signed in as an influencer.
const CreatorsLanding = React.lazy(() => import('./influencer/landing/CreatorsLanding'));
/* The parent dashboard (src/parent, 2026-11-19): a parent's own sign-in, home and one page per child. */
const ParentRoute = ({ children }) => (hasParentSession() ? children : <Navigate to="/login" replace />);
// A sidebar (Overview, Institution ▾, AI Card ▾) and a child switcher (2026-11-19): parent/ParentLayout.jsx.
const ParentProvider = React.lazy(() => import('./parent/ParentProvider'));
const ParentLayout = React.lazy(() => import('./parent/ParentLayout'));
const parentPages = () => import('./parent/pages');
const ParentPage = (name) => React.lazy(() => parentPages().then((m) => ({ default: m[name] })));
const PARENT_PAGES = [
  ['attendance', ParentPage('AttendancePage')], ['timetable', ParentPage('TimetablePage')], ['results', ParentPage('ResultsPage')], ['fees', ParentPage('FeesPage')],
  ['ranking', ParentPage('RankingPage')], ['extra-curricular', ParentPage('ExtraPage')], ['activity', ParentPage('ActivityPage')], ['courses', ParentPage('CoursesPage')],
  ['multilingo', ParentPage('MultilingoPage')], ['career', ParentPage('CareerPage')], ['interviews', ParentPage('InterviewsPage')], ['certificates', ParentPage('CertificatesPage')],
  ['announcements', ParentPage('AnnouncementsPage')], ['quizzes', ParentPage('QuizzesPage')], ['competitions', ParentPage('CompetitionsPage')], ['jobs', ParentPage('JobsPage')], ['badges', ParentPage('BadgesPage')], ['wellbeing', ParentPage('WellbeingPage')]
];
const ParentOverview = ParentPage('Overview');
const parentLoading = <div className="flex items-center justify-center py-24 text-slate-500">Loading…</div>;
const TeacherRoute = ({ children }) => (hasTeacherSession() ? children : <Navigate to="/login?as=teacher" replace />);
const TeacherProvider = React.lazy(() => import('./teacher/TeacherContext').then((m) => ({ default: m.TeacherProvider })));
const TeacherLayout = React.lazy(() => import('./teacher/TeacherLayout'));
const TeacherDashboard = React.lazy(() => import('./teacher/pages/TeacherDashboard'));
const TeacherMethodologies = React.lazy(() => import('./teacher/pages/Methodologies'));
const TeacherResearchPath = React.lazy(() => import('./teacher/pages/ResearchPath'));
const TeacherPublications = React.lazy(() => import('./teacher/pages/Publications'));
const TeacherThesisList = React.lazy(() => import('./teacher/pages/ThesisList'));
const TeacherThesisEditor = React.lazy(() => import('./teacher/pages/ThesisEditor'));
const TeacherWriting = React.lazy(() => import('./teacher/pages/Writing'));
const TeacherClubs = React.lazy(() => import('./teacher/pages/Clubs'));
const TeacherScoutUnits = React.lazy(() => import('./teacher/pages/ScoutUnits'));
const TeacherWritingEditor = React.lazy(() => import('./teacher/pages/WritingEditor'));
const TeacherPlagiarism = React.lazy(() => import('./teacher/pages/Plagiarism'));
const TeacherProfile = React.lazy(() => import('./teacher/pages/TeacherProfile'));
const TeacherMentor360 = React.lazy(() => import('./teacher/pages/Mentor360'));
// Campus: the subject teacher takes attendance for their subjects.
const TeacherAttendance = React.lazy(() => import('./teacher/pages/Attendance'));
// Campus: the head of department's timetable and announcements.
const TeacherDepartment = React.lazy(() => import('./teacher/pages/Department'));
const TeacherNotices = React.lazy(() => import('./teacher/pages/Notices'));
const TeacherExamManagement = React.lazy(() => import('./teacher/exams'));
const TeacherAcademic = React.lazy(() => import('./teacher/academic'));
// Institution (Campus): the student's admission, attendance, results, exam applications, fees and feedback.
const Institution = React.lazy(() => import('./campus/Institution'));
const teacherPage = (Page) => <React.Suspense fallback={<YatiLoader label="Loading this page" />}><Page /></React.Suspense>;
// Where a teacher without an AI card starts (2026-11-14): their classes — Attendance, which says when the HOD
// has not given them a subject yet. 360 first when they are a mentor.
const teacherHome = (teacher) => (teacher?.mentor360 ? '/teacher/360' : teacher?.organizationId ? '/teacher/attendance' : '/teacher/clubs');
// The research pages need an AI card.
const ResearchOnly = ({ children }) => {
  const { teacher } = useTeacher();
  return hasResearch(teacher) ? children : <Navigate to={teacherHome(teacher)} replace />;
};
// 360 and Scouts & Guides only while the organization has them on for this teacher.
const FeatureOnly = ({ on, children }) => {
  const { teacher } = useTeacher();
  if (on(teacher)) return children;
  return <Navigate to={hasResearch(teacher) ? '/teacher' : teacherHome(teacher)} replace />;
};
const researchPage = (Page) => <ResearchOnly>{teacherPage(Page)}</ResearchOnly>;

// Only the sign-in page is in the first download. Everything else — the
// dashboard too — is fetched when it is first opened, so a page brings only
// its own code and the rest stays on the server until it is wanted.
const Profile = React.lazy(() => import('./pages/Profile'));
const Signup = React.lazy(() => import('./pages/Signup'));
const PassportLanding = React.lazy(() => import('./pages/PassportLanding'));
const AdminAccess = React.lazy(() => import('./pages/AdminAccess'));
const TeacherAdminAccess = React.lazy(() => import('./teacher/pages/TeacherAdminAccess'));
// A demo card changing dashboard from the organisation panel lands here (pages/DemoSwitch.jsx).
const DemoSwitch = React.lazy(() => import('./pages/DemoSwitch'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const EnrolledCourses = React.lazy(() => import('./pages/EnrolledCourses'));
// Downloaded when first opened rather than with the sign-in page: the player
// brings the video players, the community its editor, and every student sees
// the sign-in page first.
const CoursePlayer = React.lazy(() => import('./pages/CoursePlayer'));
const CoursePreview = React.lazy(() => import('./pages/CoursePreview'));
const ResetPassword = React.lazy(() => import('./pages/ResetPassword'));
import { RewardsProvider } from './context/RewardsContext';

// ─── Career Path (FuturePath) ────────────────────────────────────────────────
// The AI career-roadmap section, ported from the standalone FuturePath app. It
// is student-only and self-contained under src/career/; the API it talks to is
// mounted at /api/career on the same server, behind the same student token.
// Lazily loaded, shell and pages alike — the section pulls in chart.js and
// react-markdown, which no other student screen needs.
const ApplyPage = React.lazy(() => import('./admission/ApplyPage'));
const CareerShell = React.lazy(() => import('./career/CareerShell'));
const CareerProviders = React.lazy(() => import('./career/CareerProviders'));
// The mascot workbench: dev builds only, reached by typing /dev/mascot.
const MascotDemo = import.meta.env.DEV ? React.lazy(() => import('./pages/dev/MascotDemo')) : null;
// The X3 Store demo: dev builds only, reached by typing /x3-store.
const X3StoreDemo = import.meta.env.DEV ? React.lazy(() => import('./x3store/X3StoreDemo')) : null;
const CareerOverview = React.lazy(() => import('./career/pages/dashboard/Overview'));
const CareerPlanner = React.lazy(() => import('./career/pages/dashboard/Planner'));
const CareerCalendar = React.lazy(() => import('./career/pages/dashboard/Calendar'));
const CareerRoadmap = React.lazy(() => import('./career/pages/dashboard/RoadmapPage'));
// Skills and Ideas & Resources are one tab since 2026-10-27 (SkillsHub: My skills / What to learn).
// /career/skills (and ?view=learn) is My Progress's skills view now.
const SkillsRedirect = () => <Navigate to={`/career/profile?view=${new URLSearchParams(window.location.search).get('view') === 'learn' ? 'learn' : 'skills'}`} replace />;
const CareerProfile = React.lazy(() => import('./career/pages/ProgressHub'));
const CareerBadges = React.lazy(() => import('./career/pages/dashboard/Badges'));
const CareerGames = React.lazy(() => import('./career/pages/dashboard/Games'));
// Games and competitions (brain games, matches, quizzes, hackathons) always stay in English,
// whatever the platform language: the translator skips anything inside translate="no".
const EnglishOnly = ({ children }) => <div translate="no" className="contents">{children}</div>;
const CareerSettings = React.lazy(() => import('./career/pages/dashboard/SettingsPage'));
const CareerOnboarding = React.lazy(() => import('./career/pages/Onboarding'));

/**
 * The lock an administrator can put on the whole section.
 *
 * Hiding the sidebar tab is not enough — /career is a URL a student may have
 * bookmarked, and the section's own pages would otherwise mount and start
 * calling an API that now answers 403. Waiting on `settingsLoading` matters:
 * the setting arrives with it, and redirecting before it does would bounce
 * every student off a section that is open. The wait is bounded — the
 * settings read gives up after ten seconds and leaves sections open.
 */
/**
 * The lock an administrator can put on the Jobs section, same shape as the
 * career one below: the sidebar tab is not the only way in.
 */
const JobsGate = () => {
  const { settingsLoading, isJobsEnabled } = useContext(AuthContext);
  if (settingsLoading) return <CareerFallback />;
  return isJobsEnabled ? <Outlet /> : <Navigate to="/" replace />;
};

/**
 * The second lock on Jobs, and the student's own to open: the section stays
 * shut until five of their Career Path skills are each at 25% or more (the
 * rule is the server's — see hooks/useJobsAccess). A few accounts are exempt.
 *
 * It shows a message rather than redirecting. A student who clicks Jobs has
 * asked a question, and "two more skills to 25%" answers it, where a silent
 * bounce back to the home page would not.
 */
const SkillsGate = () => {
  const { isCareerPathEnabled } = useContext(AuthContext);
  const access = useJobsAccess();
  // There used to be a VITE_JOBS_GATE_BYPASS flag here. It was read from the
  // build, which meant it opened Jobs for every account that signed in on the
  // machine that had it set, and opened nothing for those same accounts
  // anywhere else. Exemptions are per account now and come from the server
  // (JOBS_ALWAYS_OPEN), so they follow the person rather than the computer.
  if (access.loading) return <CareerFallback />;
  if (access.open) return <Outlet />;
  return <JobsLockedNotice {...access} careerPathEnabled={isCareerPathEnabled} />;
};

const CareerGate = () => {
  const { settingsLoading, isCareerPathEnabled } = useContext(AuthContext);
  if (settingsLoading) return <CareerFallback />;
  return isCareerPathEnabled ? <Outlet /> : <Navigate to="/" replace />;
};

/** Linguistic Ability, locked by an admin: its pages go back to the dashboard (the server refuses it too). */
const LinguisticGate = () => {
  const { settingsLoading, isLinguisticEnabled } = useContext(AuthContext);
  if (settingsLoading) return <CareerFallback />;
  return isLinguisticEnabled ? <Outlet /> : <Navigate to="/" replace />;
};

// Every lazily-loaded route waits behind this, so it is the thing a student
// actually sees while a page is downloading.
const CareerFallback = () => <YatiLoader label="Loading this page" />;
// A college's admission link loads under its own logo, not YATICORPX3's (2026-11-16).
const ApplyFallback = () => {
    const code = (window.location.pathname.match(/^\/apply\/([^/]+)/) || [])[1];
    let logo = null;
    try { logo = code ? localStorage.getItem(`apply-logo:${decodeURIComponent(code).toLowerCase()}`) : null; } catch { /* storage unavailable */ }
    return <div className="flex min-h-dvh items-center justify-center bg-[#f6f4ef]">{logo ? <img src={logo} alt="" className="h-20 w-20 animate-pulse rounded-2xl bg-white object-contain p-2 shadow-lg" /> : <span className="h-6 w-6 animate-spin rounded-full border-2 border-stone-300 border-t-stone-600" />}</div>;
};

// ─── Loop Walker ─────────────────────────────────────────────────────────────
// Loop stands in the bottom-right corner and never walks (mode 'stand', asked
// 2026-10-15): not after the cursor or a finger, not over to what it explains,
// not away when poked. It explains any element tagged data-explain="<key>" and
// the main buttons from there, pointing at them. Never anything in a nav bar.
// The words live here, module-level so every render hands the mascot
// the same objects. On a touch screen there is no cursor, so Loop says "tap"
// rather than "click".
const LOOP_TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const LOOP_CLICK = LOOP_TOUCH ? 'tap' : 'click';
// Not on the Login and Sign up pages: they have a mascot of their own.
const LOOP_HIDDEN_ON = ['/login', '/signup', '/influencer-google'];
// Out of sight, but kept loaded so it is back at once on the next page: the
// student's own profile and Career Path's settings (asked 2026-10-10).
const LOOP_QUIET_ON = ['/profile', '/career/settings'];
// Short on purpose: a hello, not instructions. The mascot shows what it does by doing it.
// Its name, to students, is Yati (the code still calls it Loop, after the package).
const LOOP_GREETING = { text: "Hi, I'm Yati, your friend!" };
const LOOP_EXPLAIN = {
  // Dashboard → Available courses: the price tag on every course card.
  pricing: { label: 'Pricing', emo: 'proud', gesture: 'point', text: 'Every course shows its price right on the card: a green Free tag, or the cost in wallet points. Paid ones come out of your wallet.' },
  // The mock interview's feature row.
  features: { label: 'Features', emo: 'excited', gesture: 'idea', text: 'Answer out loud like a real interview, get feedback after every answer, and let the AI tips help you keep improving.' },
  // Career Path → Roadmap: the platform of the phase the student is on. Just
  // where they are, no push to press it. The platform supplies its own line
  // with the phase's number and name (JourneyMap); this is the fallback.
  'roadmap-here': { label: 'Roadmap', emo: 'joy', gesture: 'point', text: "You are here! This is the phase you're on right now." },
  // Career Path → Planner: "Generate another task", once today's plan is
  // cleared (the only time it is unlocked and tagged).
  'another-task': { label: 'One more task', emo: 'excited', gesture: 'point', text: `Today's tasks are all done! 🎉 Got time for more? ${LOOP_CLICK[0].toUpperCase()}${LOOP_CLICK.slice(1)} “Generate another task” and I'll find you one.` },
  // The contact footer on the Privacy and Terms pages.
  contact: { label: 'Contact', emo: 'polite', gesture: 'wave', text: "Questions about your privacy or these terms? Write to us at this email, we're happy to help." }
};

// Buttons need no tag, but Loop only explains the main ones: the presses that
// move a student forward. The everyday ones (Save, Close, Back, Next, Download…)
// say what they do already, and a mascot walking over to every one of them was
// noise. When Loop reaches one of these, it says the button's name and what it
// is for, then asks them to press it. `label` is the button's own name (its
// aria-label, title or first line of text); each line finishes the sentence
// "“<name>” …". The first pattern that matches wins.
const LOOP_BUTTON_LINES = [
  [/contact admin|contact support/i, "sends our team a message when you're stuck, and we'll get back to you."],
  [/(start|continue).*quest/i, "opens today's quest. Finish it to earn XP!"],
  [/get today'?s quest/i, "opens your planner, where today's quest is waiting."],
  [/quest complete/i, "means today's quest is done! 🎉 It shows you tomorrow's."],
  [/start onboarding/i, 'sets up your Career Path: a few questions, then your own roadmap.'],
  [/enrol/i, 'adds this course to your courses. Paid ones come out of your wallet.'],
  [/^preview\b/i, "shows what's inside this course before you enrol: its sections, lessons and quizzes."],
  [/^resume/i, 'takes you back to where you left off.'],
  [/let'?s do this/i, 'sets up your AI mock interview: check the type and role, then start.'],
  [/start interview/i, 'starts the interview. The AI asks out loud, and you answer with your voice.'],
  [/eligibility form/i, 'asks a few questions and finds the scholarships you qualify for.'],
  [/view report/i, 'opens the full report.']
];
// Anything this answers nothing for, Loop leaves alone.
const describeLoopButton = (label, el) => {
  // Not the navigation: the sidebar, the top bars and the phone's menus
  // (data-loop-skip, which also keeps Loop from standing on them), and the
  // tab strips along the top of a page (My learning, Jobs, Games &
  // Competitions…), which are nav bars too.
  if (el.closest('[data-loop-skip], nav, [role="navigation"], [role="tablist"]')) return null;
  const line = LOOP_BUTTON_LINES.find(([re]) => re.test(label))?.[1];
  if (!line) return null;
  const name = `“${label}”`;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
    return /…|\.\.\.$/.test(label) ? `${name} is working on it. Hang on!` : `${name} switches on once you've filled in what it needs. Then ${LOOP_CLICK} it!`;
  }
  return `${name} ${line} Go on, ${LOOP_CLICK} it!`;
};

// What each page is for, said every time a student opens it from the navigation
// (the sidebar, top bar, phone menus and Career Path's strip; asked
// 2026-10-15). Taken from what each page shows. Short enough to read at a
// glance: the words appear all at once, stay a few seconds and then go.
// Not for My Profile and Career Path's Settings, where Loop is out of sight,
// nor for a page that opens with a popup of its own (Jobs while it is
// locked): Loop says nothing over a popup.
const LOOP_PAGES = {
  '/': { label: 'Dashboard', text: "Your home base. Jump back into your last course, find new ones to enrol in, and see how far you've come." },
  '/enrolled-courses': { label: 'My Courses', text: `Every course you're enrolled in, with how far you've got in each. ${LOOP_CLICK[0].toUpperCase()}${LOOP_CLICK.slice(1)} Resume to carry on where you left off.` },
  '/career': { label: 'Career Path', text: "Your career journey: today's quest, the stages to your goal and your fastest-growing skills. New here? Start onboarding to get your roadmap." },
  '/career/planner': { label: "Today's Plan", text: "Today's tasks, picked from your roadmap. Finish them all and you can unlock one more." },
  '/career/calendar': { label: 'Calendar', text: 'Your tasks day by day. Add exams and events, and set up your class timetable. The day before an exam stays free.' },
  '/career/roadmap': { label: 'Roadmap', text: `Your step-by-step path to your goal. ${LOOP_CLICK[0].toUpperCase()}${LOOP_CLICK.slice(1)} a phase to open it, or turn it into daily tasks.` },
  '/career/skills': { label: 'Skills', text: 'Your skills in one place: the ones you are building as you finish tasks, and what to learn next — courses, certifications, books and practice sites picked for your goal.' },
  '/career/scholarships': { label: 'Scholarships', text: 'Scholarships you qualify for. Fill in the eligibility form once, then see each match with its amount and deadline.' },
  '/career/profile': { label: 'My Progress', text: 'Where you stand: your level and XP, your skills and achievements, and any tasks still to do from earlier days.' },
  '/career/badges': { label: 'Rewards', text: 'Your level, XP and badges, how close the next badge is, and the roadmap milestones you can share.' },
  '/interview': { label: 'Job Preparation', text: 'Get interview-ready: practise common questions, then take an AI mock interview by voice and get feedback to improve.' },
  '/jobs': { label: 'Jobs', text: 'Jobs that match your skills and goal. Filter by type and location, apply, and save the ones you like.' },
  '/institution': { label: 'Institution', text: 'Your record at your college: your admission and attendance in each subject.' },
  '/tips': { label: 'Tips & Tricks', text: 'Keyboard shortcuts for Windows and Mac, everyday hacks for study, money and health, handy AI tools with a link to each, and quick tips for studying, careers and staying safe online.' },
  '/360': { label: 'X3 Ranking', text: 'Your X3 Ranking activities and marks. Upload proof for each activity, and your ranking teacher checks it and gives the marks.' },
  '/games': { label: 'Games', text: "Quick memory, logic, word and number games. Each level's stars earn you XP, within today's play time." },
  '/competitions': { label: 'Competitions', text: 'Play Chess, rapid-fire rounds, coding clashes and IQ puzzles in competitions, for your college, and take part in quizzes and hackathons.' },
  '/linguistic/dashboard': { label: 'Language Learning', text: 'Your language dashboard: where you are, your streak and XP, your roadmap, each skill and your certificates. Tap Learn to go on with your path.' },
  '/linguistic': { label: 'Language Learning', text: 'Learn English step by step: vocabulary, grammar, reading and writing, speaking and listening, and Kannada–English translation.' }
};

// What each tab of a page is for, said every time a student opens
// that tab (asked 2026-10-15). Keyed by the page's ?tab= id; `default` is the
// tab the page shows with no ?tab. Written from what each panel shows (and the
// server's rules: the Global Quiz pays XP for a win, a
// competition takes teams from a college's coordinator).
const CAP_CLICK = `${LOOP_CLICK[0].toUpperCase()}${LOOP_CLICK.slice(1)}`;
const LOOP_TABS = {
  '/': {
    default: 'available',
    available: { label: 'Available Courses', text: `Courses you can join. ${CAP_CLICK} Enroll Now to see the price and join, or the play button to preview.` },
    completed: { label: 'Completed', text: 'Every course you have finished. Review Course takes you back through one whenever you like.' },
    quiz: { label: 'Global Quiz', text: 'A general-knowledge quiz your institution sets from time to time. One attempt each; score high enough and you win XP.' },
    activity: { label: 'Weekly activity', text: 'Your learning streak, the days you were active this week, and how this week compares with the last.' }
  },
  '/enrolled-courses': {
    default: 'courses',
    courses: { label: 'My courses', text: "The courses you're enrolled in, with how far you've got in each. Start, resume or review any of them." },
    organization: { label: 'Organization', text: 'Courses your organization made just for its students, all free. Start one and it opens straight away.' }
  },
  '/competitions': {
    default: 'games',
    games: { label: 'Games', text: 'Chess, Rapid Fire, Code Clash and Brain Sprint. See competitions shows the ones for each game; your college enters you in a team.' },
    competitions: { label: 'Competitions', text: "Inter-college competitions: live, open and coming up. Your college's coordinator picks the team, so ask them to put you in." },
    mine: { label: 'My Games', text: 'The competitions your coordinator put you in: your team, and your upcoming, live and finished matches.' },
    leaderboard: { label: 'Leaderboard', text: 'Overall rankings by college, team or player, from the points earned across every competition.' },
    results: { label: 'Results', text: 'The winners of every finished competition: first, second and third place.' },
    history: { label: 'History', text: 'Your own past competitions: your team, your place, the matches you won, and your certificate to download.' }
  },
  '/jobs': {
    default: 'jobs',
    jobs: { label: 'Jobs', text: 'Search for jobs: add your skills or resume, choose the job type and location, then Find jobs.' },
    match: { label: 'Career Match', text: 'Jobs ranked by how well they match your resume or your course skills, best match first.' },
    hidden: { label: 'Hidden Opportunities', text: 'Jobs you qualify for that a plain search would not show, found from your skills.' },
    saved: { label: 'Saved Jobs', text: 'The jobs you bookmarked, kept here so you can come back to them.' },
    opportunities: { label: 'Part-Time Jobs', text: "Part-time jobs on the dates you're free that match your interests. No resume needed." }
  }
};

function App() {
  const { pathname, search } = useLocation();
  // The pages visited, for every Back button (hooks/useGoBack.js).
  useTrackTrail();
  const here = pathname.replace(/\/+$/, '') || '/';
  useSayPageOnNav(here, new URLSearchParams(search).get('tab'), LOOP_PAGES, LOOP_TABS);
  // Yati is the students' companion: not on the teacher dashboard either.
  // Nor on the public certificate check (2026-11-11, the user: "remove mascot from this page").
  const showLoop = !LOOP_HIDDEN_ON.includes(here) && !here.startsWith('/teacher') && !here.startsWith('/parent') && !here.startsWith('/influencer') && here !== '/verify' && !here.startsWith('/verify/') && !here.startsWith('/apply/');
  // A game in play hides Loop without unmounting it (components/loopVisibility).
  // Not in Language Learning (2026-11-07, the user: "remove the side standing mascot from the multilingo section"): its own
  // mascot is in the lessons. Kept loaded, so it is back at once on the next page.
  const loopQuiet = useLoopHidden() || LOOP_QUIET_ON.includes(here) || here === '/linguistic' || here.startsWith('/linguistic/');
  // Invited onto a screen (the "more games" screen after a win, 2026-12-01): out and walking, above that screen.
  const loopOnStage = useLoopOnStage();
  const loopWalk = useLoopStageWalk(); // the column beside that screen's content it walks in; null (a phone): it stands
  const loopHidden = loopQuiet && !loopOnStage;
  return (
    <>
    {/* At most 120px on a laptop (the package's 170 filled too much of the
        screen) and 108px on a phone; within that it follows the screen, about
        a quarter of its shorter side (loop-walker.js, figH): ~94px on a 360px
        phone, ~101px on a 390px one.
        hint={false}: no "Drag to lead it…" pill in the corner, on any screen.
        On a phone its feet stay above the bottom bar (data-loop-skip). */}
    {showLoop && <LoopWalker hidden={loopHidden} mode={loopOnStage && loopWalk ? (loopWalk[2] === 'tap' ? 'follow' : 'roam') : 'stand'} roamX={loopOnStage && loopWalk ? loopWalk.slice(0, 2) : null} floorLow={loopOnStage} roamBand={loopOnStage && loopWalk ? 0.01 : 0} layer={loopOnStage ? 196 : null} side={loopOnStage ? 'left' : 'right'} greeting={LOOP_GREETING} explain={LOOP_EXPLAIN} describeButton={describeLoopButton} height={120} mobileHeight={108} hint={false} />}
    <Routes>
      {/* A college's public admission form (2026-11-16): the link it shares with new students. */}
      <Route path="/apply/:orgCode" element={<React.Suspense fallback={<ApplyFallback />}><ApplyPage /></React.Suspense>} />
      <Route path="/login" element={<Login />} />
      {/* Google sends the app's "Continue with Google" back here, and this hands it to the app (native/googleReturn.js). */}
      <Route path="/app-google" element={<React.Suspense fallback={<CareerFallback />}><AppGoogleReturn /></React.Suspense>} />
      <Route path="/signup" element={<React.Suspense fallback={<CareerFallback />}><Signup /></React.Suspense>} />
      <Route path="/reset-password" element={<React.Suspense fallback={<CareerFallback />}><ResetPassword /></React.Suspense>} />
      {/* A superadmin opening a student's dashboard from the admin Users page. */}
      <Route path="/admin-access" element={<React.Suspense fallback={<CareerFallback />}><AdminAccess /></React.Suspense>} />
      {/* …and a teacher's, from the admin Teachers page (2026-11-11). */}
      <Route path="/demo-switch" element={<React.Suspense fallback={<CareerFallback />}><DemoSwitch /></React.Suspense>} />
      <Route path="/admin-access/teacher" element={<React.Suspense fallback={<CareerFallback />}><TeacherAdminAccess /></React.Suspense>} />
      {/* …and an influencer's, from the admin Creators page (2026-12-16). */}
      <Route path="/admin-access/influencer" element={<React.Suspense fallback={<CareerFallback />}><InfluencerAdminAccess /></React.Suspense>} />
      {/* Public and outside the auth guard on purpose: Google's OAuth reviewer
          has to be able to open these, and so does anyone deciding whether to
          sign up at all. */}
      <Route path="/jobs/guardian/:token" element={<React.Suspense fallback={<CareerFallback />}><GuardianReview /></React.Suspense>} />
      {/* Anyone may check a Group Brain certificate's ID (its QR code opens this). */}
      <Route path="/verify/group-brain/:certId?" element={<React.Suspense fallback={<CareerFallback />}><VerifyCertificate /></React.Suspense>} />
      <Route path="/verify/certificate/:certId?" element={<React.Suspense fallback={<CareerFallback />}><VerifyCertificate /></React.Suspense>} />
      {/* Any certificate by its number: the one students write in their AI passport (2026-11-11). */}
      {/* An AI Passport sticker's QR: keeps the ID for sign-up or the claim popup. */}
      <Route path="/passport/:code?" element={<React.Suspense fallback={<CareerFallback />}><PassportLanding /></React.Suspense>} />
      <Route path="/verify/:number?" element={<React.Suspense fallback={<CareerFallback />}><VerifyPage /></React.Suspense>} />
      <Route path="/privacy" element={<React.Suspense fallback={<CareerFallback />}><Privacy /></React.Suspense>} />
      <Route path="/delete-account" element={<React.Suspense fallback={<CareerFallback />}><DeleteAccount /></React.Suspense>} />
      <Route path="/terms" element={<React.Suspense fallback={<CareerFallback />}><Terms /></React.Suspense>} />
      <Route path="/preview/:courseId" element={<React.Suspense fallback={<CareerFallback />}><CoursePreview /></React.Suspense>} />
      <Route path="/learning-bio/shared/:code" element={<React.Suspense fallback={<YatiLoader fullScreen label="Loading Learning Bio" />}><SharedBioPage /></React.Suspense>} />
      {/* RewardsProvider sits inside the auth guard so every page in the
          shell can show XP toasts and milestone celebrations. */}
      <Route path="/" element={<ProtectedRoute><RewardsProvider><StudentLayout /></RewardsProvider></ProtectedRoute>}>
        {/* Two routes, one component: see pages/Profile.jsx. The keys make each
            its own page — without them React would keep one instance across the
            switch, and an edit form left open on one would reappear on the other. */}
        <Route index element={<React.Suspense fallback={<CareerFallback />}><Profile key="dashboard" /></React.Suspense>} />
        <Route path="enrolled-courses" element={<React.Suspense fallback={<CareerFallback />}><EnrolledCourses /></React.Suspense>} />
        <Route path="learning-bio" element={<React.Suspense fallback={<CareerFallback />}><LearningBioPage /></React.Suspense>} />
        {/* Games: the brain games (Brain Boosters), a section of their own since
            2026-10-23 (no longer a Career Path tab); their server routes stay
            open when Career Path is locked. Competitions: Chess, the brain games, quizzes and hackathons. */}
        <Route path="games" element={<EnglishOnly><GamesGate><React.Suspense fallback={<CareerFallback />}><CareerProviders><CareerGames /></CareerProviders></React.Suspense></GamesGate></EnglishOnly>} />
        {/* A Group Brain room — its lobby, game and result — is part of Games, not Competitions. */}
        <Route path="games/play/:gameId" element={<EnglishOnly><GamesGate><React.Suspense fallback={<CareerFallback />}><GamePage /></React.Suspense></GamesGate></EnglishOnly>} />
        <Route path="competitions" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><CompetitionsOverview /></React.Suspense></EnglishOnly>} />
        {/* "Live now" left the tabs (2026-11-07): live competitions are on the Competitions page's Live & Upcoming. */}
        <Route path="competitions/live" element={<Navigate to="/competitions" replace />} />
        <Route path="competitions/open" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.open /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/registered" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.upcoming /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/upcoming" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.upcoming /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/completed" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.completed /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/games/:game" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.game /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/teams" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.teams /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/leaderboard" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.leaderboard /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/results" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><HUB.results /></React.Suspense></EnglishOnly>} />
        <Route path="360" element={<React.Suspense fallback={<CareerFallback />}><Student360 /></React.Suspense>} />
        {/* Digital Wellbeing (2026-12-18): the student turns on sharing their phone use with a parent (Android app, under-18). */}
        <Route path="digital-wellbeing" element={<React.Suspense fallback={<CareerFallback />}><StudentWellbeing /></React.Suspense>} />
        <Route path="tips" element={<React.Suspense fallback={<CareerFallback />}><TipsTricks /></React.Suspense>} />
        <Route path="institution" element={<React.Suspense fallback={<CareerFallback />}><Institution /></React.Suspense>} />
        <Route path="extracurricular" element={<React.Suspense fallback={<CareerFallback />}><ExtraCurricular /></React.Suspense>} />
        <Route path="extracurricular/:id" element={<React.Suspense fallback={<CareerFallback />}><ExtraCurricular /></React.Suspense>} />
        <Route path="ncc-nss" element={<Navigate to="/extracurricular" replace />} />
        <Route path="competitions/play/:gameId" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><GamePage /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/:id/quiz" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><QuizPage /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/arena" element={<Navigate to="/competitions/games/quizarena" replace />} />
        <Route path="competitions/arena/:id" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><ArenaDetail /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/arena/:id/play" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><ArenaPlay /></React.Suspense></EnglishOnly>} />
        <Route path="competitions/:id" element={<EnglishOnly><React.Suspense fallback={<CareerFallback />}><CompetitionDetail /></React.Suspense></EnglishOnly>} />
        <Route element={<React.Suspense fallback={<CareerFallback />}><JobPrepShell /></React.Suspense>}>
        <Route path="interview" element={<React.Suspense fallback={<CareerFallback />}><InterviewDashboard /></React.Suspense>} />
        <Route path="interview/practice" element={<React.Suspense fallback={<CareerFallback />}><PracticePage /></React.Suspense>} />
        <Route path="interview/aptitude" element={<React.Suspense fallback={<CareerFallback />}><AptitudePage /></React.Suspense>} />
        <Route path="interview/aptitude/:id" element={<React.Suspense fallback={<CareerFallback />}><AptitudePage /></React.Suspense>} />
        <Route path="interview/report/:id" element={<React.Suspense fallback={<CareerFallback />}><InterviewReport /></React.Suspense>} />
        <Route path="interview/report/:id/questions" element={<React.Suspense fallback={<CareerFallback />}><QuestionReview /></React.Suspense>} />
        <Route path="interview/history" element={<React.Suspense fallback={<CareerFallback />}><InterviewHistory /></React.Suspense>} />
        <Route element={<JobsGate />}>
          <Route element={<SkillsGate />}>
            <Route
              path="jobs"
              element={<React.Suspense fallback={<CareerFallback />}><Jobs /></React.Suspense>}
            />
          </Route>
        </Route>
        </Route>
        {/* The live interview covers the screen, outside Job Preparation's tabs. */}
        <Route path="interview/mock/:id" element={<React.Suspense fallback={<CareerFallback />}><MockInterview /></React.Suspense>} />
        <Route element={<LinguisticGate />}>
          {/* The tabs share the shell (stats, quests); the sessions below cover the whole screen. */}
          <Route path="linguistic" element={<React.Suspense fallback={<CareerFallback />}><LinguisticShell /></React.Suspense>}>
            <Route index element={<React.Suspense fallback={<CareerFallback />}><LinguisticHome /></React.Suspense>} />
            <Route path="practice" element={<React.Suspense fallback={<CareerFallback />}><LinguisticPractice /></React.Suspense>} />
            <Route path="badges" element={<React.Suspense fallback={<CareerFallback />}><LinguisticBadges /></React.Suspense>} />
            <Route path="writing" element={<React.Suspense fallback={<CareerFallback />}><LinguisticWriting /></React.Suspense>} />
            <Route path="notes" element={<React.Suspense fallback={<CareerFallback />}><LinguisticNotes /></React.Suspense>} />
            <Route path="sections" element={<React.Suspense fallback={<CareerFallback />}><LinguisticSections /></React.Suspense>} />
            <Route path="roadmap" element={<React.Suspense fallback={<CareerFallback />}><LinguisticRoadmap /></React.Suspense>} />
            <Route path="letters" element={<React.Suspense fallback={<CareerFallback />}><LinguisticLetters /></React.Suspense>} />
            <Route path="dashboard" element={<React.Suspense fallback={<CareerFallback />}><LinguisticDashboard /></React.Suspense>} />
            <Route path="ielts" element={<React.Suspense fallback={<CareerFallback />}><LinguisticIelts /></React.Suspense>} />
          </Route>
          {/* An IELTS section covers the whole screen, like a lesson. */}
          <Route path="linguistic/ielts/:attemptId/:section" element={<React.Suspense fallback={<CareerFallback />}><LinguisticIeltsTest /></React.Suspense>} />
          <Route path="linguistic/placement" element={<React.Suspense fallback={<CareerFallback />}><LinguisticPlacement /></React.Suspense>} />
          <Route path="linguistic/review" element={<React.Suspense fallback={<CareerFallback />}><LinguisticReview /></React.Suspense>} />
          <Route path="linguistic/daily" element={<React.Suspense fallback={<CareerFallback />}><LinguisticDaily /></React.Suspense>} />
          <Route path="linguistic/:module" element={<React.Suspense fallback={<CareerFallback />}><LinguisticModule /></React.Suspense>} />
          <Route path="linguistic/:module/:lessonId" element={<React.Suspense fallback={<CareerFallback />}><LinguisticLesson /></React.Suspense>} />
        </Route>
        <Route path="profile" element={<React.Suspense fallback={<CareerFallback />}><Profile key="profile" view="profile" /></React.Suspense>} />
        {X3StoreDemo && <Route path="x3-store" element={<React.Suspense fallback={<CareerFallback />}><X3StoreDemo /></React.Suspense>} />}
        <Route path="learn/:courseId" element={<React.Suspense fallback={<CareerFallback />}><CoursePlayer /></React.Suspense>} />

        {/* Career Path. The onboarding wizard sits outside the shell because it
            is a focused five-step flow — the section's tab strip has nothing to
            offer until it has been through once. */}
        <Route element={<CareerGate />}>
        {/* Scholarships is its own section in the navigation, but the list
            it shows is built with the student's Career Path resources, so it
            rides on the same switch. */}
        {/* Scholarships is a Career Path tab since 2026-10-27; an old link goes there. */}
        <Route path="scholarships" element={<Navigate to="/career/scholarships" replace />} />
        <Route
          path="career/onboarding"
          element={
            <React.Suspense fallback={<CareerFallback />}>
              <CareerProviders>
                <React.Suspense fallback={<CareerFallback />}>
                  <CareerOnboarding />
                </React.Suspense>
              </CareerProviders>
            </React.Suspense>
          }
        />
        <Route path="career" element={<React.Suspense fallback={<CareerFallback />}><CareerShell /></React.Suspense>}>
          <Route index element={<React.Suspense fallback={<CareerFallback />}><CareerOverview /></React.Suspense>} />
          <Route path="planner" element={<React.Suspense fallback={<CareerFallback />}><CareerPlanner /></React.Suspense>} />
          <Route path="calendar" element={<React.Suspense fallback={<CareerFallback />}><CareerCalendar /></React.Suspense>} />
          <Route path="roadmap" element={<React.Suspense fallback={<CareerFallback />}><CareerRoadmap /></React.Suspense>} />
          {/* Skills and What to learn are views of My Progress since 2026-10-29; old links land there. */}
          <Route path="skills" element={<SkillsRedirect />} />
          <Route path="recommendations" element={<Navigate to="/career/profile?view=learn" replace />} />
          <Route path="scholarships" element={<React.Suspense fallback={<CareerFallback />}><Scholarships /></React.Suspense>} />
          <Route path="profile" element={<React.Suspense fallback={<CareerFallback />}><CareerProfile /></React.Suspense>} />
          <Route path="badges" element={<React.Suspense fallback={<CareerFallback />}><CareerBadges /></React.Suspense>} />
          {/* The brain games (Brain Boosters) are the Games section since 2026-10-23; an old link goes there. */}
          <Route path="games" element={<Navigate to="/games" replace />} />
          <Route path="settings" element={<React.Suspense fallback={<CareerFallback />}><CareerSettings /></React.Suspense>} />
        </Route>
        </Route>
      </Route>
      <Route path="/influencer-google" element={<React.Suspense fallback={<YatiLoader fullScreen label="Opening" />}><InfluencerGoogleHandoff /></React.Suspense>} />
      <Route path="/influencer/login" element={<React.Suspense fallback={<YatiLoader fullScreen label="Opening" />}><InfluencerLogin /></React.Suspense>} />
      <Route path="/influencer/delete-account" element={<React.Suspense fallback={<YatiLoader fullScreen label="Opening" />}><InfluencerDeleteAccount /></React.Suspense>} />
      <Route path="/influencer" element={hasInfluencerSession()
        ? <React.Suspense fallback={<YatiLoader fullScreen label="Opening your studio" />}><InfluencerPortal /></React.Suspense>
        : <React.Suspense fallback={<YatiLoader fullScreen label="Opening" />}><CreatorsLanding /></React.Suspense>} />
      <Route path="/parent" element={<ParentRoute><React.Suspense fallback={<YatiLoader fullScreen label="Opening your dashboard" />}><ParentProvider><ParentLayout /></ParentProvider></React.Suspense></ParentRoute>}>
        <Route index element={<React.Suspense fallback={parentLoading}><ParentOverview /></React.Suspense>} />
        {PARENT_PAGES.map(([path, Page]) => <Route key={path} path={path} element={<React.Suspense fallback={parentLoading}><Page /></React.Suspense>} />)}
        <Route path="*" element={<Navigate to="/parent" replace />} />
      </Route>
      {/* Registering is the sign-up page's third choice (2026-11-19). */}
      <Route path="/parent/register" element={<Navigate to="/signup?as=parent" replace />} />
      <Route path="/teacher/sso" element={<TeacherSso />} />
      <Route path="/teacher" element={<TeacherRoute><React.Suspense fallback={<YatiLoader fullScreen label="Opening your dashboard" />}><TeacherProvider><TeacherLayout /></TeacherProvider></React.Suspense></TeacherRoute>}>
        <Route index element={researchPage(TeacherDashboard)} />
        <Route path="methods" element={researchPage(TeacherMethodologies)} />
        <Route path="methods/:key" element={researchPage(TeacherMethodologies)} />
        <Route path="research-path" element={researchPage(TeacherResearchPath)} />
        <Route path="publications" element={researchPage(TeacherPublications)} />
        <Route path="thesis" element={researchPage(TeacherThesisList)} />
        <Route path="thesis/:id" element={researchPage(TeacherThesisEditor)} />
        <Route path="writing" element={researchPage(TeacherWriting)} />
        <Route path="writing/:id" element={researchPage(TeacherWritingEditor)} />
        <Route path="plagiarism" element={researchPage(TeacherPlagiarism)} />
        <Route path="clubs" element={teacherPage(TeacherClubs)} />
        <Route path="attendance" element={teacherPage(TeacherAttendance)} />
        <Route path="notices" element={teacherPage(TeacherNotices)} />
        <Route path="exams" element={teacherPage(TeacherExamManagement)} />
        <Route path="exams/:part" element={teacherPage(TeacherExamManagement)} />
        <Route path="exams/:part/:id" element={teacherPage(TeacherExamManagement)} />
        <Route path="exams/:part/:id/:mode" element={teacherPage(TeacherExamManagement)} />
        <Route path="department" element={teacherPage(TeacherDepartment)} />
        <Route path="academic/:part" element={teacherPage(TeacherAcademic)} />
        <Route path="department/:part" element={teacherPage(TeacherDepartment)} />
        <Route path="scout-units" element={<FeatureOnly on={(t) => t?.scouts === true}>{teacherPage(TeacherScoutUnits)}</FeatureOnly>} />
        <Route path="360" element={<FeatureOnly on={(t) => Boolean(t?.mentor360)}>{teacherPage(TeacherMentor360)}</FeatureOnly>} />
        <Route path="profile" element={teacherPage(TeacherProfile)} />
        <Route path="*" element={<Navigate to="/teacher" replace />} />
      </Route>
      {MascotDemo && <Route path="/dev/mascot" element={<React.Suspense fallback={<CareerFallback />}><MascotDemo /></React.Suspense>} />}
      <Route path="*" element={<React.Suspense fallback={<CareerFallback />}><NotFound /></React.Suspense>} />
    </Routes>
    </>
  );
}

export default App;
