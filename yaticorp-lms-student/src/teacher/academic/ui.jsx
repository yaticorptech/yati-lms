/**
 * Academic management — small pieces beside Exam management's (../exams/shared): a sortable column heading,
 * a person's photo, a labelled facts grid, a section card, a file picker that uploads, and an error line.
 */
import { useRef, useState } from 'react';
import { Paperclip, Loader2, X } from 'lucide-react';
import { Table as BaseTable } from '../exams/shared';
import { upload } from './kit';
import { initialsOf } from '../kit';

// Column heading; sorting arrows were removed on request, so it is plain text.
export const SortHead = ({ label }) => <span className="uppercase tracking-wider">{label}</span>;

export const Avatar = ({ src, name, size = 'h-9 w-9 text-xs' }) => (src
    ? <img src={src} alt="" className={`${size} shrink-0 rounded-full bg-slate-100 object-cover ring-1 ring-slate-200`} loading="lazy" />
    : <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-emerald-50 font-semibold text-emerald-700 ring-1 ring-emerald-100`}>{initialsOf(name)}</span>);

/** Label / value pairs in two columns. `rows`: [[label, value], …]; empty values show '—'. */
export const Facts = ({ rows }) => (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map(([l, v]) => (
            <div key={l} className="min-w-0">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{l}</dt>
                <dd className="mt-0.5 break-words text-sm text-slate-800">{v === '' || v === null || v === undefined ? '—' : v}</dd>
            </div>
        ))}
    </dl>
);

export const Section = ({ title, action, children }) => (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
        {(title || action) && <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">{title}</h3>{action}</div>}
        {children}
    </section>
);

/** A file picker that uploads at once and gives back { url, name, size }. */
export const FilePick = ({ dept, kind = 'document', value, onChange, accept, label = 'Attach a file' }) => {
    const ref = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pick = async (f) => {
        if (!f) return;
        setBusy(true); setError('');
        try { onChange(await upload(dept, f, kind)); } catch (e) { setError(e.message); }
        setBusy(false);
        if (ref.current) ref.current.value = '';
    };
    return (
        <div>
            <input ref={ref} type="file" className="hidden" accept={accept} onChange={(e) => pick(e.target.files?.[0])} />
            {value?.url ? (
                <span className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    <Paperclip size={13} aria-hidden="true" /><a href={value.url} target="_blank" rel="noreferrer" className="truncate hover:underline">{value.name || 'File'}</a>
                    <button type="button" onClick={() => onChange(null)} aria-label="Remove the file" className="text-slate-400 hover:text-rose-600"><X size={13} /></button>
                </span>
            ) : (
                <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-60">
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}{busy ? 'Uploading…' : label}
                </button>
            )}
            {error && <p className="mt-1 text-xs font-semibold text-rose-600">{error}</p>}
        </div>
    );
};

export const Err = ({ children }) => (children ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{children}</p> : null);
export const Muted = ({ children }) => <p className="text-sm text-slate-500">{children}</p>;

export { BaseTable as Table };
