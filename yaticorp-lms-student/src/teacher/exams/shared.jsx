/**
 * Exam management (HOD dashboard, 2026-12-23) — the pieces every section shares: the department the head works
 * in, data from /campus/hod/exam-mgmt, the page frame (breadcrumb, description, action), summary cards, a filter
 * bar, a paged table, a side drawer, tabs and status pills. The teacher side's look (../ui, ../kit): white cards,
 * slate text, emerald for what is active.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, X, ChevronLeft, Lock } from 'lucide-react';
import Portal from '../../components/Portal';
import Select from '../../components/Select';
import useBackClose from '../../native/useBackClose';
import { TONES } from './examKit';
import { Card, EmptyState, Loading, ErrorNote, Modal } from '../ui';
import { selectClass, inputClass, btn } from '../kit';

// ── Status pills ────────────────────────────────────────────────────────────
export const Status = ({ value }) => {
    const [l, t] = TONES[value] || [value, 'bg-slate-100 text-slate-600 ring-slate-200'];
    return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${t}`}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />{l}</span>;
};

// ── Page frame ──────────────────────────────────────────────────────────────
/** Breadcrumb, the page's purpose and its main action. The page's title is the bar above it (TeacherLayout BackBar). */
export const Shell = ({ crumbs = [], description, actions, dept, children, root = 'Exam management' }) => (
    <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            {(crumbs.length > 0 || description) ? <div className="min-w-0">
                <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-medium text-slate-500">
                    <span>{root}</span>
                    {crumbs.map(([label, to]) => (
                        <span key={label} className="flex items-center gap-1"><ChevronRight size={12} aria-hidden="true" />{to ? <Link to={to} className="hover:text-emerald-700 hover:underline">{label}</Link> : <span className="text-slate-700">{label}</span>}</span>
                    ))}
                </nav>
                {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
            </div> : <span />}
            <div className="flex flex-wrap items-center gap-2">
                {dept?.depts?.length > 1 && (
                    <Select tone="emerald" value={dept.dept?._id || ''} onChange={(e) => dept.choose(e.target.value)} className={`${selectClass} w-56`} aria-label="Department">
                        {dept.depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                    </Select>
                )}
                {actions}
            </div>
        </div>
        {children}
    </div>
);

/** Waits for the department: only its head reaches the pages. */
export const DeptGate = ({ dept, children }) => (dept.loading ? <Loading /> : dept.error ? <ErrorNote>{dept.error}</ErrorNote> : !dept.dept ? (
    <Card className="p-6"><EmptyState icon={Lock} title="For heads of department" color="emerald">Exam management is where a department’s head runs its examinations. You are not the head of a department.</EmptyState></Card>
) : children(dept.dept));

export const Stat = ({ label, value, hint, icon: Icon, tone = 'text-emerald-600 bg-emerald-50' }) => (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {Icon && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={18} aria-hidden="true" /></span>}
        <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500">{label}</p>
            <p className="text-xl font-semibold tabular-nums leading-tight text-slate-900">{value}</p>
            {hint && <p className="truncate text-[11px] text-slate-400">{hint}</p>}
        </div>
    </div>
);
export const Stats = ({ children }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;

// ── Filters ─────────────────────────────────────────────────────────────────
export const SearchBox = ({ value, onChange, placeholder = 'Search' }) => (
    <label className="relative block min-w-0 flex-1 sm:max-w-xs">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${inputClass} pl-9`} />
    </label>
);
export const Filter = ({ label, value, onChange, children, className = 'sm:w-44' }) => (
    <div className={`min-w-0 ${className}`}>
        <Select tone="emerald" value={value} onChange={(e) => onChange(e.target.value)} className={`${selectClass} w-full`} aria-label={label}>{children}</Select>
    </div>
);
export const Toolbar = ({ children, onClear, active }) => (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:flex-wrap sm:items-center">
        {children}
        {active && onClear && <button type="button" onClick={onClear} className="inline-flex items-center gap-1 self-start rounded-md px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:self-auto"><X size={13} /> Clear</button>}
    </div>
);

// ── Table with pages ────────────────────────────────────────────────────────
/** `columns`: [{ key, label, render(row), className, align }]. Pages of `pageSize` rows. */
// `ruled` (2026-12-24): lines between the columns too, like a register.
export const Table = ({ columns, rows, rowKey = (r) => r._id, onRow, pageSize = 10, empty, minWidth = '48rem', headClass = 'bg-slate-50/80 text-slate-500', ruled = false }) => {
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    const p = Math.min(page, pages);
    const shown = rows.slice((p - 1) * pageSize, p * pageSize);
    if (!rows.length) return empty || null;
    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="overflow-x-auto">
                <table className="w-full text-sm" style={{ minWidth }}>
                    <thead className={`border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider ${headClass}`}>
                        <tr>{columns.map((c) => <th key={c.key} scope="col" className={`whitespace-nowrap px-4 py-3 ${ruled ? 'border-r border-slate-200 last:border-r-0' : ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''} ${c.className || ''}`}>{c.label}</th>)}</tr>
                    </thead>
                    <tbody className={`divide-y ${ruled ? 'divide-slate-200' : 'divide-slate-100'}`}>
                        {shown.map((r) => (
                            <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} className={`transition-colors ${onRow ? 'cursor-pointer hover:bg-emerald-50/40' : 'hover:bg-slate-50/60'}`}>
                                {columns.map((c) => <td key={c.key} className={`px-4 py-3 align-middle text-slate-700 ${ruled ? 'border-r border-slate-200 last:border-r-0' : ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''} ${c.className || ''}`}>{c.render ? c.render(r) : r[c.key]}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {pages > 1 && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
                    <span>{(p - 1) * pageSize + 1}–{Math.min(p * pageSize, rows.length)} of {rows.length}</span>
                    <span className="flex items-center gap-1">
                        <button type="button" disabled={p === 1} onClick={() => setPage(p - 1)} aria-label="Previous page" className="rounded-md p-1.5 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={15} /></button>
                        <span className="tabular-nums">Page {p} of {pages}</span>
                        <button type="button" disabled={p === pages} onClick={() => setPage(p + 1)} aria-label="Next page" className="rounded-md p-1.5 hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={15} /></button>
                    </span>
                </div>
            )}
        </div>
    );
};

/** Row actions: small icon buttons that do not open the row. */
export const RowActions = ({ children }) => <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>{children}</div>;
export const IconBtn = ({ label, onClick, children, danger, disabled }) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
        className={`rounded-md p-1.5 transition-colors disabled:opacity-40 ${danger ? 'text-slate-400 hover:bg-rose-50 hover:text-rose-600' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>{children}</button>
);

// ── Tabs ────────────────────────────────────────────────────────────────────
// `filled`: the chosen tab is solid green with white text (Internal Assessment, 2026-12-24, the user).
export const Tabs = ({ tabs, value, onChange, label, filled }) => (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map(([k, l, n]) => (
            <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
                className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${filled
                    ? (value === k ? 'rounded-t-lg border-emerald-700 bg-emerald-700 text-white' : 'rounded-t-lg border-transparent text-slate-500 hover:bg-emerald-50 hover:text-emerald-800')
                    : (value === k ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800')}`}>
                {l}{n !== undefined && <span className={`rounded-full px-1.5 text-[11px] ${value === k ? (filled ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800') : 'bg-slate-100 text-slate-500'}`}>{n}</span>}
            </button>
        ))}
    </div>
);

/**
 * Records grouped into one card per semester (2026-12-24, the user): a card only for a semester that has
 * records; `empty` when there are none at all. Used by Internal Assessment (head) and My Internal Assessment.
 */
export const SemCards = ({ rows, one, many, empty, children }) => {
    const groups = [...rows.reduce((m, r) => m.set(r.semester || 0, [...(m.get(r.semester || 0) || []), r]), new Map())].sort((a, b) => a[0] - b[0]);
    if (!groups.length) return empty;
    return (
        <div className="space-y-4">
            {groups.map(([sem, list]) => (
                <div key={sem} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-emerald-50/60 px-4 py-3">
                        <h3 className="font-display text-base font-semibold text-emerald-900">{sem ? `Semester ${sem}` : 'No semester'}</h3>
                        <span className="text-xs font-medium text-slate-500">{list.length} {(list.length === 1 ? one : many).toLowerCase()}</span>
                    </div>
                    <div className="p-3">{children(list)}</div>
                </div>
            ))}
        </div>
    );
};

// ── Drawer ──────────────────────────────────────────────────────────────────
/** A panel from the right (full screen on a phone): Escape, the back button and the backdrop close it. */
export const Drawer = ({ title, subtitle, onClose, children, footer, wide }) => {
    useBackClose(onClose);
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <Portal>
            <div className="fixed inset-0 z-[150] flex justify-end bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose}>
                <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
                    className={`flex h-full w-full flex-col bg-white shadow-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'} animate-[slideIn_.18s_ease-out]`}>
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                        <div className="min-w-0"><h2 className="text-base font-semibold text-slate-900">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}</div>
                        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
                    {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">{footer}</div>}
                </div>
            </div>
            <style>{'@keyframes slideIn{from{transform:translateX(24px);opacity:.6}to{transform:none;opacity:1}}'}</style>
        </Portal>
    );
};

/** A labelled form field: label above, the error (or a hint) below. */
export const F = ({ label, error, hint, children, className = '', optional }) => (
    <label className={`block min-w-0 ${className}`}>
        <span className="mb-1 block text-xs font-semibold text-slate-600">{label}{optional && <span className="font-normal text-slate-400"> (optional)</span>}</span>
        {children}
        {error ? <span className="mt-1 block text-xs font-semibold text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
);

/** A progress bar with its figure. */
export const Bar = ({ value, total, tone }) => {
    const p = total ? Math.round((Math.min(value, total) / total) * 100) : 0;
    const t = tone || (p >= 100 ? 'bg-emerald-500' : p >= 50 ? 'bg-sky-500' : p > 0 ? 'bg-amber-500' : 'bg-slate-300');
    return (
        <span className="flex min-w-[7rem] items-center gap-2">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><span className={`block h-full rounded-full ${t} transition-[width] duration-500`} style={{ width: `${p}%` }} /></span>
            <span className="w-16 text-right text-[11px] font-semibold tabular-nums text-slate-500">{value}/{total}</span>
        </span>
    );
};


/**
 * Asks before an action that changes a workflow: `comment` 'required' or 'optional' adds a comment box (kept in
 * the audit trail). onConfirm(comment) returns a promise; its error is shown here.
 */
export const Confirm = ({ title, children, confirmLabel = 'Confirm', danger, comment, onConfirm, onClose }) => {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const go = async () => {
        if (comment === 'required' && !text.trim()) { setError('Add a comment; it is kept in the history.'); return; }
        setBusy(true); setError('');
        try { await onConfirm(text.trim()); onClose(); } catch (e) { setError(e.message); setBusy(false); }
    };
    return (
        <Modal title={title} onClose={busy ? () => {} : onClose} labelId="exam-confirm-title"
            footer={<><button type="button" className={btn.secondary} onClick={onClose} disabled={busy}>Cancel</button><button type="button" className={danger ? btn.danger : btn.primary} onClick={go} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button></>}>
            <div className="space-y-3 text-sm text-slate-600">
                {children}
                {comment && (
                    <F label="Comment" optional={comment !== 'required'}>
                        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} maxLength={2000} />
                    </F>
                )}
                <ErrorNote>{error}</ErrorNote>
            </div>
        </Modal>
    );
};

/** An audit trail: who did what, when, with their comment and the marks changed. */
export const History = ({ items }) => (!items?.length ? <p className="text-sm text-slate-500">Nothing recorded yet.</p> : (
    <ol className="space-y-3 border-l border-slate-200 pl-4">
        {[...items].reverse().map((h, i) => (
            <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 ring-1 ring-emerald-200" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2"><Status value={h.status} /><span className="text-xs text-slate-500">{h.by}{h.at ? ` · ${new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</span></div>
                {h.comment && <p className="mt-1 text-sm text-slate-700">{h.comment}</p>}
                {Array.isArray(h.changes) && h.changes.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                        {h.changes.map((c, j) => <li key={j}>{c.name || 'Student'}: {c.fromAbsent ? 'AB' : c.from ?? '—'} → <b>{c.toAbsent ? 'AB' : c.to ?? '—'}</b></li>)}
                    </ul>
                )}
                {typeof h.changes === 'number' && h.changes > 0 && <p className="mt-0.5 text-xs text-slate-500">{h.changes} mark{h.changes === 1 ? '' : 's'} changed</p>}
            </li>
        ))}
    </ol>
));

/**
 * Horizontal bars, one per row, each labelled with its value (so colour never carries the number alone).
 * `rows`: [{ key, label, value, hint }]; `max` the scale's end; `onPick` makes a row a button.
 */
export const HBars = ({ rows, max = 100, unit = '%', onPick, color = '#059669', selected }) => (
    <ul className="space-y-1.5">
        {rows.map((r) => {
            const w = r.value === null || r.value === undefined ? 0 : Math.max(0, Math.min(100, (r.value / (max || 1)) * 100));
            const inner = (
                <>
                    <span className="w-28 shrink-0 truncate text-left text-xs font-medium text-slate-600 sm:w-40" title={r.label}>{r.label}</span>
                    <span className="relative h-4 flex-1 rounded bg-slate-100">
                        <span className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${w}%`, background: color }} />
                    </span>
                    <span className="w-16 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-700">{r.value === null || r.value === undefined ? '—' : `${r.value}${unit}`}</span>
                </>
            );
            return (
                <li key={r.key} title={r.hint || `${r.label}: ${r.value ?? '—'}${unit}`}>
                    {onPick ? <button type="button" onClick={() => onPick(r)} className={`flex w-full items-center gap-3 rounded-md px-1.5 py-1 hover:bg-emerald-50/60 ${selected === r.key ? 'bg-emerald-50 ring-1 ring-emerald-200' : ''}`}>{inner}</button>
                        : <div className="flex items-center gap-3 px-1.5 py-1">{inner}</div>}
                </li>
            );
        })}
    </ul>
);
