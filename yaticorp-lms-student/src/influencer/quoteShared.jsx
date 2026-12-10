/**
 * A copy of yaticorp-lms-admin/src/pages/influencers/quoteShared.jsx (2026-11-25), so both sides show the same quote. Shared by the campaign pages: stages, money and the standard quote document
 * (the influencer's name and logo as letterhead, the price terms and their signature).
 */
import React from 'react';

// The delivery date: as agreed, else the signing (or quote) date plus the timeline; '—' when neither is known.
const expectedBy = (q) => {
    const start = q.signature?.signedAt || q.createdAt;
    const at = q.deliverBy ? new Date(q.deliverBy) : start ? new Date(new Date(start).getTime() + (Number(q.timelineDays) || 0) * 864e5) : null;
    return at && !Number.isNaN(at.getTime()) ? at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
};

export const STAGE = {
    quote_review: ['Quote to review', 'bg-amber-50 text-amber-700 ring-amber-200'],
    quote_changes: ['Quote: changes asked', 'bg-orange-50 text-orange-700 ring-orange-200'],
    declined: ['Declined', 'bg-indigo-50 text-indigo-700 ring-indigo-200'],
    scripting: ['Writing script', 'bg-sky-50 text-sky-700 ring-sky-200'],
    script_review: ['Script to review', 'bg-amber-50 text-amber-700 ring-amber-200'],
    script_changes: ['Script: changes asked', 'bg-orange-50 text-orange-700 ring-orange-200'],
    recording: ['Recording', 'bg-violet-50 text-violet-700 ring-violet-200'],
    video_review: ['Video to verify', 'bg-amber-50 text-amber-700 ring-amber-200'],
    video_changes: ['Video: sent back', 'bg-orange-50 text-orange-700 ring-orange-200'],
    payment_pending: ['Payment pending', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    paid: ['Paid', 'bg-emerald-600 text-white ring-emerald-600']
};
export const StageBadge = ({ stage }) => {
    const [label, cls] = STAGE[stage] || [stage, 'bg-slate-100 text-slate-600 ring-slate-200'];
    return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{label}</span>;
};

export const PLATFORM = {
    instagram_reel: 'Instagram Reel', instagram_post: 'Instagram post', youtube_short: 'YouTube Short',
    youtube_video: 'YouTube video', facebook: 'Facebook video', linkedin: 'LinkedIn post'
};
/** Every platform a quote covers (older quotes carry just `platform`). */
export const platformsOf = (q) => (q?.platforms?.length ? q.platforms : q?.platform ? [q.platform] : []);
export const platformText = (q) => platformsOf(q).map((k) => PLATFORM[k] || k).join(' + ');
export const PRICING = { fixed: 'Fixed price', base_plus_views: 'Base price + views', per_views: 'Per views only' };

export const inr = (n) => (typeof n === 'number' && Number.isFinite(n) ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n) : '—');
export const compact = (n) => (typeof n === 'number' ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : '—');
export const when = (d, time = false) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }) : '—');

/** The quote's price terms as one line. */
export const priceLine = (p = {}) => {
    const per = `${inr(p.rate)} per ${Number(p.per || 1000).toLocaleString()} views`;
    const cap = p.viewCap > 0 ? ` (up to ${Number(p.viewCap).toLocaleString()} views)` : '';
    if (p.model === 'fixed') return `${inr(p.baseAmount)} fixed`;
    if (p.model === 'per_views') return `${per}${cap}`;
    return `${inr(p.baseAmount)} + ${per}${cap}`;
};
export const amountFor = (p = {}, views = 0) => {
    const v = Math.max(0, Number(views) || 0);
    const counted = p.viewCap > 0 ? Math.min(v, p.viewCap) : v;
    const byViews = p.per > 0 ? Math.floor(counted / p.per) * (p.rate || 0) : 0;
    if (p.model === 'fixed') return Math.round(p.baseAmount || 0);
    if (p.model === 'per_views') return Math.round(byViews);
    return Math.round((p.baseAmount || 0) + byViews);
};

/** The standard quote, as the influencer signed it. */
export function QuoteDocument({ q }) {
    const f = q.from || {};
    const p = q.pricing || {};
    const rows = [
        p.model !== 'per_views' && [p.model === 'fixed' ? 'Fixed fee' : 'Base fee', `${platformText(q)} for ${q.productName}`, inr(p.baseAmount)],
        p.model !== 'fixed' && ['Performance fee', `${inr(p.rate)} per ${Number(p.per).toLocaleString()} verified views${p.viewCap > 0 ? `, capped at ${Number(p.viewCap).toLocaleString()} views` : ''}`, 'On views']
    ].filter(Boolean);
    return (
        <article className="overflow-hidden rounded-2xl bg-white text-slate-800 ring-1 ring-slate-200 shadow-sm">
            <header className="flex items-start justify-between gap-4 border-b-4 border-slate-900 p-5 sm:p-6">
                <div className="flex min-w-0 items-center gap-3">
                    {f.logo ? <img src={f.logo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <span className="h-14 w-14 shrink-0 rounded-xl bg-slate-100" />}
                    <div className="min-w-0">
                        <p className="truncate text-lg font-bold tracking-tight text-slate-900">{f.channelName || f.name}</p>
                        <p className="truncate text-xs text-slate-500">{f.name} · {f.email} · {f.phone}</p>
                        <p className="truncate text-xs text-slate-500">{[f.city, f.state, f.country].filter(Boolean).join(', ')}</p>
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-slate-400">Quotation</p>
                    <p className="font-mono text-sm font-bold text-slate-900">{q.number}</p>
                    <p className="text-xs text-slate-500">{when(q.signature?.signedAt || q.createdAt)}{q.revision > 1 ? ` · v${q.revision}` : ''}</p>
                </div>
            </header>
            <div className="grid gap-4 p-5 text-sm sm:grid-cols-2 sm:p-6">
                <div><p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">To</p><p className="font-semibold">YATICORPX3</p><p className="text-xs text-slate-500">Influencer partnerships</p></div>
                <div className="sm:text-right"><p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Delivery</p><p className="font-semibold">{platformText(q)}</p><p className="text-xs text-slate-500">Expected by <b className="font-semibold text-slate-800">{expectedBy(q)}</b></p></div>
            </div>
            <div className="px-5 sm:px-6">
                <table className="w-full table-fixed text-sm">
                    <thead><tr className="border-y border-slate-200 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="w-[28%] py-2 font-bold">Item</th><th className="py-2 font-bold">Description</th><th className="w-[26%] py-2 text-right font-bold">Amount</th></tr></thead>
                    <tbody>
                        {rows.map(([a, b, c]) => <tr key={a} className="border-b border-slate-100 align-top"><td className="py-2.5 pr-3 font-semibold break-words">{a}</td><td className="py-2.5 pr-3 break-words text-slate-600">{b}</td><td className="py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">{c}</td></tr>)}
                    </tbody>
                </table>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 text-sm">
                    <span className="min-w-0 text-slate-500">{PRICING[p.model]}{p.estimatedViews ? ` · est. ${compact(p.estimatedViews)} views → ${inr(amountFor(p, p.estimatedViews))}` : ''}</span>
                    <span className="font-bold text-slate-900">{priceLine(p)}</span>
                </div>
            </div>
            <div className="space-y-3 border-t border-slate-100 p-5 text-sm sm:p-6">
                <div><p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Deliverables</p><p className="whitespace-pre-line text-slate-700">{q.deliverables}</p></div>
                {q.notes && <div><p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Notes</p><p className="whitespace-pre-line text-slate-700">{q.notes}</p></div>}
                <p className="text-xs text-slate-500">{p.model === 'fixed' ? '' : `Views are counted ${p.countAfterDays ?? 7} days after the published links are sent, across every platform in this quote. `}Payment follows verification. Prices in INR.</p>
            </div>
            <footer className="flex items-end justify-between gap-4 border-t border-dashed border-slate-200 p-5 sm:p-6">
                <div>
                    {q.signature?.image && <img src={q.signature.image} alt={`Signature of ${q.signature.name}`} className="h-14 w-auto max-w-[220px] object-contain" />}
                    <p className="mt-1 border-t border-slate-300 pt-1 text-sm font-semibold">{q.signature?.name}</p>
                    <p className="text-xs text-slate-500">Signed {when(q.signature?.signedAt, true)}</p>
                </div>
                <p className="text-right text-[11px] text-slate-400">Authorised signatory<br />{f.channelName || f.name}</p>
            </footer>
        </article>
    );
}

export const Stars = ({ value = 0, onChange, size = 22 }) => (
    <div className="flex gap-1" role={onChange ? 'radiogroup' : undefined} aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} role={onChange ? 'radio' : undefined} aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                className={`rounded transition ${onChange ? 'hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400' : 'cursor-default'}`}>
                <svg width={size} height={size} viewBox="0 0 24 24" fill={n <= value ? '#f59e0b' : 'none'} stroke={n <= value ? '#f59e0b' : '#cbd5e1'} strokeWidth="1.8"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" strokeLinejoin="round" /></svg>
            </button>
        ))}
    </div>
);
