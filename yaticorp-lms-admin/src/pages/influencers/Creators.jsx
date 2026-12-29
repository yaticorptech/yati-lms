/**
 * Admin → Influencers → Creators (2026-12-16). Every influencer account in one list, with what they have done:
 * quotes, verified videos, what they earned and when they were last in the portal. A row opens the creator's
 * page, where an admin reads their dashboard, edits their details, suspends or deletes the account.
 * (Applications is where a new sign-up is checked and approved; this list is everyone, at any stage.)
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowDownWideNarrow, CheckCircle2, ChevronRight, Loader2, Megaphone, MonitorUp, RefreshCw, Search, Users, X } from 'lucide-react';
import api from '../../utils/api';
import { compact, inr } from './quoteShared';
import { Avatar, StatusBadge, ago } from './creatorShared';
import { useAuth } from '../../context/AuthContext';
import { canOpenDashboard, openCreatorDashboard } from './openDashboard';

const TABS = [['', 'All', 'all'], ['approved', 'Approved', 'approved'], ['pending', 'Waiting', 'pending'], ['incomplete', 'Not sent yet', 'incomplete'], ['rejected', 'Rejected', 'rejected'], ['suspended', 'Suspended', 'suspended']];
const SORTS = [['new', 'Newest first'], ['seen', 'Last signed in'], ['name', 'Name A–Z']];
const ONLY = {
    'no-payout': 'Approved creators who haven’t added a UPI ID or bank account yet',
    'no-quotes': 'Approved creators who haven’t sent a quote yet'
};
const DOTS = [['youtube', 'YouTube', 'bg-red-600'], ['instagram', 'Instagram', 'bg-pink-500'], ['linkedin', 'LinkedIn', 'bg-sky-700'], ['facebook', 'Facebook', 'bg-blue-600']];

export default function Creators() {
    const [params, setParams] = useSearchParams();
    const flash = useLocation().state?.flash;
    const status = params.get('status') || '';
    const only = ONLY[params.get('only')] ? params.get('only') : '';
    const sort = params.get('sort') || 'new';
    const query = params.get('q') || '';
    const [q, setQ] = useState(query);
    const [data, setData] = useState({ creators: [], counts: {} });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [note, setNote] = useState(flash || '');
    // "Open dashboard": the creator's own portal in a new tab, read-only (super admins, openDashboard.js).
    const canOpen = canOpenDashboard(useAuth().admin);
    const [opening, setOpening] = useState('');
    const openDashboard = async (c) => {
        setOpening(c._id); setError('');
        try { await openCreatorDashboard(c._id); } catch (e) { setError(e.message); } finally { setOpening(''); }
    };

    const set = useCallback((patch) => {
        setPage(1);
        setParams((old) => {
            const next = new URLSearchParams(old);
            for (const [k, v] of Object.entries(patch)) { if (!v) next.delete(k); else next.set(k, v); }
            return next;
        }, { replace: true });
    }, [setParams]);
    useEffect(() => { const t = setTimeout(() => { if (q.trim() !== query) set({ q: q.trim() }); }, 300); return () => clearTimeout(t); }, [q, query, set]);

    const load = useCallback(() => {
        setLoading(true); setError('');
        api.get('/admin/influencers/creators', { params: { status: status || undefined, only: only || undefined, sort, q: query || undefined, page } })
            .then((r) => setData((d) => (page > 1 ? { ...r.data, creators: [...d.creators, ...r.data.creators] } : r.data)))
            .catch((e) => setError(e.response?.data?.message || 'Could not load the creators.'))
            .finally(() => setLoading(false));
    }, [status, only, sort, query, page]);
    useEffect(() => { load(); }, [load]);

    const list = data.creators;
    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900"><Users size={22} className="text-slate-400" /> Creators</h1>
                </div>
                <button type="button" onClick={() => (page === 1 ? load() : setPage(1))} className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 sm:self-auto">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            {note && (
                <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                    <CheckCircle2 size={16} className="shrink-0" /><span className="flex-1">{note}</span>
                    <button type="button" onClick={() => setNote('')} aria-label="Dismiss" className="rounded p-1 hover:bg-emerald-100"><X size={14} /></button>
                </div>
            )}

            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div role="tablist" aria-label="Filter by status" className="flex min-w-0 flex-wrap gap-1.5">
                    {TABS.map(([id, label, key]) => {
                        const on = !only && status === id;
                        const n = data.counts?.[key];
                        return (
                            <button key={label} type="button" role="tab" aria-selected={on} onClick={() => set({ status: id, only: '' })}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${on ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                                {label}{n > 0 && <span className={`rounded-full px-1.5 text-[11px] ${on ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{n}</span>}
                            </button>
                        );
                    })}
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <label className="relative flex items-center self-start">
                        <ArrowDownWideNarrow size={15} className="pointer-events-none absolute left-3 text-slate-400" />
                        <span className="sr-only">Sort by</span>
                        <select value={sort} onChange={(e) => set({ sort: e.target.value === 'new' ? '' : e.target.value })} className="appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pr-8 pl-9 text-sm font-semibold text-slate-600 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100">
                            {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                    </label>
                    <div className="relative w-full sm:w-72">
                        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search name, channel, email, phone, city" aria-label="Search creators"
                            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                    </div>
                </div>
            </div>

            {only && (
                <div className="flex items-center gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                    <span className="flex-1"><b>Showing only:</b> {ONLY[only]}.</span>
                    <button type="button" onClick={() => set({ only: '' })} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"><X size={13} /> Show everyone</button>
                </div>
            )}
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                {loading && !list.length ? (
                    <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>
                ) : !list.length ? (
                    <div className="px-6 py-20 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Users size={22} /></span>
                        <p className="mt-4 font-semibold text-slate-800">{query ? 'No creators match your search' : only ? 'No one here — nothing to chase' : 'No creators here yet'}</p>
                        <p className="mt-1 text-sm text-slate-500">{query ? 'Check the spelling, or search by email or phone.' : 'Creators appear here as soon as they sign up with Google.'}</p>
                    </div>
                ) : (
                    <>
                        <div className="hidden items-center gap-4 border-b border-slate-100 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 lg:flex">
                            <span className="flex-1">Creator</span><span className="w-28">Status</span><span className="w-20 text-right">Quotes</span><span className="w-20 text-right">Videos</span><span className="w-28 text-right">Earned</span><span className="w-28 text-right">Last seen</span>{canOpen && <span className="w-40" />}<span className="w-4" />
                        </div>
                        <ul className="divide-y divide-slate-100">
                            {list.map((c) => (
                                <li key={c._id} className="flex items-center transition hover:bg-slate-50">
                                    <Link to={`/influencers/creators/${c._id}`} className="flex min-w-0 flex-1 items-center gap-4 py-3.5 pr-2 pl-4 focus:bg-indigo-50/50 focus:outline-none sm:pl-5">
                                        <Avatar src={c.logo} name={c.channel || c.name} size="h-11 w-11" />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-slate-900">{c.channel || c.name}{c.followers != null && <span className="ml-2 text-xs font-normal text-slate-400">{compact(c.followers)} followers</span>}</p>
                                            <p className="truncate text-sm text-slate-500">{c.channel ? `${c.name} · ` : ''}{c.email}</p>
                                            <p className="mt-1.5 sm:hidden"><StatusBadge status={c.status} active={c.active} /></p>
                                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                                                <span className="flex gap-1" aria-label="Channels">{DOTS.map(([k, label, bg]) => <span key={k} title={`${label}: ${c.socials[k] ? 'added' : 'not added'}`} className={`h-1.5 w-4 rounded-full ${c.socials[k] ? bg : 'bg-slate-200'}`} />)}</span>
                                                <span className="truncate">{[c.category, c.place].filter(Boolean).join(' · ')}</span>
                                                {c.status === 'approved' && !c.payoutAdded && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">No payout details</span>}
                                            </p>
                                        </div>
                                        <span className="hidden shrink-0 sm:block lg:w-28"><StatusBadge status={c.status} active={c.active} /></span>
                                        <span className="hidden w-20 shrink-0 text-right text-sm tabular-nums lg:block"><b className="text-slate-900">{c.quotes}</b>{c.open > 0 && <span className="block text-xs text-slate-400">{c.open} open</span>}</span>
                                        <span className="hidden w-20 shrink-0 text-right text-sm font-bold tabular-nums text-slate-900 lg:block">{c.videos}{c.stars && <span className="block text-xs font-normal text-amber-600">★ {c.stars}</span>}</span>
                                        <span className="hidden w-28 shrink-0 text-right text-sm tabular-nums md:block"><b className="text-slate-900">{c.earned ? inr(c.earned) : '—'}</b>{c.unpaid > 0 && <span className="block text-xs text-amber-700">{inr(c.unpaid)} unpaid</span>}</span>
                                        <span className="hidden w-28 shrink-0 text-right text-xs text-slate-500 lg:block">{ago(c.lastSeenAt)}</span>
                                    </Link>
                                    {canOpen && (
                                        <span className="flex shrink-0 justify-end lg:w-40">
                                            <button type="button" onClick={() => openDashboard(c)} disabled={!c.active || opening === c._id} aria-label={`Open ${c.channel || c.name}’s dashboard`}
                                                title={c.active ? 'Open their dashboard in a new tab (read-only)' : 'Suspended: reactivate the account to open its dashboard'}
                                                className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-600 hover:text-white hover:ring-indigo-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 disabled:cursor-not-allowed disabled:text-slate-400 disabled:ring-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-400">
                                                {opening === c._id ? <Loader2 size={15} className="animate-spin" /> : <MonitorUp size={15} />}<span className="hidden md:inline">Open dashboard</span>
                                            </button>
                                        </span>
                                    )}
                                    <Link to={`/influencers/creators/${c._id}`} tabIndex={-1} aria-hidden="true" className="flex shrink-0 items-center self-stretch pr-4 pl-3 sm:pr-5"><ChevronRight size={16} className="text-slate-300" /></Link>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {data.hasMore && <div className="border-t border-slate-100 p-3 text-center"><button type="button" onClick={() => setPage((n) => n + 1)} disabled={loading} className="rounded-xl px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">{loading ? 'Loading…' : 'Load more'}</button></div>}
            </div>
        </div>
    );
}
