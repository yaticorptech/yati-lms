/**
 * @description Order Management: the second page of the one admin on the combined website (utils/site.js).
 *
 * The orders themselves are the Yaticorp X3 website's console (ai-passport/frontend, /yatiadmin), shown here inside
 * the admin: same address, same sign-in, same top bar. It signs itself in with this admin's sign-in and shows its own
 * state while it does, so no email or password is asked for here.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PanelTabs from '../components/PanelTabs';
import { ORDERS_CONSOLE_URL, rememberPanel } from '../utils/site';

const Orders = () => {
    const { admin, logout } = useAuth();
    // The section open when the page loads (/admin/orders#payments); after that the console says where it is.
    const [src] = useState(() => `${ORDERS_CONSOLE_URL}${window.location.hash}`);
    const frameRef = useRef(null);

    // Reached by its own address, the question "which page?" is answered: Platform Admin will not ask it again.
    useEffect(() => { rememberPanel(); }, []);

    const [menuOpen, setMenuOpen] = useState(false);

    // The console tells this page which of its sections is open, so a reload comes back to the same one, and
    // whether its phone menu is open (the button for it is in the bar here).
    useEffect(() => {
        const onMessage = (e) => {
            if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
            if (e.data?.type === 'x3-orders-menu') { setMenuOpen(Boolean(e.data.open)); return; }
            if (e.data?.type !== 'x3-orders-view' || !/^(#[\w-]*)?$/.test(e.data.hash || '')) return;
            window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${e.data.hash || ''}`);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    const toggleMenu = () => frameRef.current?.contentWindow?.postMessage({ type: 'x3-orders-menu-toggle' }, window.location.origin);

    // The bar is the platform's own (layouts/AdminLayout.jsx): the same height, the logo over the sidebar's width,
    // and the two tabs in the same place, so moving between the two pages moves nothing but the page.
    return (
        <div className="flex h-screen flex-col bg-slate-50">
            <header className="relative z-10 flex h-16 shrink-0 border-b border-slate-200 bg-white lg:h-20">
                <div className="flex min-w-0 items-center gap-2 pl-4 sm:pl-6 min-[821px]:w-64 min-[821px]:shrink-0 min-[821px]:border-r min-[821px]:border-slate-200 min-[821px]:px-6">
                    {/* Phones: the console's sections are a drawer, opened from here (it has no bar of its own). */}
                    <button
                        type="button" onClick={toggleMenu} aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                        className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-petrol-500 min-[821px]:hidden"
                    >
                        {menuOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                    <Link to="/" className="flex min-w-0 items-center py-1.5" aria-label="Platform Admin">
                        <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-8 w-auto max-w-[160px] object-contain" />
                    </Link>
                </div>
                <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                    <div className="hidden min-w-0 flex-1 items-center lg:flex"><PanelTabs current="orders" /></div>
                    <div className="ml-auto flex shrink-0 items-center gap-3">
                        <div className="contents lg:hidden"><PanelTabs current="orders" /></div>
                        <button
                            type="button" onClick={logout} title={admin?.email} aria-label="Log out"
                            className="flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                        >
                            <LogOut size={16} />
                            <span className="hidden sm:inline">Log out</span>
                        </button>
                    </div>
                </div>
            </header>
            <iframe ref={frameRef} title="Order Management" src={src} className="min-h-0 w-full flex-1 border-0 bg-slate-50" />
        </div>
    );
};

export default Orders;
