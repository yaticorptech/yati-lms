/**
 * "Report this answer" under anything the AI wrote for a student (2026-12-23, store review item 9: Apple and Google
 * want a way to report a bad AI answer). A small link opens a popup: what is wrong, an optional note, Send. The
 * report goes in as a support ticket (POST /tickets, no new collection), with the AI's words and the page it was
 * on, so support can read exactly what was said. The student's email comes from their card on the server.
 */
import { useEffect, useRef, useState } from 'react';
import { Flag, X, Loader2, CheckCircle2 } from 'lucide-react';
import api from '../utils/api';
import useBackClose from '../native/useBackClose';

const REASONS = ['Wrong or misleading', 'Harmful or offensive', 'Not about my answer', 'Something else'];

const me = () => { try { return JSON.parse(localStorage.getItem('studentData') || 'null') || {}; } catch { return {}; } };

/**
 * @param {string} where  what the AI was marking, e.g. "Mock interview feedback"
 * @param {string} text   the AI's words being reported (cut to 1,500 characters)
 * @param {'light'|'dark'} [tone]
 */
export default function ReportAiAnswer({ where, text = '', tone = 'light', className = '' }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} data-report-ai
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${tone === 'dark' ? 'text-white/70 hover:text-white' : 'text-slate-400 hover:text-slate-600'} ${className}`}>
                <Flag size={12} aria-hidden="true" /> Report this AI answer
            </button>
            {open && <ReportDialog where={where} text={text} onClose={() => setOpen(false)} />}
        </>
    );
}

function ReportDialog({ where, text, onClose }) {
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    const [state, setState] = useState('form'); // form | sending | done
    const [error, setError] = useState('');
    const first = useRef(null);
    useBackClose(onClose);
    useEffect(() => {
        first.current?.focus();
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const send = async () => {
        if (!reason) { setError('Choose what is wrong with it.'); return; }
        const u = me();
        setState('sending'); setError('');
        try {
            await api.post('/tickets', {
                name: u.name || 'Student',
                email: u.email || '',
                cardNumber: u.cardNumber || '',
                subject: `AI answer reported: ${where}`.slice(0, 150),
                message: [
                    `Reason: ${reason}`,
                    note.trim() && `Student's note: ${note.trim()}`,
                    `Where: ${where} (${window.location.pathname})`,
                    '',
                    'What the AI wrote:',
                    String(text || '').slice(0, 1500) || '(not captured)'
                ].filter((l) => typeof l === 'string').join('\n'),
                page: 'dashboard',
                path: window.location.pathname.slice(0, 300)
            });
            setState('done');
        } catch (e) {
            setState('form');
            setError(e?.response?.data?.message || 'Could not send the report. Check your connection and try again.');
        }
    };

    return (
        <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" data-loop-avoid onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-labelledby="report-ai-title" className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
                <div className="flex items-start justify-between gap-3 bg-gradient-to-br from-indigo-600 to-violet-600 px-5 py-4 text-white">
                    <div>
                        <h2 id="report-ai-title" className="flex items-center gap-2 text-lg font-black"><Flag size={18} aria-hidden="true" /> Report this AI answer</h2>
                        <p className="mt-0.5 text-sm text-white/80">{where}. Our team reads every report.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"><X size={18} /></button>
                </div>
                {state === 'done' ? (
                    <div className="p-6 text-center">
                        <CheckCircle2 size={40} className="mx-auto text-emerald-500" aria-hidden="true" />
                        <p className="mt-3 text-lg font-black text-slate-900">Thanks, report sent</p>
                        <p className="mt-1 text-sm text-slate-600">We will check what the AI said and fix it if it was wrong. You can follow it under Contact Support.</p>
                        <button type="button" onClick={onClose} className="mt-5 w-full rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-black text-white hover:bg-indigo-700">Done</button>
                    </div>
                ) : (
                    <div className="space-y-4 p-5">
                        <fieldset>
                            <legend className="text-sm font-bold text-slate-800">What is wrong with it?</legend>
                            <div className="mt-2 grid gap-2">
                                {REASONS.map((r, i) => (
                                    <label key={r} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm ring-1 transition ${reason === r ? 'bg-indigo-50 font-bold text-indigo-900 ring-indigo-300' : 'text-slate-700 ring-slate-200 hover:bg-slate-50'}`}>
                                        <input ref={i === 0 ? first : undefined} type="radio" name="report-ai-reason" value={r} checked={reason === r} onChange={() => { setReason(r); setError(''); }} className="h-4 w-4 accent-indigo-600" />
                                        {r}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <label className="block">
                            <span className="text-sm font-bold text-slate-800">Tell us more <span className="font-normal text-slate-400">(optional)</span></span>
                            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} placeholder="What should it have said?"
                                className="mt-1.5 w-full resize-none rounded-2xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                        </label>
                        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">{error}</p>}
                        <button type="button" onClick={send} disabled={state === 'sending'} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-black text-white hover:bg-indigo-700 disabled:opacity-60">
                            {state === 'sending' && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} Send report
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
