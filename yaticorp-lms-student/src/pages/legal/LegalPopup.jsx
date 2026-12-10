/**
 * Privacy Policy / Terms of Service in a popup (2026-12-09). Opened from Signup and the
 * Google connection card instead of a new tab: in the mobile app a new tab leaves the app,
 * and on Signup it would lose what was typed. /privacy and /terms stay as pages for the web
 * and Google's reviewer.
 */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LegalInPopup } from './legalShell';

const Privacy = React.lazy(() => import('./Privacy'));
const Terms = React.lazy(() => import('./Terms'));

export function LegalPopup({ doc, onClose }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    const Page = doc === 'terms' ? Terms : Privacy;
    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-label={doc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
                className="relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
                <button type="button" onClick={onClose} aria-label="Close"
                    className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
                    <X size={18} />
                </button>
                <div className="overflow-y-auto text-left">
                    <LegalInPopup.Provider value>
                        <React.Suspense fallback={<p className="p-8 text-center text-sm text-slate-500">Loading…</p>}>
                            <Page />
                        </React.Suspense>
                    </LegalInPopup.Provider>
                </div>
            </div>
        </div>
    );
}

/** A Privacy / Terms link that opens the popup. */
export function LegalLink({ doc, className, children }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" className={className} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}>{children}</button>
            {open && <LegalPopup doc={doc} onClose={() => setOpen(false)} />}
        </>
    );
}
