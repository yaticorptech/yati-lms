/**
 * The teacher dashboard's frame. From the sidebar breakpoint up: a sidebar
 * with the six tools grouped as Research and Writing, and the teacher at its
 * foot. Below it: a top bar with a menu, and a bottom bar with the five
 * places a teacher goes most.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    LayoutDashboard, FlaskConical, Route, BookMarked, FileText, ShieldCheck, PenLine, LogOut, Menu, X, Users, Compass, Orbit, MessageCircleQuestion, CalendarCheck, Megaphone, Building2, ChevronDown, ClipboardCheck, GraduationCap, CalendarRange, Lock, BookOpen, Trophy, ArrowLeft, NotebookPen, Settings2, FileText as PaperIcon, ListChecks, BarChart3, Award, PenSquare, Repeat2, CalendarOff, ListTodo
} from 'lucide-react';
import { useTeacher, hasResearch } from './useTeacher';
import useBackClose from '../native/useBackClose';
import TeacherBottomNav from './TeacherBottomNav';
import { useMissingProfile } from './profileGate';
import CompleteProfileFirst from './CompleteProfileFirst';
import TeacherSupport from './TeacherSupport';
import { TeacherAvatar } from './ui';
import { initialsOf } from './kit';
import teacherApi, { isEmbedded, readTeacherAdminView } from './teacherSession';
import DemoBar from '../components/DemoBar';
// Exam notifications (2026-12-23): invigilation duties, subjects' exam dates, marks returned (./exams/ExamBell.jsx).
import ExamBell from './exams/ExamBell';

const NAV = [
    { items: [{ to: '/teacher', label: 'Dashboard', icon: LayoutDashboard, end: true, color: 'emerald' }] },
    {
        title: 'Research', items: [
            { to: '/teacher/methods', label: 'Research Methodologies', short: 'Methods', icon: FlaskConical, color: 'sky' },
            { to: '/teacher/research-path', label: 'Research Path', short: 'Path', icon: Route, color: 'emerald' },
            { to: '/teacher/publications', label: 'Publications Map', short: 'Papers', icon: BookMarked, color: 'violet' }
        ]
    },
    {
        title: 'Writing', items: [
            { to: '/teacher/thesis', label: 'Thesis Writing', short: 'Thesis', icon: FileText, color: 'amber' },
            { to: '/teacher/writing', label: 'Independent Writing', short: 'Writing', icon: PenLine, color: 'rose' },
            { to: '/teacher/plagiarism', label: 'Plagiarism Check', short: 'Check', icon: ShieldCheck, color: 'indigo' }
        ]
    },
    // The clubs the organization put this teacher in charge of (pages/Clubs.jsx),
    // and the Scouts & Guides units it made them a leader of (pages/ScoutUnits.jsx).
    // My Clubs shows only to a teacher in charge of a club (asked 2026-10-27).
    { title: 'Activities', items: [
        { to: '/teacher/clubs', label: 'My Clubs', short: 'Clubs', icon: Users, clubsOnly: true },
        { to: '/teacher/scout-units', label: 'My Units', short: 'Units', icon: Compass }
    ] }
];
const BOTTOM = ['/teacher', '/teacher/research-path', '/teacher/publications', '/teacher/thesis', '/teacher/writing'];
const ALL = NAV.flatMap((g) => g.items);
// A teacher without an AI card has only what their organization turned on.
const UNITS = { to: '/teacher/scout-units', label: 'My Units', short: 'Units', icon: Compass, color: 'amber' };
const CLUBS = { to: '/teacher/clubs', label: 'My Clubs', short: 'Clubs', icon: Users, color: 'violet', clubsOnly: true };
// 360: the classes they teach (course, section, subject) and their students (pages/Mentor360.jsx).
const MENTOR = { to: '/teacher/360', label: 'X3 Ranking', short: 'Ranking', icon: Orbit, color: 'teal' };
// Campus: attendance for the subjects their department gave them (pages/Attendance.jsx).
// A subject teacher's own announcements (2026-12-22): the HOD's page, for the classes they teach.
const NOTICES = { to: '/teacher/notices', label: 'Announcements', short: 'Notices', icon: Megaphone, color: 'amber' };
const ATTENDANCE = { to: '/teacher/attendance', label: 'Attendance', short: 'Attendance', icon: CalendarCheck, color: 'emerald' };
// Campus: the head of a department sets its timetable and posts announcements (pages/Department.jsx).
const DEPARTMENT = { to: '/teacher/department', label: 'My department', short: 'Department', icon: Megaphone, color: 'amber' };
// The HOD's parts of their department, each its own menu item (2026-11-14); locked ones greyed.
// The HOD's department, in working order (2026-11-14): who is in it, what is taught and when,
// how the students are doing, then notices, mentoring and the department's ranking.
const HOD_ITEMS = [
    { to: '/teacher/department/students', label: 'Students', short: 'Students', icon: GraduationCap, color: 'indigo' },
    { to: '/teacher/department/teachers', label: 'Teachers', short: 'Teachers', icon: Users, color: 'rose' },
    { to: '/teacher/department/subjects', label: 'Subjects', short: 'Subjects', icon: BookOpen, color: 'emerald' },
    { to: '/teacher/department/timetable', label: 'Timetable', short: 'Timetable', icon: CalendarRange, color: 'sky' },
    { to: '/teacher/department/attendance', label: 'Attendance report', short: 'Report', icon: ClipboardCheck, color: 'teal' },
    { to: '/teacher/department/announcements', label: 'Announcements', short: 'Notices', icon: Megaphone, color: 'amber' },
    { to: '/teacher/department/mentors', label: 'Mentors', short: 'Mentors', icon: Orbit, color: 'teal' },
    { to: '/teacher/department/ranking', label: 'Department ranking', short: 'Ranking', icon: Trophy, color: 'amber' }
];
// Academic management (2026-12-23, ./academic): the head's students, faculty, subjects and substitutions — the
// class timetable stays the department's own page — and every campus teacher's syllabus, leave and substitutions.
const ACADEMIC_HOD = [
    { to: '/teacher/academic/students', label: 'Students', short: 'Students', icon: GraduationCap, color: 'indigo' },
    { to: '/teacher/academic/faculty', label: 'Faculty', short: 'Faculty', icon: Users, color: 'rose' },
    { to: '/teacher/academic/subjects', label: 'Subjects', short: 'Subjects', icon: BookOpen, color: 'emerald' }
];
const SUBSTITUTIONS = { to: '/teacher/academic/substitutions', label: 'Substitutions', short: 'Substitutions', icon: Repeat2, color: 'amber' };
const MY_ACADEMIC = [
    { to: '/teacher/academic/my-syllabus', label: 'My Syllabus', short: 'Syllabus', icon: ListTodo, color: 'emerald' },
    { to: '/teacher/academic/my-leave', label: 'My Leave', short: 'Leave', icon: CalendarOff, color: 'rose' },
    { to: '/teacher/academic/my-substitutions', label: 'My Substitutions', short: 'Substitutions', icon: Repeat2, color: 'amber' }
];
// Exam management (2026-12-23): the head of department's examinations (./exams) — set up, timetabled, their
// question papers, and the department's internal assessments and assignments.
const EXAM_ITEMS = [
    // Exam Timetable and Question Papers are tabs of Examinations now (2026-12-24, the user), not menu items.
    { to: '/teacher/exams/setup', label: 'Examinations', short: 'Exams', icon: Settings2, color: 'emerald', also: ['/teacher/exams/timetable', '/teacher/exams/papers'] },
    { to: '/teacher/exams/assessments', label: 'Internal Assessment', short: 'Internals', icon: ListChecks, color: 'amber' },
    { to: '/teacher/exams/marks', label: 'Marks Verification', short: 'Marks', icon: ClipboardCheck, color: 'teal' },
    { to: '/teacher/exams/results', label: 'Results & Grades', short: 'Results', icon: Award, color: 'emerald' }
    // Exam Analytics removed (2026-12-24, the user).
];
// Every teacher of an organization (2026-12-23, the user: on every teacher's dashboard): the papers they
// invigilate, and for their subjects their own marks, question papers and assessments (exams/Duties.jsx).
// Not for a head of department (2026-12-23, the user): their menu has the department's exam pages instead.
const EXAM_DUTIES = { to: '/teacher/exams/duties', label: 'My Exam Duties', short: 'Exam duties', icon: PenSquare, color: 'violet' };
// Their subjects' question papers, to upload for the head's review (2026-12-23).
const MY_PAPERS = { to: '/teacher/exams/my-papers', label: 'Question Papers', short: 'Papers', icon: PaperIcon, color: 'sky' };
const MY_ASSESSMENTS = { to: '/teacher/exams/my-assessments', label: 'Internal Assessment', short: 'Internals', icon: ListChecks, color: 'amber' };
/**
 * The menu from what the organization turned on for this teacher (Teachers →
 * the switches, 2026-10-30): 360 and Scouts & Guides (My Units), one, both or
 * neither; My Clubs only while they are in charge of a club. With a card the
 * research tools come first, as before.
 */
const navFor = (research, mentor, scouts, attendance, hod, rankingName = 'X3 Ranking', campus = false) => {
    // Set out by what the work is (2026-12-22, the user's order), not by whose it is: teaching and its people,
    // then attendance and ranking — the teacher's own beside the department's — then the department's
    // mentors and notices, then activities and research. A section shows only with something in it.
    const dep = (part, label) => { const i = hod && HOD_ITEMS.find((x) => x.to.endsWith(`/${part}`)); return i ? [{ ...i, ...(label ? { label } : {}) }] : []; };
    // My Classes (2026-12-24, the user): only on the head's dashboard, right after Dashboard — their own class
    // attendance and internal assessment marks, which go to their students like any teacher's.
    const myClasses = { title: 'My Classes', icon: CalendarCheck, collapsible: false, items: [{ ...ATTENDANCE, label: 'My Attendance', short: 'Attendance' }, { ...MY_ASSESSMENTS, label: 'My Internal Assessment' }] };
    const sections = (collapsible) => [
        ...(hod ? [{ ...myClasses, collapsible }] : []),
        { title: 'Academic management', icon: GraduationCap, collapsible, items: hod ? [...ACADEMIC_HOD, ...dep('timetable'), SUBSTITUTIONS, MY_ACADEMIC[0]] : (attendance || campus) ? MY_ACADEMIC : [] },
        { title: 'Exam management', icon: NotebookPen, collapsible, items: hod ? EXAM_ITEMS : (attendance || campus) ? [EXAM_DUTIES, MY_PAPERS, MY_ASSESSMENTS] : [] },
        { title: 'Attendance & monitoring', icon: CalendarCheck, collapsible, items: [...(attendance && !hod ? [ATTENDANCE] : []), ...dep('attendance', 'Attendance Reports'), ...(mentor ? [{ ...MENTOR, label: rankingName, short: rankingName }] : []), ...dep('ranking', `Department ${rankingName}`)] },
        { title: 'Department coordination', icon: Building2, collapsible, items: [...dep('mentors'), ...(hod ? dep('announcements') : attendance ? [NOTICES] : [])] }
    ].filter((g) => g.items.length);
    if (research) {
        const activities = NAV[NAV.length - 1].items.filter((i) => scouts || i.to !== UNITS.to).map((i) => ({ ...i, color: i.to === UNITS.to ? 'amber' : 'violet' }));
        return [
            NAV[0],
            ...sections(true),
            ...(activities.length ? [{ title: 'Activities', icon: Users, collapsible: true, items: activities }] : []),
            { title: 'Research & publications', icon: FlaskConical, collapsible: true, items: [...NAV[1].items, ...NAV[2].items] }
        ];
    }
    return [...sections(false), { title: 'Activities', items: [...(scouts ? [UNITS] : []), CLUBS] }];
};


// The menu in one green on a white panel (2026-12-22), no colour per item: dark words, green icons. Only the page
// you are on is green — a band round on the left that runs to the panel's right edge, the white curving away
// above and below it there — its icon in a white disc. No green line down the edge (the user's ask).
const navClass = ({ isActive }) => `relative flex items-center gap-3 rounded-l-full py-1.5 pl-1.5 pr-3 text-sm transition-colors ${isActive
    ? "bg-emerald-700 font-semibold text-white before:pointer-events-none before:absolute before:bottom-full before:right-0 before:h-4 before:w-4 before:bg-[radial-gradient(circle_at_0_0,transparent_calc(1rem-0.5px),var(--color-emerald-700)_1rem)] before:content-[''] after:pointer-events-none after:absolute after:right-0 after:top-full after:h-4 after:w-4 after:bg-[radial-gradient(circle_at_0_100%,transparent_calc(1rem-0.5px),var(--color-emerald-700)_1rem)] after:content-['']"
    : 'font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-900'}`;
const NavItem = ({ item, onPick, tabIndex }) => {
    const { pathname } = useLocation();
    // An item can also stand for other pages (its tabs): it is green on them too.
    const also = (item.also || []).some((p) => pathname === p || pathname.startsWith(`${p}/`));
    return (
    <NavLink to={item.to} end={item.end} onClick={onPick} tabIndex={tabIndex} className={(a) => `${navClass({ isActive: a.isActive || also })} ${item.locked ? 'opacity-60' : ''}`}>
        {({ isActive: hit }) => { const isActive = hit || also; return (
            <>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isActive ? 'bg-white text-emerald-700' : 'text-emerald-700'}`}><item.icon size={17} aria-hidden="true" /></span>
                <span className="flex-1">{item.label}</span>
                {item.locked && <Lock size={12} className="shrink-0 opacity-70" aria-label="Locked" />}
            </>
        ); }}
    </NavLink>
    );
};

// Whether this teacher is in charge of any club: asked when the app opens and
// whenever it comes back to the screen (an organization may assign them in
// the meantime), and remembered for the session so "My Clubs" does not
// blink in on every page.
const CLUBS_KEY = 'teacher-has-clubs';
const useHasClubs = (teacherId) => {
    const [has, setHas] = useState(() => { try { return !!teacherId && sessionStorage.getItem(CLUBS_KEY) === String(teacherId); } catch { return false; } });
    useEffect(() => {
        if (!teacherId) return undefined;
        let live = true;
        const check = () => teacherApi.get('/clubs').then((r) => {
            if (!live) return;
            const yes = (r.data?.clubs || []).length > 0;
            setHas(yes);
            try {
                if (yes) sessionStorage.setItem(CLUBS_KEY, String(teacherId));
                else sessionStorage.removeItem(CLUBS_KEY);
            } catch { /* storage unavailable */ }
        }).catch(() => {});
        check();
        const onShow = () => { if (document.visibilityState === 'visible') check(); };
        document.addEventListener('visibilitychange', onShow);
        return () => { live = false; document.removeEventListener('visibilitychange', onShow); };
    }, [teacherId]);
    return has;
};

// Whether this teacher has subjects to take attendance for (Campus on, and a department gave them one).
const ATT_KEY = 'teacher-has-attendance';
const HOD_KEY = 'teacher-is-hod';
/** [has subjects, heads a department] — asked of /campus, remembered in this browser until the answer changes. */
const useHasAttendance = (teacherId) => {
    const read = (k) => { try { return !!teacherId && localStorage.getItem(k) === String(teacherId); } catch { return false; } };
    const [has, setHas] = useState(() => read(ATT_KEY));
    const [hod, setHod] = useState(() => read(HOD_KEY));
    // What the organization calls X3 Ranking (e.g. "Swastika 360"), for the menu.
    const [name, setName] = useState(() => { try { return sessionStorage.getItem('teacher-ranking-name') || 'X3 Ranking'; } catch { return 'X3 Ranking'; } });
    useEffect(() => { try { sessionStorage.setItem('teacher-ranking-name', name); } catch { /* storage unavailable */ } }, [name]);
    useEffect(() => {
        if (!teacherId) return undefined;
        let live = true;
        const keep = (k, yes) => { try { if (yes) localStorage.setItem(k, String(teacherId)); else localStorage.removeItem(k); } catch { /* storage unavailable */ } };
        let timer;
        const ask = (tries) => teacherApi.get('/campus').then((r) => {
            if (!live) return;
            const yes = (r.data?.subjects || []).length > 0; const head = (r.data?.hodOf || []).length > 0;
            setHas(yes); setHod(head); keep(ATT_KEY, yes); keep(HOD_KEY, head);
            if (r.data?.rankingName) setName(r.data.rankingName);
        }).catch((err) => {
            if (!live) return;
            const status = err?.response?.status;
            // Server not reachable or failing (2026-12-24, the user: a refresh while it restarted showed a head the
            // teacher menu): keep the role we knew and ask again shortly — only a real answer changes it.
            if (!status || status >= 500) { if (tries < 5) timer = setTimeout(() => ask(tries + 1), 3000); return; }
            setHas(false); setHod(false); keep(ATT_KEY, false); keep(HOD_KEY, false);
            // No Campus: the name from X3 Ranking itself (a mentor without classes).
            teacherApi.get('/360').then((x) => { if (live && x.data?.title) setName(x.data.title); }).catch(() => {});
        });
        ask(0);
        return () => { live = false; clearTimeout(timer); };
    }, [teacherId]);
    return [has, hod, name];
};

/** A dropdown section of the menu: opens by itself on the page it holds; remembered otherwise. */
const NavSection = ({ group, onPick }) => {
    const { pathname } = useLocation();
    const here = group.items.some((i) => [i.to, ...(i.also || [])].some((t) => pathname === t || pathname.startsWith(`${t}/`)));
    // Closed by default (2026-11-14): only the section holding the page you are on opens by itself.
    const [open, setOpen] = useState(here);
    useEffect(() => { if (here) setOpen(true); }, [here]);
    const toggle = () => setOpen((o) => !o);
    const id = `nav-${group.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return (
        <div>
            <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id}
                className={`flex w-[calc(100%-0.75rem)] items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider transition-colors hover:bg-slate-50 ${here ? 'text-emerald-800' : 'text-slate-400 hover:text-slate-600'}`}>
                <span className="flex-1 whitespace-nowrap">{group.title}</span>
                <ChevronDown size={15} aria-hidden="true" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
            <div id={id} className={`grid transition-[grid-template-rows] duration-200 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="min-h-0 overflow-hidden">
                    <div className="space-y-1 py-1">
                        {group.items.map((item) => (
                            <NavItem key={item.to} item={item} onPick={onPick} tabIndex={open ? undefined : -1} />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

/**
 * Back (2026-11-14, user: "add back buttons, no page has one"): on every page but the Dashboard, a
 * back button with the page's name — to the page before, or the Dashboard when opened directly.
 */
const BackBar = ({ nav }) => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const path = pathname.replace(/\/$/, '');
    if (path === '/teacher' || path === '') return null;
    const items = nav.flatMap((g) => g.items);
    const here = items.filter((i) => path === i.to || path.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
    const label = here?.label || (path.startsWith('/teacher/profile') ? 'My profile' : '');
    const back = () => { if (window.history.length > 1 && window.history.state?.idx > 0) navigate(-1); else navigate('/teacher'); };
    return (
        <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={back} aria-label="Back"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:border-emerald-300 hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                <ArrowLeft size={18} aria-hidden="true" />
            </button>
            {label && <h1 className="min-w-0 truncate text-lg font-semibold text-slate-900">{label}</h1>}
        </div>
    );
};

const NavList = ({ onPick, nav, hasClubs }) => (
    <nav aria-label="Teacher" className="space-y-4">
        {nav.map((group) => ({ ...group, items: group.items.filter((item) => !item.clubsOnly || hasClubs) })).filter((group) => group.items.length).map((group, i) => (group.collapsible ? <NavSection key={group.title} group={group} onPick={onPick} /> : (
            <div key={group.title || i}>
                {group.title && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.title}</p>}
                <div className="space-y-1">
                    {group.items.map((item) => (
                        <NavItem key={item.to} item={item} onPick={onPick} />
                    ))}
                </div>
            </div>
        )))}
    </nav>
);

const Brand = ({ hod }) => (
    <Link to="/teacher" className="flex min-w-0 items-center gap-2">
        <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-8 w-auto max-w-[160px] object-contain" />
        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">{hod ? 'HOD' : 'Teacher'}</span>
    </Link>
);

const Me = ({ teacher, hod }) => (
    <Link to="/teacher/profile" className="flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-50">
        <TeacherAvatar teacher={teacher} />
        <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900">{teacher?.name || 'Teacher'}</span>
            <span className="block truncate text-xs text-slate-500">{hod ? 'HOD · Head of Department' : (teacher?.designation === 'HOD' ? '' : teacher?.designation) || teacher?.institution || 'My profile'}</span>
        </span>
    </Link>
);

// Contact support (./TeacherSupport.jsx), above the teacher at the sidebar's foot.
const SupportButton = ({ onClick }) => (
    <button type="button" onClick={onClick} aria-haspopup="dialog"
        className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:border-emerald-200 hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
        <MessageCircleQuestion size={18} aria-hidden="true" /> Contact Support
    </button>
);

const SignOut = ({ onClick }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
        <LogOut size={18} className="text-slate-400" aria-hidden="true" /> Sign out
    </button>
);

export default function TeacherLayout() {
    const { teacher, signOut } = useTeacher();
    const [adminView] = useState(readTeacherAdminView);
    const hasClubs = useHasClubs(teacher?._id);
    const research = hasResearch(teacher);
    const mentor = Boolean(teacher?.mentor360);
    const scouts = teacher?.scouts === true;
    const [hasAttendance, isHod, rankingName] = useHasAttendance(teacher?._id);
    const nav = navFor(research, mentor, scouts, hasAttendance || (!research && Boolean(teacher?.organizationId)), isHod, rankingName, Boolean(teacher?.organizationId));
    // Nothing turned on and no club: no bottom bar rather than an empty one.
    // The phone bar: Dashboard, then My department (HOD) and Attendance, then the research tools — five in all.
    const campusBar = [...(isHod ? [{ ...DEPARTMENT, to: '/teacher/department/subjects' }] : []), ...(hasAttendance ? [ATTENDANCE] : [])];
    const bottom = research
        ? [ALL[0], ...campusBar, ...BOTTOM.slice(1).map((to) => ALL.find((x) => x.to === to))].slice(0, 5)
        : nav[0].items.filter((i) => !i.clubsOnly || hasClubs);
    const [menuOpen, setMenuOpen] = useState(false);
    const [supportOpen, setSupportOpen] = useState(false);
    const location = useLocation();
    useBackClose(() => setMenuOpen(false), menuOpen);
    // Without a card: the profile is completed before the other pages open (./profileGate.jsx).
    const missing = useMissingProfile(teacher, !research && Boolean(teacher), location.pathname);
    const gated = missing.length > 0 && !['/teacher/profile', '/teacher/360', '/teacher/attendance', '/teacher/department'].includes(location.pathname.replace(/\/$/, '')) && !location.pathname.startsWith('/teacher/department/') && !location.pathname.startsWith('/teacher/exams');
    useEffect(() => { window.scrollTo?.(0, 0); }, [location.pathname]);
    // Inter on the teacher side, popups included (they render outside this tree).
    useEffect(() => {
        document.body.classList.add('teacher-ui');
        return () => document.body.classList.remove('teacher-ui');
    }, []);

    // Opened from the organization panel's Research tab: the page alone; the panel has the tabs.
    if (isEmbedded()) return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><Outlet /></main>;

    return (
        <div className="min-h-screen overflow-x-clip bg-[#f9fbfd]">
            {/* Sidebar */}
            <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-white shadow-[1px_0_0_0_#e2e8f0] sidebar:flex">
                <div className="flex h-16 items-center border-b border-slate-200 px-5"><Brand hod={isHod} /></div>
                <div className="min-h-0 flex-1 overflow-y-auto py-5 pl-3"><NavList nav={nav} hasClubs={hasClubs} /></div>
                {/* Notifications, support and the profile live in the profile menu on the dashboard (2026-12-26, the user). */}
                <div className="space-y-1 border-t border-slate-200 p-3">
                    <SignOut onClick={signOut} />
                </div>
            </aside>

            {/* Phone and tablet top bar */}
            <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sidebar:hidden">
                <Brand hod={isHod} />
                <div className="flex items-center gap-1">
                    {teacher?.organizationId && <ExamBell variant="icon" />}
                    <Link to="/teacher/profile" aria-label="My profile" className="rounded-full p-1 hover:bg-slate-100"><TeacherAvatar teacher={teacher} className="h-8 w-8 text-[11px]" /></Link>
                    <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} className="rounded-full p-2 text-slate-600 hover:bg-slate-100"><Menu size={22} /></button>
                </div>
            </header>

            {menuOpen && (
                <div className="fixed inset-0 z-[60] sidebar:hidden">
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                    <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 right-0 flex w-[min(20rem,85vw)] flex-col bg-white shadow-2xl">
                        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
                            <span className="text-sm font-semibold text-slate-900">Menu</span>
                            <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu" className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto py-4 pl-3"><NavList nav={nav} hasClubs={hasClubs} onPick={() => setMenuOpen(false)} /></div>
                        <div className="space-y-1 border-t border-slate-200 p-3" onClick={(e) => { if (e.target.closest('a')) setMenuOpen(false); }}>
                            <SupportButton onClick={() => { setMenuOpen(false); setSupportOpen(true); }} />
                            <Me teacher={teacher} hod={isHod} />
                            <SignOut onClick={signOut} />
                        </div>
                    </div>
                </div>
            )}

            <main className="min-w-0 px-4 pb-28 pt-20 sidebar:ml-64 sidebar:px-8 sidebar:pb-10 sidebar:pt-8">
                {/* A demo (presentation) card: says so, and changes to its student or organisation dashboard. */}
                <DemoBar as="teacher" name={teacher?.name} className="mx-auto mb-4 w-full max-w-[100rem] rounded-xl" />
                {/* A super admin working in this teacher's dashboard: said plainly, with the way out. */}
                {adminView && (
                    <div role="status" className="mx-auto mb-4 flex w-full max-w-[100rem] items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                        <p className="min-w-0 flex-1">
                            <span className="font-semibold">Viewing {teacher?.name || adminView.name}</span>
                            <span className="hidden sm:inline"> as the platform administrator ({adminView.by})</span> · actions count as the teacher's
                        </p>
                        <button type="button" onClick={() => { window.close(); signOut(); }} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">
                            Exit
                        </button>
                    </div>
                )}
                {/* Every page fills the space beside the sidebar: a 72rem cap
                    left wide empty margins on a laptop (2026-10-28). The cap
                    that is left only stops lines stretching on a very wide
                    monitor. */}
                <div className="mx-auto w-full max-w-[100rem]">
                    {!gated && <div className="mb-4 empty:hidden"><BackBar nav={nav} /></div>}
                    {gated ? <CompleteProfileFirst missing={missing} /> : <Outlet />}
                </div>
            </main>

            {supportOpen && <TeacherSupport teacher={teacher} onClose={() => setSupportOpen(false)} />}

            {/* Phone bottom bar, in the students' style */}
            {bottom.length > 0 && <TeacherBottomNav items={bottom} teacher={teacher} />}
        </div>
    );
}
