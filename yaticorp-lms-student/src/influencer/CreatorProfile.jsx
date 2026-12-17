/**
 * The studio's Profile page (2026-12-12): the creator's big ID card with their numbers, their quotes beside it, and a
 * small "Edit profile" button that opens the profile form (ProfileSetup in InfluencerPortal.jsx).
 *
 *   quotes, summary — from GET /influencer/quotes (InfluencerStudio loads them)
 *   stageOf(q)      — [label, tone] for a quote's stage, tone one of act | wait | done | stop
 */
import { ArrowRight, FileSignature, Package, PenLine, Star } from 'lucide-react';
import CreatorIdCard from './CreatorIdCard';
import { priceLine, when } from './quoteShared';

const TONE = {
    act: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    wait: 'bg-amber-50 text-amber-700 ring-amber-200',
    done: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    stop: 'bg-slate-100 text-slate-600 ring-slate-200'
};
const DONE = ['payment_pending', 'paid'];

export default function CreatorProfile({ me, quotes = [], summary, loading, stageOf, onEdit, onOpenQuote, onAllQuotes, onBrowse }) {
    const s = summary || {};
    const verified = quotes.filter((q) => DONE.includes(q.stage)).length;
    const counts = [
        ['Sent', s.total ?? quotes.length],
        ['In progress', s.active ?? quotes.filter((q) => ['act', 'wait'].includes(stageOf(q)?.[1])).length],
        ['Completed', verified]
    ];
    const stats = [
        ['Quotes', loading ? '—' : String(s.total ?? quotes.length)],
        ['Verified videos', loading ? '—' : String(verified)],
        ['Rating', s.avgStars ? <span key="r" className="inline-flex items-center gap-1">{s.avgStars}<Star size={16} className="fill-amber-300 text-amber-300" /></span> : '—']
    ];
    const recent = quotes.slice(0, 5);

    return (
        <div>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-[0.22em] text-indigo-600 uppercase">Profile</p>
                    <h1 className="mt-2 text-[28px] leading-tight font-semibold tracking-tight text-slate-900 sm:text-[32px]">Your creator card</h1>
                    <p className="mt-1.5 max-w-xl text-[15px] text-slate-500">How you appear to our team and on every quote you send.</p>
                </div>
                <button type="button" onClick={onEdit}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40">
                    <PenLine size={15} /> Edit profile
                </button>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start">
                <CreatorIdCard me={me} large stats={stats} />

                <section aria-labelledby="my-quotes-title" className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <h2 id="my-quotes-title" className="text-base font-semibold text-slate-900">Your quotes</h2>
                        {quotes.length > 0 && (
                            <button type="button" onClick={onAllQuotes} className="inline-flex items-center gap-1 rounded-lg text-sm font-semibold text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
                                View all <ArrowRight size={14} />
                            </button>
                        )}
                    </div>
                    <dl className="mt-4 grid grid-cols-3 gap-2">
                        {counts.map(([k, v]) => (
                            <div key={k} className="rounded-2xl bg-slate-50 px-3 py-2.5">
                                <dt className="truncate text-xs text-slate-500">{k}</dt>
                                <dd className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">{loading ? '—' : v}</dd>
                            </div>
                        ))}
                    </dl>

                    {!loading && recent.length === 0 ? (
                        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 p-6 text-center">
                            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><FileSignature size={20} /></span>
                            <p className="mt-3 text-sm font-semibold text-slate-900">No quotes yet</p>
                            <p className="mt-1 text-sm text-slate-500">Pick a product and send your first quote.</p>
                            <button type="button" onClick={onBrowse} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50">
                                <Package size={15} /> Browse products
                            </button>
                        </div>
                    ) : (
                        <ul className="mt-5 divide-y divide-slate-100">
                            {recent.map((q) => {
                                const [label, tone] = stageOf(q) || ['', 'stop'];
                                return (
                                    <li key={q._id}>
                                        <button type="button" onClick={() => onOpenQuote(q._id)}
                                            className="group flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-slate-900">{q.productName || 'Product'}</span>
                                                <span className="block truncate text-xs text-slate-500">{q.pricing ? priceLine(q.pricing) : ''}{q.createdAt ? ` · ${when(q.createdAt)}` : ''}</span>
                                            </span>
                                            {label && <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${TONE[tone] || TONE.stop}`}>{label}</span>}
                                            <ArrowRight size={15} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}
