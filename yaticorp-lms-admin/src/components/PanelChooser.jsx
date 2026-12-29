/**
 * @description The two-card choice a super admin gets when the admin opens on the combined website
 *              (utils/site.js): Order Details — the Yaticorp X3 orders console — or Platform Admin, this panel.
 *              Shown once per tab and after each sign-in. Switching afterwards is the top bar's link, with no popup.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, LayoutDashboard, Loader2, PackageSearch, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ORDERS_CONSOLE_URL, hasBothPanels, panelChosen, rememberPanel } from '../utils/site';

const ORDERS = ['Orders', 'Payments', 'Coupons', 'Nepal office', 'Club cards'];
const PLATFORM = ['Students', 'Courses', 'Organizations', 'Competitions', 'Tickets'];

/** `?panel=platform` (the orders console's "Platform admin" link) is the answer already: taken, then removed. */
const answeredInAddress = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('panel') !== 'platform') return false;
    url.searchParams.delete('panel');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    rememberPanel();
    return true;
};

const PanelChooser = () => {
    const { admin } = useAuth();
    const both = hasBothPanels(admin);
    const [open, setOpen] = useState(() => both && !answeredInAddress() && !panelChosen());
    const [leaving, setLeaving] = useState(false);
    const dialogRef = useRef(null);
    const firstRef = useRef(null);

    const stay = () => { rememberPanel(); setOpen(false); };

    useEffect(() => {
        if (!open) return undefined;
        const before = document.activeElement;
        firstRef.current?.focus();
        const onKey = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); stay(); return; }
            if (e.key !== 'Tab') return;
            // Tab stays inside the dialog: the page behind it cannot be used until one panel is chosen.
            const stops = dialogRef.current?.querySelectorAll('a[href], button:not([disabled])');
            if (!stops?.length) return;
            const first = stops[0];
            const last = stops[stops.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        };
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
    }, [open]);

    if (!both || !open) return null;

    const firstName = String(admin?.name || '').trim().split(/\s+/)[0];

    return (
        <div className="fixed inset-0 z-[200] flex items-end justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-md sm:items-center sm:p-6">
            <div
                ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="panel-chooser-title" aria-describedby="panel-chooser-text"
                className="panel-chooser relative w-full max-w-3xl overflow-hidden rounded-[28px] bg-white shadow-[0_40px_120px_-20px_rgba(15,23,42,0.55)] ring-1 ring-slate-900/5"
            >
                <style>{`
                    @keyframes panelChooserIn { from { opacity: 0; transform: translateY(14px) scale(0.985); } to { opacity: 1; transform: none; } }
                    .panel-chooser { animation: panelChooserIn 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
                    @media (prefers-reduced-motion: reduce) { .panel-chooser { animation: none; } }
                `}</style>

                <div className="flex items-start justify-between gap-4 px-6 pt-6 sm:px-9 sm:pt-8">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass-700">Yaticorp X3 · One admin</p>
                        <h2 id="panel-chooser-title" className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
                            {firstName ? `Where to, ${firstName}?` : 'Where to?'}
                        </h2>
                        <p id="panel-chooser-text" className="mt-1.5 text-sm text-ink-3">
                            One sign-in opens both. Switch any time from the top bar.
                        </p>
                    </div>
                    <button type="button" onClick={stay} aria-label="Close and stay in Platform Admin"
                        className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-petrol-500">
                        <X size={20} />
                    </button>
                </div>

                <div className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 sm:pt-7">
                    {/* Order Details: the store side, in the ink and brass of a ledger. */}
                    <a
                        ref={firstRef} href={ORDERS_CONSOLE_URL} onClick={() => setLeaving(true)} aria-busy={leaving}
                        className="group relative flex min-h-[248px] flex-col overflow-hidden rounded-3xl bg-slate-900 p-6 text-left text-white transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_60px_-18px_rgba(180,83,9,0.55)] focus:outline-none focus-visible:ring-4 focus-visible:ring-brass-500/60 motion-reduce:transform-none"
                    >
                        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brass-500/20 blur-3xl transition-opacity duration-300 group-hover:opacity-90" />
                        <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-brass-500 text-slate-950 shadow-lg shadow-brass-500/30">
                            <PackageSearch size={24} />
                        </span>
                        <span className="relative mt-5 block text-[11px] font-bold uppercase tracking-[0.18em] text-brass-500">X3 store</span>
                        <span className="relative mt-1 block text-xl font-extrabold tracking-tight">Order Details</span>
                        <span className="relative mt-2 block text-sm leading-relaxed text-slate-300">Every kit order, from payment to doorstep.</span>
                        <span className="relative mt-4 flex flex-wrap gap-1.5">
                            {ORDERS.map((t) => <span key={t} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 ring-1 ring-white/10">{t}</span>)}
                        </span>
                        <span className="relative mt-auto flex items-center gap-2 pt-6 text-sm font-bold text-brass-500">
                            {leaving ? <><Loader2 size={16} className="animate-spin" /> Opening orders…</> : <>Open orders <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" /></>}
                        </span>
                    </a>

                    {/* Platform Admin: this panel. */}
                    <button
                        type="button" onClick={stay}
                        className="group relative flex min-h-[248px] flex-col overflow-hidden rounded-3xl border border-line bg-petrol-50/60 p-6 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-petrol-200 hover:bg-petrol-50 hover:shadow-[0_24px_60px_-22px_rgba(79,70,229,0.5)] focus:outline-none focus-visible:ring-4 focus-visible:ring-petrol-500/50 motion-reduce:transform-none"
                    >
                        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-petrol-500/15 blur-3xl" />
                        <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-petrol-600 text-white shadow-lg shadow-petrol-600/30">
                            <LayoutDashboard size={24} />
                        </span>
                        <span className="relative mt-5 block text-[11px] font-bold uppercase tracking-[0.18em] text-petrol-600">Learning platform</span>
                        <span className="relative mt-1 block text-xl font-extrabold tracking-tight text-ink">Platform Admin</span>
                        <span className="relative mt-2 block text-sm leading-relaxed text-ink-2">Students, courses and everything they learn with.</span>
                        <span className="relative mt-4 flex flex-wrap gap-1.5">
                            {PLATFORM.map((t) => <span key={t} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-2 ring-1 ring-line">{t}</span>)}
                        </span>
                        <span className="relative mt-auto flex items-center gap-2 pt-6 text-sm font-bold text-petrol-700">
                            Open platform admin <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PanelChooser;
