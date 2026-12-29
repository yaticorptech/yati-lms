/**
 * @description Order Details: the second page of the one admin on the combined website (utils/site.js).
 *
 * The orders themselves are the Yaticorp X3 website's console (ai-passport/frontend, /yatiadmin), shown here inside
 * the admin: same address, same sign-in, same top bar. It signs itself in with this admin's sign-in and shows its own
 * state while it does, so no email or password is asked for here.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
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

    // The console tells this page which of its sections is open, so a reload comes back to the same one.
    useEffect(() => {
        const onMessage = (e) => {
            if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
            if (e.data?.type !== 'x3-orders-view' || !/^(#[\w-]*)?$/.test(e.data.hash || '')) return;
            window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${e.data.hash || ''}`);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    return (
        <div className="flex h-screen flex-col bg-slate-50">
            <header className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
                <Link to="/" className="flex min-w-0 items-center py-1.5" aria-label="Platform Admin">
                    <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-7 w-auto max-w-[140px] object-contain sm:h-8 sm:max-w-[160px]" />
                </Link>
                <PanelTabs current="orders" />
                <button
                    type="button" onClick={logout} title={admin?.email} aria-label="Log out"
                    className="flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                    <LogOut size={16} />
                    <span className="hidden sm:inline">Log out</span>
                </button>
            </header>
            <iframe ref={frameRef} title="Order Details" src={src} className="min-h-0 w-full flex-1 border-0 bg-slate-50" />
        </div>
    );
};

export default Orders;
