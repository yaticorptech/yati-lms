/**
 * The shell an organization administrator works inside — the same sidebar,
 * header, session timeout and logout confirmation as the platform panel, with
 * its own four-item navigation — a sidebar on a desktop, a bar along the bottom
 * on a phone — and the organization's name and ID in place of
 * the platform logo's subtitle.
 *
 * It asks the server for its own status before rendering anything. An
 * organization that is pending, suspended, rejected or inactive gets the status
 * screen instead of the dashboard, because the API behind every page would
 * refuse it anyway — this turns a wall of 403s into one clear explanation.
 * The check is a read, not the security boundary: the server enforces it.
 */
import React, { Suspense, useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard, Users, BookOpen, Settings, LogOut, RefreshCw, Trophy,
    Clock, Ban, XCircle, Copy, Check, Loader2, Eye, ArrowLeft, Hourglass, Presentation, Shield, FlaskConical, UserCog, Megaphone, Orbit, LifeBuoy, MessageCircleQuestion, School,
    ChevronDown, UserPlus, CalendarCheck, ClipboardList, Wallet, Landmark, MessageSquareText, Building2, Radio, Inbox, Lock
} from 'lucide-react';
import api from '../utils/api';
import useAutoLogout from '../utils/useAutoLogout';
import initials from '../utils/initials';
import OrgBottomNav from '../components/OrgBottomNav';
import PullToRefresh from '../components/PullToRefresh';
import PageLoading from '../components/PageLoading';
import { getViewedOrganization, stopViewingOrganization } from '../utils/viewOrganization';
import { getViewedStaff, closeStaffDashboard } from '../utils/viewStaff';
import useCenterTabs from '../hooks/useCenterTabs';
import ErrorBoundary from '../components/ErrorBoundary';
import { Dialog, DialogTitle } from '../components/orgUi';
import OrgProfileLock from '../components/OrgProfileLock';
import OrgSupportDialog from '../components/OrgSupportDialog';
import { useOrgProfile } from '../utils/orgProfile';
import { CAMPUS_HOME, CAMPUS_ITEMS, MOVED_INTO_CAMPUS, REPLACED_BY_CAMPUS, labelOf, campusStaffRole } from '../campus/menu';
import CampusStaffLayout from '../campus/StaffLayout';
import DemoSwitchBar from '../components/DemoSwitchBar';
import { useCampusCounts, countOf } from '../campus/counts';

// `short` is the bottom bar's label on a phone. The bar scrolls (2026-11-02), so
// every section is in it, the sidebar-only ones too.
const NAV = [
    { to: '/organization', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, exact: true },
    // Students asking to join are a tab here (Students → Requests); the badge is their count.
    { to: '/organization/students', label: 'Students', short: 'Students', icon: Users, badge: 'pendingRequests' },
    // Its teachers, and teachers asking to join (src/pages/org/OrgTeachers.jsx).
    { to: '/organization/teachers', label: 'Teachers', short: 'Teachers', icon: Presentation, badge: 'pendingTeacherRequests' },
    { to: '/organization/courses', label: 'Courses', short: 'Courses', icon: BookOpen },
    // The 360 activities, their marks and "Open 360 to students" (src/pages/org/Org360Activities.jsx).
    { to: '/organization/360-activities', label: 'X3 Ranking', short: 'X3 Ranking', icon: Orbit },
    // Extra-curricular: NCC, NSS, Scouts & Guides and clubs (src/pages/org/OrgNccNss.jsx).
    { to: '/organization/ncc-nss', label: 'Extra-curricular', short: 'Extra-curricular', icon: Shield },
    // Inter-college competitions: register the college's team, pick players.
    { to: '/organization/competitions', label: 'Competitions', short: 'Competitions', icon: Trophy },
    // Who signs in to this dashboard with full access (src/pages/org/OrgUsers.jsx).
    // No Audit log here since 2026-10-30: changes are still recorded, for the platform's admins.
    // Students' help requests sent to the organization (2026-11-14).
    { to: '/organization/student-requests', label: 'Student requests', short: 'Requests', icon: LifeBuoy },
    // Announcements to the parents of its students (2026-11-19, src/pages/org/OrgParentAnnouncements.jsx).
    { to: '/organization/parent-announcements', label: 'Parent announcements', short: 'Parents', icon: Megaphone },
    { to: '/organization/users', label: 'Users', short: 'Users', icon: UserCog },
    { to: '/organization/settings', label: 'Settings', short: 'Settings', icon: Settings }
];
// A teacher signed in to this panel (Teachers → Organisation dashboard) sees
// only what they may use — the server refuses the rest (staffMay in
// organizations/middleware/authMiddleware.js) — and Research, their teacher
// dashboard, when they have that too.
// Campus — the student management system (src/campus) — as a dropdown in the menu (2026-11-14).
const CampusMenu = ({ isActive, pathname, counts }) => {
    const waiting = (counts?.requests || 0) + (counts?.applications || 0);
    const here = [CAMPUS_HOME, ...MOVED_INTO_CAMPUS].some((p) => pathname === p || pathname.startsWith(`${p}/`));
    const [open, setOpen] = useState(() => { try { return here || localStorage.getItem('org-campus-open') === '1'; } catch { return here; } });
    useEffect(() => { if (here) setOpen(true); }, [here]);
    const toggle = () => setOpen((o) => { try { localStorage.setItem('org-campus-open', o ? '0' : '1'); } catch { /* storage unavailable */ } return !o; });
    return (
        <div>
            <button type="button" onClick={toggle} aria-expanded={open} aria-controls="org-campus-menu"
                className={`flex w-full items-center justify-between rounded-xl p-3 transition-all duration-200 ${here && !open ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : here ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                <span className="flex items-center space-x-3"><School size={20} /> <span className="font-medium">Campus</span></span>
                <span className="flex items-center gap-2">
                    {waiting > 0 && !open && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${here ? 'bg-white/20 text-white' : 'bg-red-500 text-white'}`} aria-label={`${waiting} waiting`}>{waiting}</span>}
                    <ChevronDown size={16} aria-hidden="true" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                </span>
            </button>
            <div id="org-campus-menu" className={`grid transition-[grid-template-rows] duration-200 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="min-h-0 overflow-hidden">
                    <div className="ml-5 mt-1 space-y-0.5 border-l border-slate-200 pl-3">
                        {CAMPUS_ITEMS.map((item) => {
                            const { to, icon: Icon, exact, soon, badge } = item;
                            const count = countOf(counts || {}, badge);
                            const label = labelOf(item);
                            const active = isActive(to, exact);
                            return (
                                <Link key={to} to={to} tabIndex={open ? undefined : -1} aria-current={active ? 'page' : undefined}
                                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${active ? (soon ? 'bg-slate-200 font-semibold text-slate-600' : 'bg-indigo-600 font-semibold text-white') : soon ? 'text-slate-400 grayscale hover:bg-slate-50' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                                    <span className="flex min-w-0 items-center gap-2.5"><Icon size={16} className="shrink-0" /> <span className="truncate">{label}</span></span>
                                    {soon && <Lock size={12} className="shrink-0 text-slate-400" aria-label="Locked" />}
                                    {!soon && count > 0 && <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold ${active ? 'bg-white/25 text-white' : 'bg-red-500 text-white'}`} aria-label={`${count} new`}>{count}</span>}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

const STAFF_HIDDEN = ['/organization/teachers', '/organization/360-activities', '/organization/users', '/organization/settings', '/organization/parent-announcements'];
const RESEARCH = { to: '/organization/research', label: 'Research', short: 'Research', icon: FlaskConical };
// No requests badge for them either: they have no Requests tab to act on it.
// A Bharat Scouts & Guides office has one user and its own menu: its notices
// (exams, camps, events) first. The national office also runs the Scouts &
// Guides with no institution, who join it as students: Students and Extra-curricular.
const NOTICES = { to: '/organization/bsg-notices', label: 'BSG notices', short: 'Notices', icon: Megaphone };
const OFFICE_NAV = {
    national: ['/organization', '/organization/students', '/organization/ncc-nss', '/organization/settings'],
    state: ['/organization', '/organization/settings']
};
const officeNav = (level) => {
    // An office handles Scouts & Guides only: its Extra-curricular is just that.
    const items = OFFICE_NAV[level].map((to) => NAV.find((n) => n.to === to)).filter(Boolean)
        .map((n) => (n.to === '/organization/ncc-nss' ? { ...n, label: 'Scouts & Guides', short: 'Scouts' } : n));
    return [items[0], NOTICES, ...items.slice(1)];
};
const navFor = (staff) => (staff ? [...NAV.filter((n) => !STAFF_HIDDEN.includes(n.to)).map(({ badge, ...n }) => (badge === 'pendingRequests' ? n : { ...n, badge })), ...(staff.research ? [RESEARCH] : [])] : NAV);

const linkClass = (active) =>
    `flex items-center justify-between p-3 rounded-xl transition-all duration-200 ${active ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`;

const MENU_ITEM = 'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors';

/** The organization's logo — or, until it has one, its initials on a gradient square. */
const OrgBadge = ({ name, logo, small }) => (logo ? (
    <img src={logo} alt="" className={`shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-lg ring-1 ring-slate-200 ${small ? 'h-9 w-9' : 'h-11 w-11'}`} />
) : (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 font-black text-white shadow-lg shadow-indigo-600/30 ${small ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm'}`}>
        {initials(name)}
    </span>
));

/** The ID an organization reads out to its students, one tap to copy. */
const OrgCode = ({ code }) => {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch { /* refused over plain HTTP; the code is on screen anyway */ }
    };
    return (
        <button onClick={copy} aria-label={`Copy Organization ID ${code}`}
            className="group -my-1.5 inline-flex min-h-10 items-center gap-1.5 font-mono text-xs font-bold text-indigo-600 hover:text-indigo-800">
            {code}
            {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={11} className="text-slate-400 group-hover:text-indigo-600" />}
        </button>
    );
};

/* ── What a pending, suspended, rejected or inactive organization sees ─────── */

const STATUS_SCREEN = {
    pending: {
        icon: Clock,
        tone: 'bg-amber-100 text-amber-600',
        title: 'Your registration is being reviewed',
        body: 'Our administrator is looking at your application. You will be emailed as soon as a decision is made, and this page will open onto your dashboard once you are approved.'
    },
    rejected: {
        icon: XCircle,
        tone: 'bg-red-100 text-red-600',
        title: 'Your registration was not approved',
        body: 'Your organization has not been given access to the platform.'
    },
    suspended: {
        icon: Ban,
        tone: 'bg-orange-100 text-orange-600',
        title: 'Your organization is suspended',
        body: 'Access has been withdrawn for now. Your students and everything they have learned are safely kept — nothing has been deleted.'
    },
    inactive: {
        icon: Ban,
        tone: 'bg-slate-100 text-slate-500',
        title: 'Your organization is not active',
        body: 'This organization is no longer active on the platform. Your students and their learning records are kept as they are.'
    }
};

const StatusScreen = ({ organization, onLogout, viewing }) => {
    const screen = STATUS_SCREEN[organization.status] || STATUS_SCREEN.pending;
    const Icon = screen.icon;

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full ${screen.tone}`}>
                    <Icon size={28} />
                </div>
                <h1 className="text-xl font-bold text-slate-900">{screen.title}</h1>
                <p className="mt-3 text-sm text-slate-600">{screen.body}</p>

                {organization.statusReason && (
                    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800">
                        <span className="font-bold">Reason: </span>{organization.statusReason}
                    </div>
                )}

                <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Organization</p>
                    <p className="mt-1 font-semibold text-slate-900">{organization.name}</p>
                    <p className="mt-0.5 font-mono text-sm text-slate-500">{organization.orgCode}</p>
                    <p className="mt-2 text-xs capitalize text-slate-500">Status: {organization.status}</p>
                </div>

                <p className="mt-5 text-xs text-slate-500">
                    If you think this is wrong, reply to the email we sent you or contact the platform administrator.
                </p>

                <button onClick={onLogout}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50">
                    {viewing ? <><ArrowLeft size={16} />Back to Organizations</> : <><LogOut size={16} />Sign out</>}
                </button>
            </div>
        </div>
    );
};

const OrgAdminLayout = () => {
    // Tapping a tab in a sideways-scrolling strip centres it (phones).
    useCenterTabs();
    const { showSessionModal, confirmLogout } = useAutoLogout();
    const { admin, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    // A superadmin working in this organization's panel, with its edits. "Exit"
    // takes them back to Organizations; there is nothing to sign out of here.
    const viewing = admin?.role === 'superadmin' ? getViewedOrganization() : null;
    const exitView = () => { stopViewingOrganization(); navigate('/organizations'); };
    const leave = viewing ? exitView : logout;

    const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
    const [supportOpen, setSupportOpen] = useState(false);   // the Contact support popup
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const profileDropdownRef = useRef(null);

    const [organization, setOrganization] = useState(null);
    const [staff, setStaff] = useState(null);
    // Campus (src/campus): on when the platform switched it on for this organization.
    const [campus, setCampus] = useState(null);
    // X3 Ranking (360) goes by the name the organization gave it.
    const nav = (organization?.bsgOffice ? officeNav(organization.bsgOffice) : navFor(staff))
        .map((n) => (n.to === '/organization/360-activities' && organization?.rankingName ? { ...n, label: organization.rankingName, short: organization.rankingName } : n));
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState('');
    const [counts, setCounts] = useState({ pendingRequests: 0, pendingTeacherRequests: 0 });

    // The profile is complete with every Settings field, the logo, and the courses (utils/orgProfile).
    // Until then every page but the dashboard and Settings is locked (components/OrgProfileLock).
    // Asked again on each page change, so finishing it unlocks the rest at once.
    const profile = useOrgProfile(location.pathname);
    const openPaths = ['/organization', '/organization/settings', '/organization/campus/departments'];
    const profileLocked = profile.missing.length > 0 && !openPaths.includes(location.pathname.replace(/\/$/, ''));

    const isActive = (path, exact) => (exact ? location.pathname === path : location.pathname === path || location.pathname.startsWith(path + '/'));
    // Campus lives in this dashboard (src/campus): on when the platform switched it on, for the organization's own sign-in.
    const showCampus = Boolean(campus) && !staff && !organization?.bsgOffice;
    // While Campus is on, Courses, X3 Ranking and Extra-curricular are in its dropdown instead.
    // …and its Students is the one student list then (2026-11-16): the main menu's Students goes.
    const menuNav = showCampus ? nav.filter((n) => !MOVED_INTO_CAMPUS.includes(n.to) && !REPLACED_BY_CAMPUS.includes(n.to)) : nav;
    const campusCounts = useCampusCounts(showCampus, location.pathname);
    useEffect(() => { try { if (organization?.rankingName) sessionStorage.setItem('org-ranking-name', organization.rankingName); else sessionStorage.removeItem('org-ranking-name'); } catch { /* storage unavailable */ } }, [organization?.rankingName]);
    const linkFor = ({ to, label, Icon, active, badge }) => {
        const count = badge ? counts[badge] : 0;
        return (
            <Link key={to} to={to} className={linkClass(active)} aria-current={active ? 'page' : undefined}>
                <span className="flex items-center space-x-3"><Icon size={20} /> <span className="font-medium">{label}</span></span>
                {count > 0 && <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-red-500 text-white'}`}>{count}</span>}
            </Link>
        );
    };

    // What the header says. Every section page opens with its own title (the
    // Dashboard with "Welcome back"), so repeating it here only said it twice:
    // the header carries whose panel this is instead — on a phone, where there
    // is no sidebar to say so. A single student's page has no section title of
    // its own (its heading is the student's name), so that one is named here.
    const studentPage = location.pathname.startsWith('/organization/students/');

    // Status first. This endpoint is the one organization route that works
    // before approval, which is exactly why it is what the shell asks for.
    useEffect(() => {
        api.get('/organizations/me/status')
            .then((res) => { setOrganization(res.data.organization); setStaff(res.data.staff || null); setCampus(res.data.campus || null); })
            .catch((err) => {
                // In a sign-in's dashboard that can no longer be opened (removed, or this account may not): back to my own.
                if (getViewedStaff() && ['STAFF_VIEW_GONE', 'STAFF_VIEW_REFUSED'].includes(err.response?.data?.code)) return closeStaffDashboard();
                return setFailed(err.response?.data?.message || 'Could not reach your organization.');
            })
            .finally(() => setLoading(false));
    }, []);

    // A department's, the examination board's or the admission office's sign-in works only in
    // Campus: its own shell and menu here (campus/StaffLayout.jsx), not the organization's
    // dashboard. (They were sent to a separate Institution app until 2026-11-19.)
    const campusRole = campusStaffRole(staff);

    // Renamed on its page: the menu follows at once.
    useEffect(() => {
        const onName = (e) => setOrganization((o) => (o ? { ...o, rankingName: e.detail } : o));
        window.addEventListener('organization-ranking-name', onName);
        return () => window.removeEventListener('organization-ranking-name', onName);
    }, []);

    // A logo uploaded from a page (the Courses logo step, Settings) shows here at once.
    useEffect(() => {
        const onLogo = (e) => setOrganization((o) => (o ? { ...o, logo: e.detail } : o));
        window.addEventListener('organization-logo', onLogo);
        return () => window.removeEventListener('organization-logo', onLogo);
    }, []);

    /**
     * The waiting-requests badge, refreshed on navigation like the support
     * badge in the platform panel, and the moment a request is decided (the
     * Requests page says so with an 'organization-requests-changed' event), so
     * the number beside "Student requests" is never one behind.
     *
     * It asks the small count endpoint; a server without it answers with no
     * `pending`, and the badge falls back to the full request list it used to
     * read, without asking the count endpoint again. Silent on failure: a
     * missing number must not put an error in front of someone trying to work.
     */
    const countEndpoint = useRef(true);
    const countSeq = useRef(0);
    const active = organization?.status === 'active';
    useEffect(() => {
        if (!active || campusRole) return undefined;
        const loadCount = async () => {
            const seq = ++countSeq.current;
            let pending;
            if (countEndpoint.current) {
                try {
                    const r = await api.get('/organizations/me/requests/count');
                    if (typeof r.data?.pending === 'number') pending = r.data.pending;
                    else countEndpoint.current = false;
                } catch (err) {
                    if (err.response?.status === 404) countEndpoint.current = false;
                    else return;
                }
            }
            if (pending === undefined) {
                try {
                    const r = await api.get('/organizations/me/requests');
                    pending = r.data.pendingCount || 0;
                } catch { return; }
            }
            // An older answer arriving after a newer one does not win.
            if (seq === countSeq.current) setCounts((c) => ({ ...c, pendingRequests: pending }));
        };
        loadCount();
        window.addEventListener('organization-requests-changed', loadCount);
        return () => window.removeEventListener('organization-requests-changed', loadCount);
    }, [location.pathname, active, campusRole]);

    /**
     * The same badge for teachers asking to join, beside "Teachers": asked on
     * navigation and when the Teachers page decides a request. Silent on
     * failure, and a server without the endpoint simply shows no number.
     */
    const teacherSeq = useRef(0);
    useEffect(() => {
        if (!active || campusRole) return undefined;
        const loadTeacherCount = async () => {
            const seq = ++teacherSeq.current;
            try {
                const r = await api.get('/organizations/me/teachers/requests/count');
                if (seq === teacherSeq.current && typeof r.data?.pending === 'number') setCounts((c) => ({ ...c, pendingTeacherRequests: r.data.pending }));
            } catch { /* no number rather than an error */ }
        };
        loadTeacherCount();
        window.addEventListener('organization-teacher-requests-changed', loadTeacherCount);
        window.addEventListener('organization-requests-changed', loadTeacherCount);
        return () => {
            window.removeEventListener('organization-teacher-requests-changed', loadTeacherCount);
            window.removeEventListener('organization-requests-changed', loadTeacherCount);
        };
    }, [location.pathname, active, campusRole]);

    /**
     * Pulling the page down on a phone loads it afresh, without reloading the
     * app: the page opens again (and asks the server for everything it shows),
     * and so do the organization's details and the requests badge. Anything
     * kept in the address — a search, a filter, a page number — stays.
     */
    const scrollerRef = useRef(null);
    const [pageKey, setPageKey] = useState(0);
    const refreshPage = () => {
        setPageKey((k) => k + 1);
        window.dispatchEvent(new Event('organization-requests-changed'));
        return api.get('/organizations/me/status').then((res) => setOrganization(res.data.organization)).catch(() => {});
    };

    const [lastPath, setLastPath] = useState(location.pathname);
    if (lastPath !== location.pathname) {
        setLastPath(location.pathname);
        setProfileDropdownOpen(false);
    }

    useEffect(() => {
        const handler = (e) => {
            if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
                setProfileDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // The session-expired notice and the log-out confirmation, shared with the Campus-only shell.
    const sessionDialogs = (
        <>
            {showSessionModal && (
                <Dialog onClose={confirmLogout} size="max-w-sm" z="z-[200]">
                    <div className="p-6 text-center">
                        <div className="w-14 h-14 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4"><Hourglass size={26} className="text-indigo-600" /></div>
                        <DialogTitle className="text-lg font-bold text-slate-800 mb-1">Session Expired</DialogTitle>
                        <p className="text-slate-500 text-sm">Your session has expired. Please login again.</p>
                    </div>
                    <div className="px-6 pb-6">
                        <button onClick={confirmLogout} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm">OK</button>
                    </div>
                </Dialog>
            )}

            {showLogoutConfirm && (
                <Dialog onClose={() => setShowLogoutConfirm(false)} size="max-w-sm">
                    <div className="p-6 text-center">
                        <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <LogOut size={26} className="text-red-500" />
                        </div>
                        <DialogTitle className="text-lg font-bold text-slate-800 mb-1">Log out?</DialogTitle>
                        <p className="text-slate-500 text-sm">Are you sure you want to log out?</p>
                    </div>
                    <div className="flex gap-3 px-6 pb-6">
                        <button onClick={() => setShowLogoutConfirm(false)} data-autofocus
                            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition-colors">
                            Cancel
                        </button>
                        <button onClick={() => { setShowLogoutConfirm(false); logout(); }}
                            className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm transition-colors">
                            Yes, Log out
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="text-center">
                    <Loader2 size={32} className="mx-auto animate-spin text-indigo-600" />
                    <p className="mt-3 text-sm font-medium text-slate-500">Opening your organization…</p>
                </div>
            </div>
        );
    }
    if (failed || !organization) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
                <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                        <XCircle size={24} className="text-red-600" />
                    </div>
                    <h1 className="text-lg font-bold text-slate-900">We could not open {viewing ? viewing.name : 'your organization'}</h1>
                    <p className="mt-2 text-sm text-slate-600">{failed || 'Please try signing in again.'}</p>
                    <button onClick={leave} className="mt-5 w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
                        {viewing ? 'Back to Organizations' : 'Sign out'}
                    </button>
                </div>
            </div>
        );
    }

    if (organization.status !== 'active') {
        return <StatusScreen organization={organization} onLogout={leave} viewing={Boolean(viewing)} />;
    }

    if (campusRole) {
        return (
            <>
                {sessionDialogs}
                <CampusStaffLayout role={campusRole} organization={organization} admin={admin} onLogout={() => setShowLogoutConfirm(true)}
                    viewing={getViewedStaff() && staff ? { name: staff.name, onClose: closeStaffDashboard } : null}
                    badge={<OrgBadge name={organization.name} logo={organization.logo} />} badgeSmall={<OrgBadge name={organization.name} logo={organization.logo} small />}>
                    <ErrorBoundary resetKey={location.pathname}><Suspense fallback={<PageLoading />}><Outlet context={{ staff, organization, campusOn: true }} /></Suspense></ErrorBoundary>
                </CampusStaffLayout>
            </>
        );
    }

    return (
        <div className="flex h-dvh bg-slate-50 text-gray-900 font-sans overflow-hidden">
            {sessionDialogs}

            {/* ── Desktop: the sidebar ─────────────────────────────────────
                Phones use the bar along the bottom instead, so there is no
                drawer to open and every section is one tap away. */}
            <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white text-slate-700 lg:flex">
                <div className="border-b border-slate-100 p-5">
                    <div className="flex items-center gap-3">
                        <OrgBadge name={organization.name} logo={organization.logo} />
                        <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900" title={organization.name}>{organization.name}</p>
                            <OrgCode code={organization.orgCode} />
                        </div>
                    </div>
                </div>

                <nav className="flex-1 space-y-1.5 overflow-y-auto p-4 custom-scrollbar" aria-label="Organization">
                    <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Menu</p>
                    {menuNav.map(({ to, label, icon: Icon, exact, badge }, i) => {
                        const active = isActive(to, exact);
                        // Campus, right after the Dashboard, for the organization's own sign-in.
                        if (i === 1 && showCampus) return [<CampusMenu key="campus" isActive={isActive} pathname={location.pathname} counts={campusCounts} />, linkFor({ to, label, Icon, active, badge })];
                        return linkFor({ to, label, Icon, active, badge });
                    })}
                </nav>
                {/* Support, at the foot of the sidebar: a popup over the page, as for students (components/OrgSupportDialog). */}
                <div className="shrink-0 space-y-2 border-t border-slate-100 p-4">
                    <button type="button" onClick={() => setSupportOpen(true)} aria-haspopup="dialog"
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-600 transition-colors hover:border-indigo-200 hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                        <MessageCircleQuestion size={18} aria-hidden="true" /> Contact Support
                    </button>
                </div>

            </aside>
            {supportOpen && <OrgSupportDialog organization={organization} onClose={() => setSupportOpen(false)} />}

            <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
                {/* Opened with a demo (presentation) card: says so, and changes to its student or teacher dashboard. */}
                {!viewing && <DemoSwitchBar admin={admin} organization={organization} />}
                {viewing && (
                    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 lg:px-8">
                        <Eye size={16} className="shrink-0 text-amber-600" />
                        <p className="min-w-0 flex-1">
                            <span className="font-semibold">Managing {organization.name}</span>
                            <span className="hidden sm:inline"> as the platform administrator</span> · changes are saved to this organization
                        </p>
                        <button onClick={exitView} className="-my-1.5 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">
                            <ArrowLeft size={14} /> Exit
                        </button>
                    </div>
                )}
                <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:h-20 lg:px-8">
                    <div className="flex min-w-0 items-center gap-3">
                        {/* On a phone the sidebar is gone, so the header carries
                            whose panel this is. */}
                        <span className="lg:hidden"><OrgBadge name={organization.name} logo={organization.logo} small /></span>
                        {studentPage ? (
                            <div className="min-w-0">
                                <p className="truncate text-base font-bold text-slate-900 lg:text-xl">Student details</p>
                                <p className="truncate text-xs text-slate-500 lg:hidden">{organization.name}</p>
                            </div>
                        ) : (
                            // The sidebar names the organization on a desktop.
                            <p className="min-w-0 truncate text-base font-bold text-slate-900 lg:hidden">{organization.name}</p>
                        )}
                        <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-100 lg:inline-flex">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Active
                        </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <button onClick={() => window.location.reload()} title="Refresh data" aria-label="Refresh data"
                            className="group hidden h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 shadow-sm transition-all hover:bg-indigo-600 hover:text-white sm:flex">
                            <RefreshCw size={18} className="transition-transform duration-700 group-hover:rotate-180" />
                        </button>

                        <div ref={profileDropdownRef} className="relative">
                            <button onClick={() => setProfileDropdownOpen((v) => !v)} aria-label="Account menu" aria-expanded={profileDropdownOpen}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white ring-2 ring-indigo-100 transition-all duration-200 hover:ring-indigo-300">
                                {initials(admin?.name)}
                            </button>

                            {profileDropdownOpen && (
                                <div className="absolute right-0 top-12 z-[60] w-64 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl">
                                    <div className="flex flex-col items-center gap-2 border-b border-slate-100 bg-slate-50 p-4 text-center">
                                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-lg font-bold text-white">
                                            {initials(admin?.name)}
                                        </div>
                                        <div className="min-w-0 max-w-full">
                                            <p className="truncate text-sm font-bold text-slate-800">{admin?.name}</p>
                                            <p className="truncate text-xs text-slate-400">{admin?.email}</p>
                                        </div>
                                        <div className="flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600">
                                            <div className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                                            {viewing ? 'Super Admin · viewing' : 'Organization Admin'}
                                        </div>
                                    </div>
                                    <div className="p-2">
                                        <button type="button" onClick={() => { setProfileDropdownOpen(false); setSupportOpen(true); }} className={`${MENU_ITEM} w-full`}>
                                            <LifeBuoy size={16} /> Contact support
                                        </button>
                                        <Link to="/organization/settings" onClick={() => setProfileDropdownOpen(false)} className={MENU_ITEM}>
                                            <Settings size={16} className="text-slate-400" /> Organization settings
                                        </Link>
                                        {/* No "Refresh data" here: a phone pulls the page down to refresh it. */}
                                        <div className="my-1 h-px bg-slate-100" />
                                        {viewing ? (
                                            <button onClick={() => { setProfileDropdownOpen(false); exitView(); }}
                                                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
                                                <ArrowLeft size={16} className="text-slate-400" /> Back to Organizations
                                            </button>
                                        ) : (
                                            <button onClick={() => { setProfileDropdownOpen(false); setShowLogoutConfirm(true); }}
                                                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-500 transition-colors hover:bg-red-50 hover:text-red-600">
                                                <LogOut size={16} className="text-red-400" /> Log out
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Bottom padding on phones keeps the last card clear of the floating nav bar. */}
                <div ref={scrollerRef} className="flex-1 overflow-y-auto overscroll-y-contain p-4 pb-28 custom-scrollbar lg:p-8">
                    {/* Every organisation page uses the full width (asked 2026-10-28). */}
                    <div className="w-full">
                        <ErrorBoundary resetKey={`${location.pathname}#${pageKey}`}><Suspense fallback={<PageLoading />}>{profileLocked ? <OrgProfileLock missing={profile.missing} /> : <Outlet key={pageKey} context={{ staff, pendingRequests: counts.pendingRequests, organization, campusOn: showCampus }} />}</Suspense></ErrorBoundary>
                    </div>
                </div>
                <PullToRefresh scrollerRef={scrollerRef} onRefresh={refreshPage} className={viewing ? 'top-28 lg:top-32' : 'top-16 lg:top-20'} />
            </main>

            {/* ── Phones and tablets: the floating bar along the bottom ────── */}
            <OrgBottomNav items={showCampus ? [menuNav[0], { to: CAMPUS_HOME, label: 'Campus', short: 'Campus', icon: School, badge: 'campusWaiting' }, ...menuNav.slice(1)] : menuNav} counts={{ ...counts, campusWaiting: campusCounts.requests + campusCounts.applications }} />
        </div>
    );
};

export default OrgAdminLayout;
