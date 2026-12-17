/**
 * The creator studio's Overview (2026-12-12): a greeting hero with their ID card, earnings with a paid/pending split
 * and the last six months, what their open quotes could pay, each open campaign on its Quote → Paid track, and
 * products to promote. Every row opens the quote or product it names.
 *
 *   stages — quote stage → [label, tone] (MINE in InfluencerStudio), tones — tone → classes
 */
import { ArrowRight, BadgeCheck, CalendarDays, FileSignature, Package, Sparkles, Star, TrendingUp, Wallet } from 'lucide-react';
import CreatorIdCard from './CreatorIdCard';
import StudioAnalytics from './StudioAnalytics';
import { inr } from './quoteShared';

const TRACK = ['Quote', 'Script', 'Record', 'Verify', 'Paid'];
const STEP = { quote_review: 0, quote_changes: 0, scripting: 1, script_review: 1, script_changes: 1, recording: 2, video_review: 3, video_changes: 3, payment_pending: 4, paid: 5 };
const CLOSED = ['declined', 'payment_pending', 'paid'];
const payDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_24px_-12px_rgba(79,70,229,.7)] transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50';
// Hero buttons share one row on phones: tighter padding, never wrapping.
const heroBtn = 'min-w-0 whitespace-nowrap px-3 sm:px-5 [&>svg]:shrink-0';
const btnQuiet = 'inline-flex items-center justify-center gap-2 rounded-xl bg-white/80 px-5 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-white focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40';

function Track({ stage }) {
    const at = STEP[stage] ?? 0;
    return (
        <ol className="flex items-center gap-1" aria-label={`Step ${Math.min(at + 1, 5)} of 5: ${TRACK[Math.min(at, 4)]}`}>
            {TRACK.map((t, i) => (
                <li key={t} className="flex flex-1 flex-col gap-1.5">
                    <span className={`h-1.5 rounded-full ${i < at ? 'bg-indigo-500' : i === at ? 'bg-gradient-to-r from-indigo-500 to-violet-400' : 'bg-slate-200'}`} />
                    <span className={`hidden text-[10px] font-semibold tracking-wide uppercase sm:block ${i <= at ? 'text-slate-600' : 'text-slate-300'}`}>{t}</span>
                </li>
            ))}
        </ol>
    );
}

export default function StudioOverview({ me, greeting, quotes, summary, products, loading, todo, earnedRows, quoteFor, stages, tones, onOpenQuote, onGo, onSeeEarnings, onPayout, onProduct }) {
    const s = summary || {};
    const first = me.name?.split(' ')[0] || 'there';
    const open = quotes.filter((q) => !CLOSED.includes(q.stage)).sort((a, b) => (stages[a.stage]?.[1] === 'act' ? 0 : 1) - (stages[b.stage]?.[1] === 'act' ? 0 : 1));
    const paidShare = s.earned > 0 ? Math.round(((s.paid || 0) / s.earned) * 100) : 0;
    const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    const status = loading ? 'Loading your studio…'
        : todo.length ? `${todo.length} ${todo.length === 1 ? 'step is' : 'steps are'} waiting on you.`
            : open.length ? `${open.length} ${open.length === 1 ? 'campaign is' : 'campaigns are'} moving with our team. We'll tell you when it's your turn.`
                : 'Pick a product, set your price and send your first quote.';

    return (
        <div className="space-y-6">
            {/* Hero: greeting, the next move, their numbers, their card. */}
            <section className="relative isolate overflow-hidden rounded-[32px] bg-[#fbfaff] ring-1 ring-slate-200/80">
                <div aria-hidden className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(60% 70% at 0% 0%, rgba(224,231,255,.9), transparent 60%), radial-gradient(50% 60% at 100% 100%, rgba(254,243,199,.7), transparent 60%), radial-gradient(40% 50% at 80% 10%, rgba(237,233,254,.9), transparent 60%)' }} />
                <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.35] [background-image:radial-gradient(rgba(99,102,241,.25)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(90deg,#000,transparent_70%)]" />
                <div className="grid grid-cols-1 gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-center lg:gap-10 lg:p-10">
                    <div className="min-w-0">
                        <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200"><CalendarDays size={13} /> {today}</p>
                        <h1 className="mt-4 text-[30px] leading-[1.1] font-semibold tracking-tight text-slate-900 sm:text-[38px]">{greeting}, {first}.</h1>
                        <p className="mt-2 flex min-w-0 items-center gap-1.5 text-sm font-medium text-slate-600">
                            <BadgeCheck size={16} className="shrink-0 text-emerald-500" />
                            <span className="truncate">{me.profile?.channelName || me.name}</span>
                            <span className="hidden shrink-0 text-slate-400 sm:inline">· Approved creator partner</span>
                        </p>
                        <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-slate-600">{status}</p>
                        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
                            {todo.length > 0
                                ? <button type="button" onClick={() => onOpenQuote(todo[0]._id)} className={`${btnPrimary} ${heroBtn}`} title={stages[todo[0].stage][0]}><span className="truncate">{stages[todo[0].stage][0]}</span> <ArrowRight size={16} /></button>
                                : <button type="button" onClick={() => onGo('products')} className={`${btnPrimary} ${heroBtn}`}><FileSignature size={16} className="shrink-0" /> Send a quote</button>}
                            <button type="button" onClick={() => onGo(todo.length ? 'products' : 'quotes')} className={`${btnQuiet} ${heroBtn}`}>
                                {todo.length ? <><Package size={16} /> Browse products</> : <><FileSignature size={16} /> My quotes</>}
                            </button>
                        </div>
                        <dl className="mt-8 grid max-w-xl grid-cols-3 divide-x divide-slate-200 rounded-2xl bg-white/70 py-4 ring-1 ring-slate-200/80">
                            {[
                                ['Earned', s.earned, 'text-slate-900', ''],
                                ['Pending', s.pending, 'text-amber-600', '15–30 days'],
                                ['Paid', s.paid, 'text-emerald-600', '']
                            ].map(([k, v, c, hint]) => (
                                <div key={k} className="flex min-w-0 flex-col-reverse px-4">
                                    <dt className="mt-0.5 truncate text-xs text-slate-500">{k}{hint && <span className="hidden text-slate-400 sm:inline"> · {hint}</span>}</dt>
                                    <dd className={`truncate text-lg font-semibold tabular-nums sm:text-2xl ${c}`}>{loading ? '—' : inr(v || 0)}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    <div className="mx-auto w-full max-w-[420px] lg:rotate-[-1.5deg]"><CreatorIdCard me={me} /></div>
                </div>
            </section>

            {!loading && <>
                {!me.payoutDetails?.method && (s.pending > 0 || s.earned > 0) && (
                    <button type="button" onClick={onPayout} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900 transition hover:bg-amber-100">
                        <span className="flex items-center gap-3"><Wallet size={18} className="shrink-0" /><span><b>Add your UPI or bank details</b> so we can pay you.</span></span><ArrowRight size={16} className="shrink-0" />
                    </button>
                )}

                <StudioAnalytics me={me} quotes={quotes} aside={(
                    <div className="flex flex-col gap-4">
                        <div className="relative isolate flex-1 overflow-hidden rounded-3xl bg-[#1e1b4b] p-5 text-white sm:p-6">
                            <span aria-hidden className="absolute -top-16 -right-16 -z-10 h-48 w-48 rounded-full bg-violet-500/40 blur-3xl" />
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15"><TrendingUp size={17} /></span>
                            <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-violet-200/80 uppercase">Could earn next</p>
                            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{inr(s.pipeline || 0)}</p>
                            <p className="mt-1.5 text-xs leading-relaxed text-violet-100/70">What your open quotes pay at their estimated views.</p>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
                                <Star size={17} className="fill-amber-300 text-amber-400" />
                                <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{s.avgStars ?? '—'}</p>
                                <p className="text-xs text-slate-500">Avg. rating</p>
                            </div>
                            <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
                                <FileSignature size={17} className="text-indigo-500" />
                                <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{s.total ?? quotes.length}</p>
                                <p className="text-xs text-slate-500">Quotes sent</p>
                            </div>
                        </div>
                    </div>
                )} />

                {/* Payouts: the paid / pending split and the latest ones. */}
                {earnedRows.length > 0 && (
                    <section aria-labelledby="ov-earn" className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="ov-earn" className="text-base font-semibold text-slate-900">Payouts</h2>
                            <button type="button" onClick={onSeeEarnings} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">See all <ArrowRight size={14} /></button>
                        </div>
                        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                            <div>
                                <p className="text-[30px] leading-none font-semibold tracking-tight text-slate-900 tabular-nums">{inr(s.earned || 0)}</p>
                                <p className="mt-1.5 text-xs text-slate-500">earned from {earnedRows.length} verified {earnedRows.length === 1 ? 'video' : 'videos'}</p>
                                <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${paidShare}% paid, the rest pending`}>
                                    {paidShare > 0 && <span className="h-full rounded-full bg-emerald-500" style={{ width: `${paidShare}%` }} />}
                                    {paidShare < 100 && <span className="h-full flex-1 rounded-full bg-amber-300" />}
                                </div>
                                <div className="mt-2 flex justify-between text-xs text-slate-600">
                                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Paid {inr(s.paid || 0)}</span>
                                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-300" /> Pending {inr(s.pending || 0)}</span>
                                </div>
                            </div>
                            <ul className="divide-y divide-slate-100">
                                {earnedRows.slice(0, 4).map((q) => (
                                    <li key={q._id}><button type="button" onClick={() => onOpenQuote(q._id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${q.stage === 'paid' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}><Wallet size={16} /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-slate-900">{q.productName}</span>
                                            <span className={`block text-[11px] font-semibold ${q.stage === 'paid' ? 'text-emerald-600' : 'text-amber-600'}`}>{q.stage === 'paid' ? `Paid${q.payout?.paidAt ? ` · ${payDate(q.payout.paidAt)}` : ''}` : 'Pending'}</span>
                                        </span>
                                        <span className="shrink-0 font-semibold text-slate-900 tabular-nums">{inr(q.payout?.amount)}</span>
                                    </button></li>
                                ))}
                            </ul>
                        </div>
                    </section>
                )}

                {/* Every open campaign on its track. */}
                {open.length > 0 && (
                    <section aria-labelledby="ov-camp" className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="ov-camp" className="text-base font-semibold text-slate-900">Active campaigns <span className="font-normal text-slate-400">· {open.length}</span></h2>
                            <button type="button" onClick={() => onGo('quotes')} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">My quotes <ArrowRight size={14} /></button>
                        </div>
                        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                            {open.slice(0, 6).map((q) => {
                                const [label, tone] = stages[q.stage] || ['', 'wait'];
                                return (
                                    <li key={q._id}>
                                        <button type="button" onClick={() => onOpenQuote(q._id)}
                                            className={`group flex w-full flex-col gap-4 rounded-2xl p-4 text-left ring-1 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40 ${tone === 'act' ? 'bg-indigo-50/50 ring-indigo-200 hover:bg-indigo-50' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
                                            <span className="flex w-full items-start gap-3">
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-semibold text-slate-900">{q.productName || 'Product'}</span>
                                                    <span className="mt-1 inline-flex"><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tones[tone] || ''}`}>{label}</span></span>
                                                </span>
                                                <ArrowRight size={16} className="mt-0.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                                            </span>
                                            <Track stage={q.stage} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                {/* Products to promote. */}
                {products.length > 0 && (
                    <section aria-labelledby="ov-prod">
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h2 id="ov-prod" className="flex items-center gap-2 text-base font-semibold text-slate-900"><Sparkles size={16} className="text-violet-500" /> Products to promote</h2>
                            <button type="button" onClick={() => onGo('products')} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">All products <ArrowRight size={14} /></button>
                        </div>
                        <ul className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
                            {products.slice(0, 4).map((p) => {
                                const oq = quoteFor[p._id];
                                const [label, tone] = oq ? stages[oq.stage] || [] : [];
                                return (
                                    <li key={p._id} className="w-[72%] shrink-0 snap-start sm:w-auto">
                                        <button type="button" onClick={() => onProduct(p)} className="group block w-full overflow-hidden rounded-3xl bg-white text-left ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-32px_rgba(30,27,75,.5)] focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50">
                                            <span className="relative block aspect-[16/10] overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-amber-50">
                                                {p.cover ? <img src={p.cover} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /> : <span className="flex h-full items-center justify-center text-indigo-300"><Package size={30} /></span>}
                                                {oq && <span className={`absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${tones[tone] || ''}`}>{label}</span>}
                                            </span>
                                            <span className="block p-4">
                                                <span className="block truncate text-sm font-semibold text-slate-900">{p.name}</span>
                                                <span className="mt-0.5 block truncate text-xs text-slate-500">{p.tagline || p.category || 'Open to read the brief'}</span>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}
            </>}
        </div>
    );
}
