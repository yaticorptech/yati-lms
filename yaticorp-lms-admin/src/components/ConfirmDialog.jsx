/**
 * A yes/no question in a popup (2026-11-28, first for "Lock for students" on Rewards): its own icon, title,
 * message and button labels; Escape, the ✕ and the backdrop cancel. DeleteConfirmModal is the red one for deleting.
 */
import { useEffect } from 'react';
import { X } from 'lucide-react';

const TONES = {
    indigo: ['bg-indigo-100 text-indigo-600', 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'],
    amber: ['bg-amber-100 text-amber-700', 'bg-amber-600 hover:bg-amber-700 focus:ring-amber-500']
};

export default function ConfirmDialog({ open, icon: Icon, tone = 'indigo', title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', busy = false, onConfirm, onClose }) {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, busy, onClose]);
    if (!open) return null;
    const [iconTone, buttonTone] = TONES[tone] || TONES.indigo;
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 text-left backdrop-blur-sm animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title"
            onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"><X size={16} /></button>
                <div className="flex flex-col items-center border-b border-slate-100 p-6 text-center">
                    {Icon && <div className={`mb-4 flex h-16 w-16 items-center justify-center rounded-full ${iconTone}`}><Icon size={30} /></div>}
                    <h2 id="confirm-dialog-title" className="text-xl font-bold text-slate-800">{title}</h2>
                    {message && <p className="mt-2 max-w-sm text-sm text-slate-500">{message}</p>}
                </div>
                <div className="flex flex-col gap-3 p-6 sm:flex-row">
                    <button type="button" onClick={onClose} disabled={busy} className="flex-1 rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:ring-2 focus:ring-slate-200 focus:ring-offset-2 disabled:opacity-50">{cancelLabel}</button>
                    <button type="button" onClick={onConfirm} disabled={busy} className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-medium text-white shadow-sm transition-colors focus:ring-2 focus:ring-offset-2 disabled:opacity-50 ${buttonTone}`}>{busy ? 'Saving…' : confirmLabel}</button>
                </div>
            </div>
        </div>
    );
}
