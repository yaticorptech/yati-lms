/**
 * The studio's analytics (2026-12-12), from what the overview already loads (quotes, earnings, channels):
 *   Trend        — earnings, quotes sent or verified views by month (3 / 6 / 12 months), with the change on the
 *                  period before; hover, touch or arrow keys show each month.
 *   Audience mix — followers per platform (from the last channel check).
 *   Funnel       — how far their quotes got: sent → script → recording → video sent → verified → paid.
 *   Views        — verified views against the estimate, per finished campaign.
 * One series per chart, one axis. Platform colours keep a fixed order (YouTube, LinkedIn, Instagram, Facebook) so the
 * two blues never sit side by side, and every bar is named and labelled, never colour alone.
 */
import { useMemo, useState } from 'react';
import { Eye, Filter, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { SocialGlyph } from './CreatorPass';
import { inr, compact } from './quoteShared';

const INK = '#4f46e5';
const PLATFORM_ORDER = ['youtube', 'linkedin', 'instagram', 'facebook'];
const PLATFORM = {
    youtube: ['YouTube', '#ff0033'], linkedin: ['LinkedIn', '#0a66c2'], instagram: ['Instagram', '#d62976'], facebook: ['Facebook', '#1877f2']
};
const EARNED = ['payment_pending', 'paid'];
const STEP = { quote_review: 0, quote_changes: 0, declined: 0, scripting: 1, script_review: 1, script_changes: 1, recording: 2, video_review: 3, video_changes: 3, payment_pending: 4, paid: 5 };
const FUNNEL = ['Quotes sent', 'Script', 'Recording', 'Video sent', 'Verified', 'Paid'];
const METRICS = {
    earnings: { label: 'Earnings', fmt: (n) => inr(n), axis: (n) => (n >= 1000 ? `₹${compact(n)}` : `₹${n}`), empty: 'No earnings in this period yet.' },
    quotes: { label: 'Quotes', fmt: (n) => `${n} ${n === 1 ? 'quote' : 'quotes'}`, axis: (n) => String(n), empty: 'No quotes sent in this period yet.' },
    views: { label: 'Views', fmt: (n) => `${compact(n)} views`, axis: (n) => compact(n), empty: 'Verified views show here once a video is counted.' }
};

const Card = ({ title, icon: Icon, aside, children, className = '' }) => (
    <section className={`flex min-w-0 flex-col rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 ${className}`}>
        <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">{Icon && <Icon size={15} className="text-slate-400" />}{title}</h3>
            {aside}
        </div>
        {children}
    </section>
);

/** Round a chart's top up to a tidy number. */
const niceMax = (v) => {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
};

/** Month buckets, oldest first, for the last `n` months ending `offset` months ago. */
const monthsBack = (n, offset = 0) => {
    const now = new Date();
    return Array.from({ length: n }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - offset - (n - 1) + i, 1);
        return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('en-IN', { month: 'short' }), long: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), v: 0 };
    });
};
const keyOf = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}`; };
const pointsOf = (quotes, metric) => {
    const out = [];
    for (const q of quotes) {
        if (metric === 'quotes' && q.createdAt) out.push([q.createdAt, 1]);
        if (metric === 'earnings' && EARNED.includes(q.stage)) { const at = q.payout?.paidAt || q.payout?.at || q.updatedAt; if (at) out.push([at, q.payout?.amount || 0]); }
        if (metric === 'views' && typeof q.verifiedViews === 'number') { const at = q.viewsCountedAt || q.updatedAt; if (at) out.push([at, q.verifiedViews]); }
    }
    return out;
};
const fill = (buckets, points) => {
    const m = new Map(buckets.map((b) => [b.key, b]));
    for (const [at, v] of points) { const b = m.get(keyOf(at)); if (b) b.v += v; }
    return buckets;
};

function Trend({ quotes }) {
    const [metric, setMetric] = useState('earnings');
    const [range, setRange] = useState(6);
    const [at, setAt] = useState(null);
    const M = METRICS[metric];
    const { rows, total, change } = useMemo(() => {
        const pts = pointsOf(quotes, metric);
        const now = fill(monthsBack(range), pts);
        const before = fill(monthsBack(range, range), pts);
        const t = now.reduce((n, b) => n + b.v, 0);
        const p = before.reduce((n, b) => n + b.v, 0);
        return { rows: now, total: t, change: p > 0 ? Math.round(((t - p) / p) * 100) : null };
    }, [quotes, metric, range]);
    const top = niceMax(Math.max(...rows.map((r) => r.v)));
    const W = 600, H = 180;
    const x = (i) => (rows.length === 1 ? W / 2 : (i / (rows.length - 1)) * W);
    const y = (v) => H - (v / top) * H;
    const line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.v).toFixed(1)}`).join(' ');
    const area = `${line} L${W},${H} L0,${H} Z`;
    const empty = total === 0;
    const pick = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setAt(Math.max(0, Math.min(rows.length - 1, Math.round(((e.clientX - r.left) / r.width) * (rows.length - 1)))));
    };
    const key = (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); setAt((i) => Math.min(rows.length - 1, (i ?? -1) + 1)); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((i) => Math.max(0, (i ?? rows.length) - 1)); }
        if (e.key === 'Escape') setAt(null);
    };
    const shown = at != null ? rows[at] : null;
    const seg = (on) => `rounded-lg px-2.5 py-1 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800'}`;

    return (
        <Card title="Performance" icon={TrendingUp} className="lg:col-span-2"
            aside={(
                <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label="Time range">
                    {[3, 6, 12].map((n) => <button key={n} type="button" aria-pressed={range === n} onClick={() => { setRange(n); setAt(null); }} className={seg(range === n)}>{n}M</button>)}
                </div>
            )}>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label="Measure">
                    {Object.entries(METRICS).map(([k, m]) => <button key={k} type="button" aria-pressed={metric === k} onClick={() => { setMetric(k); setAt(null); }} className={seg(metric === k)}>{m.label}</button>)}
                </div>
                <div className="text-right">
                    <p className="text-2xl leading-none font-semibold tracking-tight text-slate-900 tabular-nums">{metric === 'earnings' ? inr(total) : metric === 'views' ? compact(total) : total}</p>
                    <p className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-500">
                        {change != null && <span className={`inline-flex items-center gap-0.5 font-semibold ${change >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{change >= 0 ? '+' : ''}{change}%</span>}
                        {change != null ? `vs previous ${range} months` : `last ${range} months`}
                    </p>
                </div>
            </div>

            <div className="mt-5 pl-10">
              <div className="relative h-44">
                {/* Grid and its labels: recessive. */}
                {[top, top / 2, 0].map((v, i) => (
                    <div key={i} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200" style={{ top: `${(i / 2) * 100}%` }}>
                        <span className="absolute -top-2 -left-10 w-8 text-right text-[10px] text-slate-400 tabular-nums">{M.axis(metric === 'quotes' ? Math.round(v) : v)}</span>
                    </div>
                ))}
                <div className="absolute inset-0 cursor-crosshair touch-none rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300" tabIndex={0}
                    role="img" aria-label={`${M.label} by month. Use the arrow keys to read each month.`}
                    onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
                    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                        <defs>
                            <linearGradient id="sa-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={INK} stopOpacity=".2" /><stop offset="1" stopColor={INK} stopOpacity="0" /></linearGradient>
                        </defs>
                        {!empty && <path d={area} fill="url(#sa-fill)" />}
                        <path d={line} fill="none" stroke={empty ? '#cbd5e1' : INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeDasharray={empty ? '4 4' : undefined} />
                    </svg>
                    {shown && (
                        <>
                            <span className="pointer-events-none absolute inset-y-0 w-px bg-slate-300" style={{ left: `${(x(at) / W) * 100}%` }} />
                            <span className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${(x(at) / W) * 100}%`, top: `${(y(shown.v) / H) * 100}%`, background: INK }} />
                            <span className={`pointer-events-none absolute top-1 z-10 rounded-xl bg-slate-900 px-3 py-2 text-xs whitespace-nowrap text-white shadow-lg ${at > rows.length / 2 ? '-translate-x-[calc(100%+10px)]' : 'translate-x-[10px]'}`} style={{ left: `${(x(at) / W) * 100}%` }}>
                                <span className="block text-slate-300">{shown.long}</span>
                                <span className="block font-semibold tabular-nums">{M.fmt(shown.v)}</span>
                            </span>
                        </>
                    )}
                    {empty && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-slate-400">{M.empty}</p>}
                </div>
              </div>
                <div className="mt-2 flex justify-between">
                    {rows.map((r, i) => <span key={r.key} className={`text-[10px] font-medium ${at === i ? 'text-slate-900' : 'text-slate-400'} ${range === 12 && i % 2 ? 'invisible sm:visible' : ''}`}>{r.label}</span>)}
                </div>
            </div>
            <table className="sr-only">
                <caption>{M.label} by month</caption>
                <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.long}</th><td>{M.fmt(r.v)}</td></tr>)}</tbody>
            </table>
        </Card>
    );
}

function AudienceMix({ me }) {
    const rows = PLATFORM_ORDER.map((k) => {
        const c = (me.channels || []).find((x) => x.platform === k);
        const linked = c || me.profile?.socials?.[k];
        return linked ? { k, n: typeof c?.followers === 'number' ? c.followers : null } : null;
    }).filter(Boolean);
    const total = rows.reduce((n, r) => n + (r.n || 0), 0);
    const max = Math.max(...rows.map((r) => r.n || 0), 1);
    return (
        <Card title="Audience mix" icon={Users}>
            <p className="mt-4 text-2xl leading-none font-semibold tracking-tight text-slate-900 tabular-nums">{total ? compact(total) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">total reach across verified channels</p>
            <ul className="mt-5 space-y-4">
                {rows.map(({ k, n }) => {
                    const [label, color] = PLATFORM[k];
                    const G = SocialGlyph[k];
                    return (
                        <li key={k} title={`${label}: ${n != null ? `${n.toLocaleString('en-IN')} followers` : 'not counted yet'}`}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex items-center gap-2 font-semibold text-slate-700">
                                    <span className="flex h-5 w-5 items-center justify-center rounded-md text-white" style={{ background: color }}><G width={11} height={11} /></span>{label}
                                </span>
                                <span className="font-semibold text-slate-900 tabular-nums">{n != null ? compact(n) : <span className="font-normal text-slate-400">Not counted</span>}</span>
                            </div>
                            <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                                {n > 0 && <div className="h-full rounded-full" style={{ width: `${Math.max(3, (n / max) * 100)}%`, background: color }} />}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {!rows.length && <p className="mt-6 text-sm text-slate-400">Link a channel in your profile to see your reach.</p>}
            {rows.some((r) => r.n == null) && <p className="mt-auto pt-4 text-[11px] leading-relaxed text-slate-400">LinkedIn and Facebook don’t allow automatic counts; our team checks them by hand.</p>}
        </Card>
    );
}

function Funnel({ quotes }) {
    const reached = FUNNEL.map((_, i) => quotes.filter((q) => (STEP[q.stage] ?? 0) >= i && !(q.stage === 'declined' && i > 0)).length);
    const top = Math.max(reached[0], 1);
    return (
        <Card title="Campaign funnel" icon={Filter} aside={<span className="text-[11px] font-medium text-slate-400">All time</span>}>
            <ul className="mt-5 space-y-2.5">
                {FUNNEL.map((label, i) => (
                    <li key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs" title={`${label}: ${reached[i]}`}>
                        <span className="truncate font-medium text-slate-600">{label}</span>
                        <span className="h-5 rounded-md bg-slate-100">
                            {reached[i] > 0 && <span className="block h-full rounded-md" style={{ width: `${(reached[i] / top) * 100}%`, background: INK, opacity: 1 - i * 0.11 }} />}
                        </span>
                        <span className="text-right font-semibold text-slate-900 tabular-nums">{reached[i]}</span>
                    </li>
                ))}
            </ul>
            <p className="mt-auto pt-4 text-[11px] text-slate-400">{reached[0] ? `${Math.round((reached[5] / reached[0]) * 100)}% of your quotes have been paid.` : 'Each quote you send moves down these steps.'}</p>
        </Card>
    );
}

function ViewsDelivered({ quotes }) {
    const done = quotes.filter((q) => typeof q.verifiedViews === 'number');
    const est = done.reduce((n, q) => n + (q.pricing?.estimatedViews || 0), 0);
    const got = done.reduce((n, q) => n + q.verifiedViews, 0);
    const rate = est > 0 ? Math.round((got / est) * 100) : null;
    const rows = done.slice(0, 4);
    const max = Math.max(...rows.map((q) => Math.max(q.verifiedViews, q.pricing?.estimatedViews || 0)), 1);
    return (
        <Card title="Views delivered" icon={Eye}>
            <p className="mt-4 text-2xl leading-none font-semibold tracking-tight text-slate-900 tabular-nums">{done.length ? compact(got) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">{rate != null ? <><b className={rate >= 100 ? 'text-emerald-600' : 'text-slate-700'}>{rate}%</b> of the views you estimated</> : 'verified views across campaigns'}</p>
            {rows.length ? (
                <ul className="mt-5 space-y-3.5">
                    {rows.map((q) => {
                        const e = q.pricing?.estimatedViews || 0;
                        return (
                            <li key={q._id} title={`${q.productName}: ${q.verifiedViews.toLocaleString('en-IN')} verified of ${e.toLocaleString('en-IN')} estimated`}>
                                <div className="flex justify-between gap-2 text-xs"><span className="truncate font-medium text-slate-700">{q.productName}</span><span className="shrink-0 font-semibold text-slate-900 tabular-nums">{compact(q.verifiedViews)}</span></div>
                                <div className="relative mt-1.5 h-2 rounded-full bg-slate-100">
                                    <div className="h-full rounded-full" style={{ width: `${(q.verifiedViews / max) * 100}%`, background: INK }} />
                                    {e > 0 && <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-slate-900" style={{ left: `calc(${(e / max) * 100}% - 1px)` }} />}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : <p className="mt-6 text-sm text-slate-400">Your verified views show here after your first video is counted.</p>}
            {rows.length > 0 && <p className="mt-auto flex items-center gap-1.5 pt-4 text-[11px] text-slate-400"><span className="h-3 w-0.5 rounded-full bg-slate-900" /> marks the views you estimated</p>}
        </Card>
    );
}

export default function StudioAnalytics({ me, quotes, aside }) {
    return (
        <section aria-labelledby="sa-title" className="space-y-4">
            <h2 id="sa-title" className="text-base font-semibold text-slate-900">Analytics</h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Trend quotes={quotes} />
                {aside}
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <AudienceMix me={me} />
                <Funnel quotes={quotes} />
                <ViewsDelivered quotes={quotes} />
            </div>
        </section>
    );
}
