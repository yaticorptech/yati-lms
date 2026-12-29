/**
 * @description Main admin panel layout with sidebar navigation and header
 */
import React, { Suspense, useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard, Users, BookOpen, LogOut, BookOpenCheck,
    Network, Shield, MessageCircleQuestion, RefreshCw,
    Menu, X, BarChart2, Megaphone, Settings, User, Compass, Briefcase, Gift, Globe, Building2, Trophy, CreditCard, HandCoins, ChevronDown, ChartNoAxesCombined, ScrollText, Presentation, Lock, BookMarked, ClipboardCheck, Package, FileSignature, Film, Languages, History, GraduationCap, Gamepad2, ArrowLeftRight } from 'lucide-react';
import api from '../utils/api';
import useAutoLogout from "../utils/useAutoLogout";
import useCenterTabs from '../hooks/useCenterTabs';
import ErrorBoundary from '../components/ErrorBoundary';
import PageLoading from '../components/PageLoading';
import PullToRefresh from '../components/PullToRefresh';
import PanelChooser from '../components/PanelChooser';
import { ORDERS_CONSOLE_URL, hasBothPanels } from '../utils/site';

// A heading in the sidebar that opens its pages beneath it (2026-10-28: the
// list had grown too long). It opens by itself while one of its pages is on
// screen; a tap on the heading opens or closes it.
const NavGroup = ({ icon: Icon, label, items, isActive }) => {
    const current = items.some((i) => isActive(i.to));
    const [open, setOpen] = useState(current);
    // Arriving on one of its pages from elsewhere opens it.
    const [wasCurrent, setWasCurrent] = useState(current);
    if (current !== wasCurrent) {
        setWasCurrent(current);
        if (current) setOpen(true);
    }
    if (!items.length) return null;
    return (
        <div>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`flex w-full items-center gap-3 p-3 rounded-xl transition-all duration-200 ${current ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                <Icon size={20} /> <span className="flex-1 text-left font-medium">{label}</span>
                {!open && items.some((i) => i.badge > 0) && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">{items.reduce((n, i) => n + (i.badge || 0), 0)}</span>}
                <ChevronDown size={16} className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="mt-1 ml-5 space-y-1 border-l border-slate-200 pl-3">
                    {items.map((i) => (
                        <Link key={i.to} to={i.to} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 ${isActive(i.to) ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                            <i.icon size={18} /> <span className="flex-1 font-medium">{i.label}</span>
                            {i.badge > 0 && <span title={`${i.badge} waiting`} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isActive(i.to) ? 'bg-white/20 text-white' : 'bg-amber-500 text-white'}`}>{i.badge}</span>}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
};

const AdminLayout = () => {
    // Tapping a tab in a sideways-scrolling strip centres it (phones).
    useCenterTabs();
    const { showSessionModal, confirmLogout } = useAutoLogout(); 
    const { admin, logout } = useAuth();
    const superAdmin = admin?.role === 'superadmin';
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [openTickets, setOpenTickets] = useState(0);
    // Wallet-balance requests waiting (super admins): a badge on AI Passports.
    const [balanceRequests, setBalanceRequests] = useState(0);
    // Influencer applications waiting for a decision: a badge on Influencers → Applications.
    const [influencerRequests, setInfluencerRequests] = useState(0);
    // Quotes, scripts and videos waiting for an admin (src/influencers/adminCampaigns.js).
    const [campaignWaiting, setCampaignWaiting] = useState({ quotes: 0, scripts: 0, videos: 0 });
    const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const profileDropdownRef = useRef(null);

    const handleLogout = () => { setProfileDropdownOpen(false); setShowLogoutConfirm(true); };
    const confirmManualLogout = () => { setShowLogoutConfirm(false); logout(); };

    const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

    // Get initials from name
    const getInitials = (name = '') =>
        name.trim().split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

    // Pulling the page down on a phone opens it again, so it asks the server
    // for everything afresh — without reloading the whole panel.
    const scrollerRef = useRef(null);
    const [pageKey, setPageKey] = useState(0);
    const refreshPage = () => setPageKey((k) => k + 1);

    // The open-ticket badge: on each page change, every 15s while on screen, and when the tickets page sees new ones.
    useEffect(() => {
        const ask = () => api.get('/admin/tickets?status=open').then(r => setOpenTickets(r.data.length)).catch(() => { });
        ask();
        const timer = setInterval(() => { if (!document.hidden) ask(); }, 15000);
        window.addEventListener('admin-tickets-changed', ask);
        return () => { clearInterval(timer); window.removeEventListener('admin-tickets-changed', ask); };
    }, [location.pathname, pageKey]);

    useEffect(() => {
        if (!superAdmin) return undefined;
        const ask = () => api.get('/admin/passport-requests?status=pending').then(r => setBalanceRequests(r.data.pending || 0)).catch(() => { });
        ask();
        const timer = setInterval(() => { if (!document.hidden) ask(); }, 15000);
        window.addEventListener('admin-balance-requests-changed', ask);
        return () => { clearInterval(timer); window.removeEventListener('admin-balance-requests-changed', ask); };
    }, [superAdmin, location.pathname, pageKey]);

    useEffect(() => {
        const ask = () => {
            api.get('/admin/influencers?status=pending').then(r => setInfluencerRequests(r.data.counts?.pending || 0)).catch(() => { });
            api.get('/admin/influencer-campaigns/summary').then(r => setCampaignWaiting(r.data)).catch(() => { });
        };
        ask();
        const timer = setInterval(() => { if (!document.hidden) ask(); }, 30000);
        window.addEventListener('admin-influencers-changed', ask);
        return () => { clearInterval(timer); window.removeEventListener('admin-influencers-changed', ask); };
    }, [location.pathname, pageKey]);

    // Collapse the mobile sidebar on navigation. Adjusting during render (the
    // pattern React documents for "reset state when a value changes") avoids
    // the extra commit an effect would cause.
    const [lastPath, setLastPath] = useState(location.pathname);
    if (lastPath !== location.pathname) {
        setLastPath(location.pathname);
        setIsSidebarOpen(false);
    }

    // Close profile dropdown on outside click
    useEffect(() => {
        const handler = (e) => {
            if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
                setProfileDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    return (
        <div className="flex h-screen bg-gray-50 text-gray-900 font-sans overflow-hidden">
            {/* Order Details or Platform Admin: asked once per tab on the combined website. */}
            <PanelChooser />
      {/* ✅ SESSION TIMEOUT MODAL (ADD THIS FIRST) */}
    {showSessionModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
                
                <div className="p-6 text-center">
                    <div className="w-14 h-14 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        ⏳
                    </div>

                    <h2 className="text-lg font-bold text-slate-800 mb-1">
                        Session Expired
                    </h2>

                    <p className="text-slate-500 text-sm">
                        Your session has expired. Please login again.
                    </p>
                </div>

                <div className="px-6 pb-6">
                    <button
                        onClick={confirmLogout}
                        className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm"
                    >
                        OK
                    </button>
                </div>

            </div>
        </div>
    )}
            {/* Logout Confirmation Modal */}
            {showLogoutConfirm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="p-6 text-center">
                            <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <LogOut size={26} className="text-red-500" />
                            </div>
                            <h2 className="text-lg font-bold text-slate-800 mb-1">Log out?</h2>
                            <p className="text-slate-500 text-sm">Are you sure you want to log out of the admin panel?</p>
                        </div>
                        <div className="flex gap-3 px-6 pb-6">
                            <button
                                onClick={() => setShowLogoutConfirm(false)}
                                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                              onClick={confirmManualLogout}
                                className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm transition-colors"
                            >
                                Yes, Log out
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Sidebar Overlay (Mobile only) */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300"
                    onClick={() => setIsSidebarOpen(false)}
                ></div>
            )}

            {/* Sidebar */}
            <aside className={`
                fixed inset-y-0 left-0 w-64 bg-white text-slate-700 border-r border-slate-200 flex flex-col shadow-2xl lg:shadow-none z-50 
                transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0
                ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                    {/* The dark-lettered logo: the original is white artwork for a dark ground. */}
                    {/* The X3 wordmark (2026-11-20) is a much wider image than the old one. One size on every sidebar and
                        header of the whole site (asked 2026-12-01): h-8 w-auto max-w-[160px] object-contain. */}
                    <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-8 w-auto max-w-[160px] object-contain" />
                    <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-slate-700 p-1" aria-label="Close menu">
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto custom-scrollbar">
                    <Link to="/" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <LayoutDashboard size={20} /> <span className="font-medium">Dashboard</span>
                    </Link>
                    <Link to="/overall-analytics" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/overall-analytics') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <ChartNoAxesCombined size={20} /> <span className="font-medium">Overall analytics</span>
                    </Link>
                    {/* Verify cards and Wallet recharge are a super admin's alone, so
                        the whole heading is left out for anyone else. */}
                    <NavGroup icon={CreditCard} label="Manage cards" isActive={isActive} items={superAdmin ? [
                        { to: '/verify-cards', label: 'Verify cards', icon: CreditCard },
                        // AI Passport QR IDs: a scan links the book to a card, verifies it and pays the reward.
                        { to: '/ai-passports', label: 'AI Passports', icon: BookMarked, badge: balanceRequests },
                        // Presentation cards: scan to open with no password, reset to a fresh card.
                        { to: '/demo-cards', label: 'Demo cards', icon: Presentation },
                        { to: '/wallet-recharge', label: 'Wallet points', icon: HandCoins }
                    ] : []} />
                    {/* Organizations is a super admin's alone: the server refuses
                        anyone else, so it is not offered (see SuperAdminRoute in App.jsx). */}
                    <NavGroup icon={Users} label="Users" isActive={isActive} items={[
                        { to: '/users', label: 'Users', icon: Users },
                        { to: '/teachers', label: 'Teachers', icon: BookOpenCheck },
                        ...(superAdmin ? [{ to: '/organizations', label: 'Organizations', icon: Building2 }] : [])
                    ]} />
                    {/* Influencers (2026-11-24): Google sign-ups sent for approval. */}
                    {/* Dashboard, Creators and Activity log (2026-12-16): the numbers, everyone enrolled, and who used the portal. */}
                    <NavGroup icon={Megaphone} label="Influencers" isActive={isActive} items={[
                        { to: '/influencers/dashboard', label: 'Dashboard', icon: LayoutDashboard },
                        { to: '/influencers/applications', label: 'Applications', icon: ClipboardCheck, badge: influencerRequests },
                        { to: '/influencers/creators', label: 'Creators', icon: Users },
                        { to: '/influencers/products', label: 'Products & resources', icon: Package },
                        { to: '/influencers/quotes', label: 'Quotes', icon: FileSignature, badge: campaignWaiting.quotes },
                        { to: '/influencers/scripts', label: 'Script approval', icon: ScrollText, badge: campaignWaiting.scripts },
                        { to: '/influencers/videos', label: 'Video verify', icon: Film, badge: campaignWaiting.videos },
                        { to: '/influencers/activity', label: 'Activity log', icon: History }
                    ]} />
                    <NavGroup icon={BookOpen} label="Courses" isActive={isActive} items={[
                        { to: '/courses', label: 'Courses', icon: BookOpen },
                        { to: '/enrollments', label: 'Enrollments', icon: Network },
                        // Private courses (2026-11-12): a course only the students chosen can see.
                        { to: '/private-courses', label: 'Private courses', icon: Lock },
                        { to: '/analytics', label: 'Course analytics', icon: BarChart2 }
                    ]} />
                    {/* Global Quiz and the inter-college competitions (Chess, the brain
                        games, Quiz and Hackathon) under one heading. Competitions
                        are run by the super admin, so only they see that page. */}
                    <NavGroup icon={Trophy} label="Competition" isActive={isActive} items={[
                        { to: '/global-quiz', label: 'Global Quiz', icon: Globe },
                        ...(superAdmin ? [{ to: '/competitions', label: 'Competitions', icon: Trophy }] : [])
                    ]} />
                    <Link to="/career-path" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/career-path') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <Compass size={20} /> <span className="font-medium">Career Path</span>
                    </Link>
                    {/* Multilingo reporting (2026-11-28): the super admin's only. */}
                    {superAdmin && (
                        <Link to="/multilingo" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/multilingo') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                            <Languages size={20} /> <span className="font-medium">Multilingo</span>
                        </Link>
                    )}
                    {/* IELTS mock-test reporting (2026-12-22): the super admin's only, right after Multilingo. */}
                    {superAdmin && (
                        <Link to="/ielts" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/ielts') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                            <GraduationCap size={20} /> <span className="font-medium">IELTS</span>
                        </Link>
                    )}
                    <Link to="/jobs" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/jobs') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <Briefcase size={20} /> <span className="font-medium">Jobs</span>
                    </Link>
                    {/* Brain-games reporting (2026-12-22): the super admin's only, right after Jobs. */}
                    {superAdmin && (
                        <Link to="/games" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/games') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                            <Gamepad2 size={20} /> <span className="font-medium">Games</span>
                        </Link>
                    )}
                    <Link to="/rewards" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/rewards') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        {/* "Reward rules" for the super admin only (asked 2026-11-28); other admins keep "Rewards". */}
                        <Gift size={20} /> <span className="font-medium">{superAdmin ? 'Reward rules' : 'Rewards'}</span>
                    </Link>
                    <Link to="/announcements" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/announcements') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <Megaphone size={20} /> <span className="font-medium">Announcements</span>
                    </Link>
                    <Link to="/tickets" className={`flex items-center justify-between p-3 rounded-xl transition-all duration-200 ${isActive('/tickets') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <div className="flex items-center space-x-3">
                            <MessageCircleQuestion size={20} /> <span className="font-medium">Support</span>
                        </div>
                        {openTickets > 0 && <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isActive('/tickets') ? 'bg-white/20 text-white' : 'bg-red-500 text-white animate-pulse'}`}>{openTickets}</span>}
                    </Link>
                    {/* Who did what in this panel: a super admin's alone. */}
                    {superAdmin && (
                    <Link to="/audit-log" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/audit-log') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <ScrollText size={20} /> <span className="font-medium">Admin audit log</span>
                    </Link>
                    )}
                    {/* Platform Settings, last in the sidebar too (2026-11-18), as well as in the profile menu. */}
                    <Link to="/settings" className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 ${isActive('/settings') ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                        <Settings size={20} /> <span className="font-medium">Platform Settings</span>
                    </Link>
                </nav>

                {/* No "Student Portal" link: a super admin is not signed in on the student
                    site, and seeing a student's side is "Open dashboard" on Users. */}
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-w-0 bg-slate-50 overflow-hidden">
                {/* Top Bar */}
                <header className="h-16 lg:h-20 bg-white border-b border-slate-200 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 shrink-0 relative z-30">
                    {/* Mobile hamburger, with the logo the hidden sidebar would otherwise show */}
                    <div className="flex items-center gap-2 min-w-0 lg:hidden">
                        <button onClick={() => setIsSidebarOpen(true)} className="p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg" aria-label="Open menu">
                            <Menu size={24} />
                        </button>
                        <Link to="/" className="flex items-center min-w-0 py-1.5">
                            <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-8 w-auto max-w-[160px] object-contain" />
                        </Link>
                    </div>

                    <div className="hidden lg:block flex-1" />

                    <div className="flex items-center gap-3 shrink-0">
                        {/* The combined website's other panel, Order Details (utils/site.js): a super admin only.
                            Straight there: the two cards are for when the admin opens, not for switching. */}
                        {hasBothPanels(admin) && (
                            <a
                                href={ORDERS_CONSOLE_URL}
                                className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                title="Open Order Details" aria-label="Switch to Orders"
                            >
                                <ArrowLeftRight size={16} />
                                <span className="hidden sm:inline">Switch to Orders</span>
                            </a>
                        )}
                        {/* Refresh button — not on a phone, where pulling the page down refreshes it. */}
                        <button
                            onClick={() => window.location.reload()}
                            className="hidden sm:flex items-center justify-center bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white w-10 h-10 rounded-xl shadow-sm transition-all group"
                            title="Refresh Data" aria-label="Refresh data"
                        >
                            <RefreshCw size={18} className="group-hover:rotate-180 transition-transform duration-700" />
                        </button>

                        {/* Profile avatar + dropdown */}
                        <div ref={profileDropdownRef} className="relative">
                            <button
                                onClick={() => setProfileDropdownOpen(v => !v)}
                                className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm ring-2 ring-indigo-100 hover:ring-indigo-300 transition-all duration-200 overflow-hidden"
                            >
                                {admin?.profilePicture ? (
                                    <img src={admin.profilePicture} alt={admin.name} className="w-full h-full object-cover" />
                                ) : (
                                    getInitials(admin?.name)
                                )}
                            </button>

                            {/* Dropdown panel */}
                            {profileDropdownOpen && (
                                // Capped to the screen so a long name or email cannot push it off a phone
                                <div className="absolute right-0 top-13 mt-1 w-60 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-slate-100 z-[60] overflow-hidden">
                                    {/* Admin info header */}
                                    <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col items-center gap-2 text-center">
                                        <div className="w-14 h-14 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-lg overflow-hidden">
                                            {admin?.profilePicture ? (
                                                <img src={admin.profilePicture} alt={admin.name} className="w-full h-full object-cover" />
                                            ) : (
                                                getInitials(admin?.name)
                                            )}
                                        </div>
                                        <div className="w-full min-w-0">
                                            <p className="font-bold text-slate-800 text-sm break-words">{admin?.name}</p>
                                            <p className="text-xs text-slate-400 truncate" title={admin?.email}>{admin?.email}</p>
                                        </div>
                                        <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold">
                                            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
                                            Administrator
                                        </div>
                                    </div>

                                    {/* Menu items */}
                                    <div className="p-2">
                                        <Link
                                            to="/settings"
                                            onClick={() => setProfileDropdownOpen(false)}
                                            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                                        >
                                            <Settings size={16} className="text-slate-400" /> Settings
                                        </Link>
                                        <div className="my-1 h-px bg-slate-100" />
                                        <button
                                            onClick={handleLogout}
                                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                                        >
                                            <LogOut size={16} className="text-red-400" /> Log out
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Page Content Area */}
                <div ref={scrollerRef} className="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6 lg:p-8 custom-scrollbar">
                    {/* The question bank uses the full width. */}
                    <div className={`mx-auto w-full ${location.pathname.includes('/competitions') || location.pathname === '/users' ? 'max-w-none' : 'max-w-7xl'}`}>
                        <ErrorBoundary resetKey={`${location.pathname}#${pageKey}`}><Suspense fallback={<PageLoading />}><Outlet key={pageKey} /></Suspense></ErrorBoundary>
                    </div>
                </div>
                <PullToRefresh scrollerRef={scrollerRef} onRefresh={refreshPage} />
            </main>
        </div>
    );
};

export default AdminLayout;