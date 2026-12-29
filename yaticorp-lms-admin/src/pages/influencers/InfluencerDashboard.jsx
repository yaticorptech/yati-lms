/**
 * Admin → Influencers → Dashboard (2026-12-16). Everything about the creator programme on one page:
 * how many creators have enrolled, what is waiting on an admin, where every video stands (pending with the
 * creator, to review, completed), what is owed and overdue, and reminders for whatever needs a nudge.
 * Every number is a link to the page — and the filter — that shows the rows behind it.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlarmClock, ArrowRight, ArrowUpRight, BadgeCheck, BellRing, CheckCircle2, ClipboardCheck, Clapperboard, FileSignature, Film, History,
    Hourglass, IndianRupee, Landmark, Loader2, Megaphone, RefreshCw, ScanSearch, ScrollText, Sparkles, TrendingDown, TrendingUp, UserPlus, Users, Wallet
} from 'lucide-react';
import api from '../../utils/api';
import { PLATFORM, Stars, compact, inr } from './quoteShared';
import { ActivityLine, Avatar, shortDate, span } from './creatorShared';
import { Bars, Legend, SERIES, SplitBar, TrendArea } from './charts';

const RANGES = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
// A bucket is a day ("2026-12-16") or, for Today, an hour of it ("2026-12-16T09").
const dayLabel = (key, long = false) => (key.includes('T')
    ? new Date(`${key}:00:00`).toLocaleTimeString('en-IN', { hour: 'numeric', ...(long ? { minute: '2-digit' } : {}) })
    : new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(long ? { weekday: 'short' } : {}) }));
const monthLabel = (key, long = false) => new Date(`${key}-01T00:00:00`).toLocaleDateString('en-IN', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const DAY = 864e5;

const panel = 'rounded-2xl bg-white ring-1 ring-slate-200';
const linkCard = 'group relative transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200';
const Eyebrow = ({ icon: Icon, children, className = 'text-slate-400' }) => <p className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${className}`}>{Icon && <Icon size={13} />}{children}</p>;
const Go = ({ className = '' }) => <ArrowUpRight size={15} className={`shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600 ${className}`} />;

/** Days into weeks once there are too many bars to read (90 days → 13 weeks). */
const weekly = (daily) => {
    if (daily.length <= 31) return daily.map((d) => ({ ...d, from: d.day }));
    const out = [];
    for (let i = daily.length; i > 0; i -= 7) {
        const part = daily.slice(Math.max(0, i - 7), i);
        const sum = (k) => part.reduce((n, d) => n + d[k], 0);
        out.unshift({ from: part[0].day, to: part[part.length - 1].day, quotes: sum('quotes'), scripts: sum('scripts'), videos: sum('videos'), verified: sum('verified'), signins: sum('signins'), active: Math.max(...part.map((d) => d.active)) });
    }
    return out;
};

// ── Waiting on you ──────────────────────────────────────────────────────────
function QueueRow({ to, icon: Icon, label, q }) {
    const clear = !q.count;
    return (
        <Link to={to} className={`${linkCard} flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/10 focus-visible:ring-white/30`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${clear ? 'bg-white/5 text-slate-500' : 'bg-amber-400/15 text-amber-300'}`}><Icon size={17} /></span>
            <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${clear ? 'text-slate-400' : 'text-white'}`}>{label}</span>
                <span className="block truncate text-xs text-slate-400">{clear ? 'Nothing waiting' : `Oldest waiting ${span(q.oldest)}`}</span>
            </span>
            {clear ? <CheckCircle2 size={17} className="shrink-0 text-emerald-400/70" /> : <span className="shrink-0 rounded-full bg-amber-400 px-2.5 py-0.5 text-sm font-bold tabular-nums text-slate-900">{q.count}</span>}
            <ArrowRight size={15} className="shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-white" />
        </Link>
    );
}

// ── Videos: pending, to review, completed ───────────────────────────────────
function VideoStat({ to, icon: Icon, tone, label, value, text, alert }) {
    return (
        <Link to={to} className={`${linkCard} block flex-1 p-5 hover:bg-slate-50 sm:p-6`}>
            <div className="flex items-center justify-between gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={19} /></span>
                {alert ? <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Needs you</span> : <Go />}
            </div>
            <p className="mt-4 text-4xl font-bold tracking-tight tabular-nums text-slate-900">{value.toLocaleString()}</p>
            <p className="mt-1 text-sm font-semibold text-slate-800">{label}</p>
            <p className="mt-0.5 text-xs text-slate-500">{text}</p>
        </Link>
    );
}

/** Every quote, by the step it is at. Amber steps are an admin's move; the rest are the creator's. */
function Pipeline({ stages }) {
    const steps = [
        ['Quote to review', stages.quote_review, '/influencers/quotes?tab=quote_review', 'ours'],
        ['Quote being revised', stages.quote_changes, '/influencers/quotes?tab=quote_changes', 'creator'],
        ['Writing script', stages.scripting + stages.script_changes, '/influencers/scripts?tab=scripting', 'creator'],
        ['Script to review', stages.script_review, '/influencers/scripts?tab=script_review', 'ours'],
        ['Recording', stages.recording + stages.video_changes, '/influencers/videos?tab=recording', 'creator'],
        ['Video to verify', stages.video_review, '/influencers/videos?tab=video_review', 'ours'],
        ['To pay', stages.payment_pending, '/influencers/videos?tab=payment_pending', 'ours'],
        ['Paid', stages.paid, '/influencers/videos?tab=paid', 'done']
    ];
    const fill = { ours: 'bg-amber-400', creator: 'bg-indigo-500', done: 'bg-emerald-500' };
    const max = Math.max(1, ...steps.map((s) => s[1]));
    return (
        <ol className="grid grid-cols-2 gap-x-1 gap-y-4 sm:grid-cols-4 lg:grid-cols-8">
            {steps.map(([label, n, to, whose], i) => (
                <li key={label}>
                    <Link to={to} title={`${label}: ${n}`} className={`${linkCard} block rounded-xl p-2 hover:bg-slate-50`}>
                        <span className="flex h-12 items-end"><span className={`w-full rounded-t-[4px] ${n ? fill[whose] : 'bg-slate-200'}`} style={{ height: `${n ? Math.max(12, (n / max) * 100) : 4}%` }} /></span>
                        <span className="mt-2 flex items-baseline justify-between gap-2 border-t border-slate-200 pt-2">
                            <span className="text-lg font-bold tabular-nums text-slate-900">{n}</span>
                            <span className="text-[10px] font-bold tabular-nums text-slate-300">{String(i + 1).padStart(2, '0')}</span>
                        </span>
                        <span className="block text-xs font-medium text-slate-600 group-hover:text-indigo-700">{label}</span>
                    </Link>
                </li>
            ))}
        </ol>
    );
}

// ── Reminders ───────────────────────────────────────────────────────────────
const TONE = {
    rose: 'bg-rose-50 text-rose-600 ring-rose-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    slate: 'bg-slate-100 text-slate-500 ring-slate-200'
};
const stepOf = (stage) => (['scripting', 'script_changes'].includes(stage) ? ['script', 'scripts', stage] : ['video', 'videos', stage === 'video_changes' ? 'video_changes' : 'recording']);
const openQuote = (desk, tab, q) => `/influencers/${desk}?tab=${tab}&q=${encodeURIComponent(q.number)}&open=${q._id}`;

function buildReminders(d) {
    const out = [];
    const name = (x) => x.channel || x.name || 'a creator';
    for (const u of d.unpaid.filter((x) => x.overdue)) {
        out.push({ key: `o${u._id}`, group: 'Payments', tone: 'rose', icon: AlarmClock, title: `${inr(u.amount)} not paid to ${name(u)}`, text: `${u.number} · ${u.product} · overdue by ${span(u.dueBy)} (was due by ${shortDate(u.dueBy)})`, to: openQuote('videos', 'payment_pending', u) });
    }
    for (const u of d.unpaid.filter((x) => !x.overdue)) {
        out.push({ key: `u${u._id}`, group: 'Payments', tone: u.due ? 'amber' : 'slate', icon: IndianRupee, title: `${inr(u.amount)} to pay ${name(u)}`, text: `${u.number} · ${u.product} · ${u.due ? `pay by ${shortDate(u.dueBy)}` : `payable from ${shortDate(u.dueFrom)}`}${u.noDetails ? ' · no UPI or bank details yet' : ''}`, to: openQuote('videos', 'payment_pending', u) });
    }
    if (d.money.unpaid.count > d.unpaid.length) out.push({ key: 'more-unpaid', group: 'Payments', tone: 'slate', icon: Wallet, title: `${d.money.unpaid.count - d.unpaid.length} more payments not made yet`, text: `${inr(d.money.unpaid.amount)} in all is waiting to be paid`, to: '/influencers/videos?tab=payment_pending' });
    if (d.money.blocked.count) out.push({ key: 'blocked', group: 'Payments', tone: 'rose', icon: Landmark, title: `${plural(d.money.blocked.count, 'payment')} can’t be sent: no UPI or bank details`, text: `${inr(d.money.blocked.amount)} is held up until these creators add where to pay them`, to: '/influencers/creators?only=no-payout' });

    const q = d.queues;
    const first = (x) => (x.items[0] ? `Oldest: ${name(x.items[0])}, waiting ${span(x.oldest)}` : '');
    if (q.videos.count) out.push({ key: 'qv', group: 'Pending to verify', tone: 'amber', icon: ScanSearch, title: `${plural(q.videos.count, 'video')} to verify`, text: first(q.videos), to: '/influencers/videos?tab=video_review' });
    if (q.scripts.count) out.push({ key: 'qs', group: 'Pending to verify', tone: 'amber', icon: ScrollText, title: `${plural(q.scripts.count, 'script')} to approve`, text: first(q.scripts), to: '/influencers/scripts?tab=script_review' });
    if (q.quotes.count) out.push({ key: 'qq', group: 'Pending to verify', tone: 'amber', icon: FileSignature, title: `${plural(q.quotes.count, 'quote')} to review`, text: first(q.quotes), to: '/influencers/quotes?tab=quote_review' });
    if (q.applications.count) out.push({ key: 'qa', group: 'Pending to verify', tone: 'amber', icon: ClipboardCheck, title: `${plural(q.applications.count, 'application')} waiting for a decision`, text: first(q.applications), to: '/influencers/applications?tab=pending' });
    if (d.creators.changed) out.push({ key: 'changed', group: 'Pending to verify', tone: 'amber', icon: BadgeCheck, title: `${plural(d.creators.changed, 'approved creator')} added a new channel`, text: 'Check the new channel and approve it again', to: '/influencers/applications?tab=approved' });

    for (const l of d.late.items) {
        const [what, desk, tab] = stepOf(l.stage);
        out.push({ key: `l${l._id}`, group: 'Follow up with creators', tone: 'rose', icon: Hourglass, title: `${name(l)} is late with the ${what}`, text: `${l.number} · ${l.product} · was due ${shortDate(l.deliverBy)} (${span(l.deliverBy)} ago)`, to: openQuote(desk, tab, l) });
    }
    if (d.late.count > d.late.items.length) out.push({ key: 'more-late', group: 'Follow up with creators', tone: 'slate', icon: Hourglass, title: `${d.late.count - d.late.items.length} more deliveries are late`, text: 'Past the date the creator agreed in their quote', to: '/influencers/videos?tab=recording' });
    if (d.creators.noPayout) out.push({ key: 'np', group: 'Follow up with creators', tone: 'slate', icon: Landmark, title: `${plural(d.creators.noPayout, 'approved creator')} without payout details`, text: 'They can’t be paid until they add a UPI ID or bank account', to: '/influencers/creators?only=no-payout' });
    if (d.creators.dormant) out.push({ key: 'dormant', group: 'Follow up with creators', tone: 'slate', icon: Sparkles, title: `${plural(d.creators.dormant, 'approved creator')} ${d.creators.dormant === 1 ? 'hasn’t' : 'haven’t'} sent a quote yet`, text: 'Approved, but no campaign started', to: '/influencers/creators?only=no-quotes' });
    return out;
}

function Reminders({ items }) {
    const groups = ['Payments', 'Pending to verify', 'Follow up with creators'].map((g) => [g, items.filter((r) => r.group === g)]).filter(([, rows]) => rows.length);
    if (!groups.length) {
        return (
            <div className="flex flex-col items-center px-6 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 size={22} /></span>
                <p className="mt-4 font-semibold text-slate-800">Nothing needs a nudge</p>
                <p className="mt-1 text-sm text-slate-500">No payments due, nothing to verify and no one running late.</p>
            </div>
        );
    }
    return groups.map(([group, rows]) => (
        <div key={group}>
            <p className="bg-slate-50/70 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{group} · {rows.length}</p>
            <ul className="divide-y divide-slate-100">
                {rows.map((r) => (
                    <li key={r.key}>
                        <Link to={r.to} className={`${linkCard} flex items-center gap-3 px-5 py-3 hover:bg-slate-50`}>
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${TONE[r.tone]}`}><r.icon size={16} /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-slate-900 sm:truncate">{r.title}</span>
                                {r.text && <span className="line-clamp-2 text-xs text-slate-500 sm:line-clamp-1">{r.text}</span>}
                            </span>
                            <Go />
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    ));
}

// ── The page ────────────────────────────────────────────────────────────────
export default function InfluencerDashboard() {
    const [days, setDays] = useState(1);   // opens on Today
    const [d, setD] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback((fresh) => {
        setLoading(true); setError('');
        api.get('/admin/influencers/dashboard', { params: { days, ...(fresh ? { fresh: 1 } : {}) } })
            .then((r) => setD(r.data))
            .catch((e) => setError(e.response?.data?.message || 'Could not load the dashboard.'))
            .finally(() => setLoading(false));
    }, [days]);
    useEffect(() => { load(false); }, [load]);

    const reminders = useMemo(() => (d ? buildReminders(d) : []), [d]);
    const periods = useMemo(() => (d ? weekly(d.daily) : []), [d]);

    const header = (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
            </div>
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
                <div role="group" aria-label="Period" className="flex min-w-0 flex-1 rounded-xl bg-white p-1 ring-1 ring-slate-200 sm:flex-none">
                    {RANGES.map(([n, label]) => (
                        <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold whitespace-nowrap transition max-[380px]:px-1 max-[380px]:text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 sm:flex-none sm:px-3 ${days === n ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'}`}>{label}</button>
                    ))}
                </div>
                <button type="button" onClick={() => load(true)} aria-label="Refresh" className="inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>
        </div>
    );

    if (!d) {
        return (
            <div className="min-w-0 space-y-6">
                {header}
                {error
                    ? <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><span>{error}</span><button type="button" onClick={() => load(true)} className="rounded-lg bg-white px-3 py-1.5 font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">Try again</button></div>
                    : <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12" aria-busy="true" aria-label="Loading the dashboard">{['lg:col-span-8 h-80', 'lg:col-span-4 h-80', 'lg:col-span-12 h-64', 'lg:col-span-7 h-72', 'lg:col-span-5 h-72'].map((c) => <div key={c} className={`${c} animate-pulse rounded-2xl bg-slate-200/60`} />)}</div>}
            </div>
        );
    }

    const c = d.creators;
    const m = d.money;
    const oneDay = d.days === 1;
    const inPeriod = oneDay ? 'today' : `in the last ${d.days} days`;
    const before = oneDay ? 'yesterday' : `the ${d.days} days before`;
    const waiting = d.queues.applications.count + d.queues.quotes.count + d.queues.scripts.count + d.queues.videos.count;
    const growth = c.fresh - c.before;
    const notDue = Math.max(0, m.unpaid.amount - m.overdue.amount);
    const work = [
        { key: 'quotes', label: 'Quotes sent', color: SERIES[0] },
        { key: 'scripts', label: 'Scripts sent', color: SERIES[1] },
        { key: 'videos', label: 'Videos sent', color: SERIES[2] },
        { key: 'verified', label: 'Videos verified', color: SERIES[3] }
    ].map((s) => ({ ...s, total: periods.reduce((n, p) => n + p[s.key], 0) }));
    const anyWork = work.some((s) => s.total);
    const periodTick = (p, long) => (p.to ? (long ? `${dayLabel(p.from)} – ${dayLabel(p.to)}` : dayLabel(p.from)) : dayLabel(p.from, long));
    const platformMax = Math.max(1, ...d.platforms.map((p) => p.n));
    const tracked = d.trackingSince && new Date(d.generatedAt).getTime() - new Date(d.trackingSince).getTime() < d.days * DAY;

    return (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-70' : ''}`}>
            {header}
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

            {/* Enrolled creators · what is waiting on an admin */}
            <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12">
                <section className={`${panel} lg:col-span-8`} aria-labelledby="d-creators">
                    <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                        <Link to="/influencers/creators" className={`${linkCard} -m-2 block rounded-xl p-2 hover:bg-slate-50`}>
                            <Eyebrow icon={Users}><span id="d-creators">Creators enrolled</span></Eyebrow>
                            <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                <span className="text-5xl font-bold tracking-tight tabular-nums text-slate-900">{c.total.toLocaleString()}</span>
                                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${c.fresh ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}><UserPlus size={12} /> {c.fresh} new {oneDay ? 'today' : `in ${d.days} days`}</span>
                            </p>
                            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                                {growth > 0 ? <TrendingUp size={13} className="text-emerald-600" /> : growth < 0 ? <TrendingDown size={13} className="text-rose-500" /> : null}
                                {growth === 0 ? `Same as ${before}` : `${Math.abs(growth)} ${growth > 0 ? 'more' : 'fewer'} than ${before} (${c.before})`}
                            </p>
                        </Link>
                        <ul className="grid grid-cols-2 gap-2 *:min-w-0 sm:w-72 sm:shrink-0">
                            {[
                                ['Approved', c.approved, '/influencers/creators?status=approved', 'bg-emerald-500'],
                                ['Waiting', c.pending, '/influencers/applications?tab=pending', 'bg-amber-500'],
                                ['Not sent yet', c.incomplete, '/influencers/creators?status=incomplete', 'bg-slate-300'],
                                ['Rejected', c.rejected, '/influencers/creators?status=rejected', 'bg-rose-500'],
                                ['Active this week', c.active7, '/influencers/activity?days=7', 'bg-indigo-500'],
                                ['Suspended', c.suspended, '/influencers/creators?status=suspended', 'bg-slate-800']
                            ].map(([label, n, to, dot]) => (
                                <li key={label}>
                                    <Link to={to} className={`${linkCard} flex items-center gap-2 rounded-lg px-2.5 py-2 ring-1 ring-slate-200 hover:bg-slate-50 hover:ring-indigo-200`}>
                                        <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600">{label}</span>
                                        <span className="text-sm font-bold tabular-nums text-slate-900">{n}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                        <TrendArea data={d.daily} value="creators" label="creators" tick={(p) => dayLabel(p.day)} caption={`Creators enrolled, ${oneDay ? 'hour by hour, today' : `day by day, over the last ${d.days} days`}`} />
                    </div>
                </section>

                <section className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white lg:col-span-4" aria-labelledby="d-waiting">
                    <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-indigo-500/25 blur-3xl" />
                    <div className="relative">
                        <Eyebrow icon={BellRing} className={waiting ? 'text-amber-300' : 'text-slate-400'}><span id="d-waiting">Waiting on you</span></Eyebrow>
                        <p className="mt-2 flex items-baseline gap-2">
                            <span className="text-5xl font-bold tracking-tight tabular-nums">{waiting}</span>
                            <span className="text-sm text-slate-400">{waiting ? 'to check and decide' : 'all clear'}</span>
                        </p>
                        <div className="mt-4 -mx-1 space-y-0.5">
                            <QueueRow to="/influencers/applications?tab=pending" icon={ClipboardCheck} label="Applications" q={d.queues.applications} />
                            <QueueRow to="/influencers/quotes?tab=quote_review" icon={FileSignature} label="Quotes" q={d.queues.quotes} />
                            <QueueRow to="/influencers/scripts?tab=script_review" icon={ScrollText} label="Scripts" q={d.queues.scripts} />
                            <QueueRow to="/influencers/videos?tab=video_review" icon={Film} label="Videos to verify" q={d.queues.videos} />
                        </div>
                    </div>
                </section>
            </div>

            {/* Videos */}
            <section className={panel} aria-labelledby="d-videos">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <Eyebrow icon={Clapperboard}><span id="d-videos">Videos</span></Eyebrow>
                    <Link to="/influencers/videos" className="text-xs font-semibold text-indigo-700 hover:underline">Open video verify</Link>
                </div>
                <div className="flex flex-col divide-y divide-slate-100 sm:flex-row sm:divide-x sm:divide-y-0">
                    <VideoStat to="/influencers/videos?tab=recording" icon={Hourglass} tone="bg-indigo-50 text-indigo-600" label="Pending" value={d.videos.pending} text="Creators are recording, or fixing what was sent back" />
                    <VideoStat to="/influencers/videos?tab=video_review" icon={ScanSearch} tone="bg-amber-50 text-amber-600" label="To review" value={d.videos.toReview} text="Published links sent in, waiting for you to verify" alert={d.videos.toReview > 0} />
                    <VideoStat to="/influencers/videos?tab=payment_pending,paid" icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" label="Completed" value={d.videos.completed} text={`Verified and rated · ${inr(m.unpaid.amount + m.paid.amount)} earned by creators`} />
                </div>
                <div className="border-t border-slate-100 p-5 sm:p-6">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">Every quote, by the step it is at</p>
                        <Legend items={[{ label: 'Your move', color: '#fbbf24' }, { label: 'With the creator', color: '#6366f1' }, { label: 'Done', color: '#10b981' }]} />
                    </div>
                    <Pipeline stages={d.stages} />
                </div>
            </section>

            {/* Reminders · payments */}
            <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12">
                <section className={`${panel} overflow-hidden lg:col-span-7`} aria-labelledby="d-reminders">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                        <Eyebrow icon={BellRing}><span id="d-reminders">Reminders</span></Eyebrow>
                        {reminders.length > 0 && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{reminders.length}</span>}
                    </div>
                    <div className="max-h-[30rem] overflow-y-auto border-t border-slate-100 custom-scrollbar"><Reminders items={reminders} /></div>
                </section>

                <section className={`${panel} p-5 sm:p-6 lg:col-span-5`} aria-labelledby="d-money">
                    <Eyebrow icon={Wallet}><span id="d-money">Payments</span></Eyebrow>
                    <Link to="/influencers/videos?tab=payment_pending" className={`${linkCard} -mx-2 mt-1 flex items-end justify-between gap-3 rounded-xl p-2 hover:bg-slate-50`}>
                        <span>
                            <span className="block text-4xl font-bold tracking-tight tabular-nums text-slate-900">{inr(m.unpaid.amount)}</span>
                            <span className="mt-1 block text-sm text-slate-500">not paid yet, on {plural(m.unpaid.count, 'verified video')}</span>
                        </span>
                        <Go className="mb-1" />
                    </Link>
                    <div className="mt-4"><SplitBar caption="Paid, not paid yet and overdue amounts" parts={[{ label: 'Paid', value: m.paid.amount, className: 'bg-emerald-500' }, { label: 'Not paid yet', value: notDue, className: 'bg-amber-400' }, { label: 'Overdue', value: m.overdue.amount, className: 'bg-rose-500' }]} /></div>
                    <ul className="mt-3 divide-y divide-slate-100 text-sm">
                        {[
                            ['Paid', m.paid, 'bg-emerald-500', '/influencers/videos?tab=paid', `${inr(m.paidRange.amount)} ${inPeriod}`],
                            ['Not paid yet', { count: m.unpaid.count - m.overdue.count, amount: notDue }, 'bg-amber-400', '/influencers/videos?tab=payment_pending', 'inside the 30 days after verifying'],
                            ['Overdue', m.overdue, 'bg-rose-500', '/influencers/videos?tab=payment_pending', 'verified more than 30 days ago']
                        ].map(([label, v, dot, to, note]) => (
                            <li key={label}>
                                <Link to={to} className={`${linkCard} -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2.5 hover:bg-slate-50`}>
                                    <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${dot}`} />
                                    <span className="min-w-0 flex-1"><span className="font-medium text-slate-700">{label}</span> <span className="text-xs text-slate-400">· {v.count} · {note}</span></span>
                                    <span className={`font-bold tabular-nums ${label === 'Overdue' && v.amount ? 'text-rose-600' : 'text-slate-900'}`}>{inr(v.amount)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-5 border-t border-slate-100 pt-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-800">Last 6 months</p>
                            <Legend items={[{ label: 'Verified (owed)', color: SERIES[0] }, { label: 'Paid', color: SERIES[1] }]} />
                        </div>
                        <Bars grouped height={132} data={m.months} tick={(p, long) => monthLabel(p.month, long)} format={(n) => (n >= 1000 ? `₹${compact(n)}` : `₹${Math.round(n)}`)}
                            series={[{ key: 'owed', label: 'Verified (owed)', color: SERIES[0] }, { key: 'paid', label: 'Paid', color: SERIES[1] }]} caption="Amount verified and amount paid, per month, for the last six months" />
                    </div>
                </section>
            </div>

            {/* What came in · where it is published */}
            <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12">
                <section className={`${panel} p-5 sm:p-6 lg:col-span-8`} aria-labelledby="d-work">
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <Eyebrow icon={TrendingUp}><span id="d-work">Campaign work</span></Eyebrow>
                            <p className="mt-1 text-sm text-slate-500">What creators sent in and what was verified, per {oneDay ? 'hour' : d.days > 31 ? 'week' : 'day'}.</p>
                        </div>
                        <Legend items={work} />
                    </div>
                    {anyWork
                        ? <Bars data={periods} series={work} tick={periodTick} caption={`Quotes, scripts and videos sent, and videos verified, ${inPeriod}`} />
                        : <p className="flex h-44 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-500">No quotes, scripts or videos {inPeriod}.</p>}
                </section>

                <section className={`${panel} p-5 sm:p-6 lg:col-span-4`} aria-labelledby="d-platforms">
                    <Eyebrow icon={Film}><span id="d-platforms">Where they publish</span></Eyebrow>
                    <p className="mt-1 text-sm text-slate-500">Platforms across every quote.</p>
                    {d.platforms.length ? (
                        <ul className="mt-4 space-y-3">
                            {d.platforms.map((p) => (
                                <li key={p.key}>
                                    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{PLATFORM[p.key] || p.key}</span><span className="font-bold tabular-nums text-slate-900">{p.n}</span></div>
                                    <div className="mt-1.5 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(p.n / platformMax) * 100}%` }} /></div>
                                </li>
                            ))}
                        </ul>
                    ) : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No quotes yet.</p>}
                </section>
            </div>

            {/* Top creators · who has been in the portal */}
            <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12">
                <section className={`${panel} overflow-hidden lg:col-span-5`} aria-labelledby="d-top">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                        <Eyebrow icon={Sparkles}><span id="d-top">Top creators</span></Eyebrow>
                        <Link to="/influencers/creators" className="text-xs font-semibold text-indigo-700 hover:underline">All creators</Link>
                    </div>
                    {d.top.length ? (
                        <ol className="divide-y divide-slate-100 border-t border-slate-100">
                            {d.top.map((t, i) => (
                                <li key={t._id}>
                                    <Link to={`/influencers/creators/${t._id}`} className={`${linkCard} flex items-center gap-3 px-5 py-3 hover:bg-slate-50 sm:px-6`}>
                                        <span className="w-4 text-xs font-bold tabular-nums text-slate-300">{i + 1}</span>
                                        <Avatar src={t.logo} name={t.channel || t.name} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-slate-900">{t.channel || t.name}</span>
                                            <span className="flex items-center gap-2 text-xs text-slate-500">{plural(t.videos, 'video')}{t.views ? ` · ${compact(t.views)} views` : ''}{t.stars ? <Stars value={Math.round(t.stars)} size={11} /> : null}</span>
                                        </span>
                                        <span className="text-sm font-bold tabular-nums text-slate-900">{inr(t.earned)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ol>
                    ) : <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">Creators appear here once a video of theirs is verified.</p>}
                </section>

                <section className={`${panel} overflow-hidden lg:col-span-7`} aria-labelledby="d-activity">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                        <div className="min-w-0">
                            <Eyebrow icon={History}><span id="d-activity">In the portal</span></Eyebrow>
                            <p className="mt-1 text-sm text-slate-500">{plural(c.activeRange, 'creator')} used the portal {inPeriod}{tracked ? ` · tracked since ${shortDate(d.trackingSince)}` : ''}.</p>
                        </div>
                        <Link to="/influencers/activity" className={`${linkCard} inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50`}>Activity log <ArrowRight size={13} /></Link>
                    </div>
                    {d.recent.length ? (
                        <>
                            <div className="border-t border-slate-100 px-5 pt-4 sm:px-6">
                                <Bars height={84} data={periods} series={[{ key: 'signins', label: 'Sign-ins', color: SERIES[0] }]} tick={periodTick} caption={`Sign-ins to the creator portal ${inPeriod}`} />
                            </div>
                            <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
                                {d.recent.slice(0, 5).map((r) => <li key={r._id}><ActivityLine r={r} date /></li>)}
                            </ul>
                        </>
                    ) : (
                        <div className="border-t border-slate-100 px-6 py-10 text-center">
                            <p className="font-semibold text-slate-800">No activity recorded yet</p>
                            <p className="mt-1 text-sm text-slate-500">Sign-ins and everything creators do in their portal appear here from now on.</p>
                        </div>
                    )}
                </section>
            </div>

            <p className="flex items-center justify-end gap-1.5 text-xs text-slate-400">{loading && <Loader2 size={12} className="animate-spin" />} Updated {new Date(d.generatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>
        </div>
    );
}
