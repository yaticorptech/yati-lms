/**
 * Admin → Influencers → Activity log (2026-12-16). Who signed in to the creator portal and when, and what each
 * of them then used: the studio, their profile, payout details, quotes, scripts and video links. Newest first,
 * a day at a time. The filters live in the address, so a link from the dashboard or a creator's page opens it
 * already narrowed down (?creator=, ?kind=, ?days=, ?q=).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, History, Loader2, Megaphone, RefreshCw, Search, X } from 'lucide-react';
import api from '../../utils/api';
import { ActivityLine, Avatar, KIND, StatusBadge, ago } from './creatorShared';

const RANGES = [['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['', 'All time']];
const dayTitle = (d) => {
    const day = new Date(d); const today = new Date();
    const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(day.getFullYear(), day.getMonth(), day.getDate())) / 864e5);
    const full = day.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
    return diff === 0 ? `Today · ${full}` : diff === 1 ? `Yesterday · ${full}` : full;
};
const chip = (on) => `inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 ${on ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`;

export default function ActivityLog() {
    const [params, setParams] = useSearchParams();
    const kind = params.get('kind') || '';
    const days = params.get('days') ?? '1';   // opens on Today
    const creator = params.get('creator') || '';
    const query = params.get('q') || '';
    const [q, setQ] = useState(query);
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const set = useCallback((patch) => {
        setPage(1);
        setParams((old) => {
            const next = new URLSearchParams(old);
            for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined) next.delete(k); else next.set(k, v); }
            return next;
        }, { replace: true });
    }, [setParams]);

    // Search as they type, after a short pause.
    useEffect(() => { const t = setTimeout(() => { if (q.trim() !== query) set({ q: q.trim() || null }); }, 300); return () => clearTimeout(t); }, [q, query, set]);

    const load = useCallback(() => {
        setLoading(true); setError('');
        api.get('/admin/influencers/activity', { params: { kind: kind || undefined, days: days || undefined, creator: creator || undefined, q: query || undefined, page } })
            .then((r) => {
                setRows((old) => (page > 1 ? [...old, ...r.data.rows] : r.data.rows));
                setHasMore(!!r.data.hasMore);
                if (page === 1) setMeta({ stats: r.data.stats, creator: r.data.creator });
            })
            .catch((e) => setError(e.response?.data?.message || 'Could not load the activity log.'))
            .finally(() => setLoading(false));
    }, [kind, days, creator, query, page]);
    useEffect(() => { load(); }, [load]);

    const byDay = useMemo(() => {
        const groups = [];
        for (const r of rows) {
            const key = new Date(r.at).toDateString();
            if (groups[groups.length - 1]?.key !== key) groups.push({ key, at: r.at, rows: [] });
            groups[groups.length - 1].rows.push(r);
        }
        return groups;
    }, [rows]);
    const s = meta.stats;
    const who = meta.creator;
    const filtered = !!(kind || creator || query);

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900"><History size={22} className="text-slate-400" /> Activity log</h1>
                </div>
                <button type="button" onClick={() => (page === 1 ? load() : setPage(1))} className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 sm:self-auto">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            {s && (
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200 sm:grid-cols-4">
                    {[['Sign-ins today', s.signinsToday], ['Creators active today', s.activeToday], ['Active in the last 7 days', s.active7], [filtered ? 'Rows matching' : 'Rows in this period', s.matching]].map(([k, v]) => (
                        <div key={k} className="bg-white px-4 py-4 sm:px-5"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</dt><dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{v.toLocaleString()}</dd></div>
                    ))}
                </dl>
            )}

            {creator && who && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-indigo-50 p-4 ring-1 ring-indigo-100">
                    {who.deleted ? <p className="flex-1 text-sm font-medium text-indigo-900">Showing one creator whose account has since been deleted.</p> : (
                        <>
                            <Avatar src={who.logo} name={who.channel || who.name} />
                            <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">{who.channel || who.name} <StatusBadge status={who.status} active={who.active} /></p>
                                <p className="truncate text-xs text-slate-600">{who.name} · {who.email} · last signed in {ago(who.lastLoginAt)}</p>
                            </div>
                            <Link to={`/influencers/creators/${who._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100">Open creator <ArrowRight size={13} /></Link>
                        </>
                    )}
                    <button type="button" onClick={() => set({ creator: null })} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white"><X size={13} /> Everyone</button>
                </div>
            )}

            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div role="tablist" aria-label="What they did" className="flex min-w-0 flex-wrap gap-1.5">
                    <button type="button" role="tab" aria-selected={!kind} onClick={() => set({ kind: null })} className={chip(!kind)}>Everything</button>
                    {Object.entries(KIND).map(([id, [Icon, label]]) => (
                        <button key={id} type="button" role="tab" aria-selected={kind === id} onClick={() => set({ kind: id })} className={chip(kind === id)}><Icon size={15} /> {label}</button>
                    ))}
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div role="group" aria-label="Period" className="flex rounded-xl bg-white p-1 ring-1 ring-slate-200 sm:self-start">
                        {RANGES.map(([id, label]) => (
                            <button key={label} type="button" aria-pressed={days === id} onClick={() => set({ days: id })} className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold whitespace-nowrap transition max-[380px]:px-1 max-[380px]:text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 sm:flex-none sm:px-3 ${days === id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'}`}>{label}</button>
                        ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search creator, quote no., product" aria-label="Search the activity log"
                            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                    </div>
                </div>
            </div>

            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                {loading && !rows.length ? (
                    <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>
                ) : !rows.length ? (
                    <div className="px-6 py-20 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><History size={22} /></span>
                        <p className="mt-4 font-semibold text-slate-800">{filtered ? 'Nothing matches these filters' : days ? 'No activity in this period' : 'No activity recorded yet'}</p>
                        <p className="mt-1 text-sm text-slate-500">{filtered || days ? 'Try a longer period or fewer filters.' : 'Sign-ins and everything creators do in their portal are recorded from now on.'}</p>
                        {(filtered || days) && <button type="button" onClick={() => { setQ(''); set({ kind: null, creator: null, q: null, days: '' }); }} className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">Show everything</button>}
                    </div>
                ) : byDay.map((g) => (
                    <section key={g.key}>
                        <h2 className="sticky top-0 z-[1] border-y border-slate-100 bg-slate-50/95 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-500 backdrop-blur first:border-t-0 sm:px-5">{dayTitle(g.at)} <span className="font-medium text-slate-400">· {g.rows.length}</span></h2>
                        <ul className="divide-y divide-slate-100">
                            {g.rows.map((r) => (
                                <li key={r._id} className="group flex items-center">
                                    <div className="min-w-0 flex-1"><ActivityLine r={r} who={!creator} /></div>
                                    {!creator && r.creatorId && <button type="button" onClick={() => set({ creator: r.creatorId })} className="mr-3 hidden shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-700 opacity-0 ring-1 ring-indigo-200 transition hover:bg-indigo-50 focus:opacity-100 group-hover:opacity-100 md:block">Only them</button>}
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
                {hasMore && <div className="border-t border-slate-100 p-3 text-center"><button type="button" onClick={() => setPage((n) => n + 1)} disabled={loading} className="rounded-xl px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">{loading ? 'Loading…' : 'Load more'}</button></div>}
            </div>
        </div>
    );
}
