/**
 * Admin → Influencers → Quotes / Script approval / Video verify (2026-11-25). One board, three desks:
 *   quotes  — read the signed quote, approve it, ask for changes or decline.
 *   scripts — read the script, approve it (recording starts) or send it back.
 *   videos  — open the published link, Retrieve details (views, title, description…), give stars and verify:
 *             the amount is worked out from the quote and the quote moves to payment pending.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, ExternalLink, PenLine, Save, FileSignature, Film, Loader2, Megaphone, RefreshCw, RotateCcw, ScanSearch, Search, ScrollText, X, XCircle, Eye, ThumbsUp, MessageCircle, CalendarDays, Clock, IndianRupee } from 'lucide-react';
import api from '../../utils/api';
import { QuoteDocument, StageBadge, Stars, PLATFORM, platformText, inr, compact, when, priceLine, amountFor } from './quoteShared';

const DESKS = {
    quotes: {
        title: 'Quotes', icon: FileSignature, text: 'Signed quotes from approved influencers. Approve one to let them write the script.',
        tabs: [['quote_review', 'To review'], ['quote_changes', 'Changes asked'], ['scripting,script_review,script_changes,recording,video_review,video_changes,payment_pending,paid', 'Approved'], ['declined', 'Declined'], ['', 'All']]
    },
    scripts: {
        title: 'Script approval', icon: ScrollText, text: 'Scripts for approved quotes. Approve one and the influencer can start recording.',
        tabs: [['script_review', 'To review'], ['script_changes', 'Sent back'], ['scripting', 'Not written yet'], ['recording,video_review,video_changes,payment_pending,paid', 'Approved']]
    },
    videos: {
        title: 'Video verify', icon: Film, text: 'Published videos. Retrieve the details, check them, give stars and verify.',
        tabs: [['video_review', 'To verify'], ['video_changes', 'Sent back'], ['recording', 'Recording'], ['payment_pending', 'To pay'], ['paid', 'Paid'], ['payment_pending,paid', 'All verified']]
    }
};

const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 focus:outline-none focus-visible:ring-4';
const Label = ({ children }) => <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">{children}</h3>;

function Decision({ d, label }) {
    if (!d) return null;
    const tone = d.action === 'approved' || d.action === 'verified' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : d.action === 'declined' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-orange-200 bg-orange-50 text-orange-800';
    return <div className={`rounded-xl border p-3 text-sm ${tone}`}><span className="font-semibold">{label} {d.action}{d.byName ? ` by ${d.byName}` : ''}</span> · {when(d.at, true)}{d.note ? <p className="mt-1">{d.note}</p> : null}</div>;
}

function ScriptView({ s, history = [] }) {
    if (!s) return <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 ring-1 ring-slate-200">The influencer has not sent a script yet.</p>;
    return (
        <div className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-3">
                <p className="text-lg font-bold text-slate-900">{s.title}</p>
                <p className="shrink-0 text-right text-xs text-slate-400">v{history.length + 1} · {when(s.submittedAt, true)}{s.durationSec ? ` · ~${s.durationSec}s` : ''}{s.editedBy && <span className="mt-1 block font-semibold text-indigo-600">Edited by {s.editedBy}</span>}</p>
            </div>
            {[['Hook (first seconds)', s.hook], ['Script', s.body], ['Call to action', s.cta], ['Notes', s.notes]].filter(([, v]) => v).map(([k, v]) => (
                <div key={k}><p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</p><p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{v}</p></div>
            ))}
            {history.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-xs font-semibold text-indigo-600">Earlier versions ({history.length})</summary>
                <div className="mt-2 space-y-2">{history.map((h, i) => <div key={i} className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><p className="font-semibold">v{i + 1} · {h.title}</p><p className="mt-1 whitespace-pre-line">{h.body}</p></div>)}</div>
            </details>}
        </div>
    );
}

function VideoDesk({ q, onChanged }) {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [stars, setStars] = useState(0);
    const [note, setNote] = useState('');
    const [views, setViews] = useState('');
    const v = q.videoData;
    const open = q.stage === 'video_review';
    // Every platform's post (older quotes have one link), with what Retrieve found for each.
    const links = q.videos?.length ? q.videos : q.video?.url ? [{ key: q.platform, url: q.video.url, submittedAt: q.video.submittedAt }] : [];
    const dataFor = (i) => q.videosData?.[i] ?? (i === 0 ? v : null);
    const counted = links.map((_, i) => dataFor(i)).filter((d) => typeof d?.views === 'number');
    const totalViews = counted.length ? counted.reduce((n, d) => n + d.views, 0) : null;
    useEffect(() => { if (totalViews != null) setViews(String(totalViews)); }, [totalViews]);
    const viewsN = views === '' ? null : Number(views);
    const [early, setEarly] = useState(null);   // the count date when verifying before it
    const sent = links.map((l) => l.submittedAt).filter(Boolean).map((d) => new Date(d).getTime());
    const countFrom = q.pricing.model !== 'fixed' && sent.length ? new Date(Math.max(...sent) + (q.pricing.countAfterDays ?? 7) * 864e5) : null;
    const tooEarly = countFrom && Date.now() < countFrom.getTime();
    // Checks the admin has confirmed on this verify: early, notOwnOk (not their post), largeOk (big payout).
    const [okd, setOkd] = useState({});
    const [confirm, setConfirm] = useState(null);   // { code, message }
    const run = async (kind, ok = {}) => {
        setError(''); setEarly(null); setConfirm(null);
        const flags = { ...okd, ...ok };
        setOkd(flags);
        if (kind === 'verify') {
            if (!stars) return setError('Give the video 1 to 5 stars.');
            if (q.pricing.model !== 'fixed' && !(viewsN >= 0)) return setError('Retrieve the details or type the view count.');
        }
        if (kind === 'changes' && note.trim().length < 5) return setError('Tell the influencer what is wrong, in the note.');
        setBusy(kind);
        try {
            const url = kind === 'retrieve' ? 'retrieve' : kind === 'verify' ? 'verify' : 'video-changes';
            const body = kind === 'verify' ? { stars, note, views: viewsN, ...flags } : kind === 'changes' ? { note } : {};
            onChanged((await api.post(`/admin/influencer-campaigns/quotes/${q._id}/${url}`, body)).data);
        } catch (e) {
            const code = e.response?.data?.code;
            if (code === 'TOO_EARLY') setEarly(e.response.data.countFrom);
            else if (code === 'NOT_OWN_POST' || code === 'LARGE_PAYOUT') setConfirm({ code, message: e.response.data.message });
            else setError(e.response?.data?.message || 'That did not work. Try again.');
        }
        finally { setBusy(''); }
    };
    if (!links.length) return <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 ring-1 ring-slate-200">No video link yet. The influencer is {q.stage === 'recording' ? 'recording' : 'not at that step'}.</p>;
    return (
        <div className={`grid gap-6 ${open ? 'lg:grid-cols-[minmax(0,1fr)_380px]' : ''}`}>
        <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Published on {links.length} platform{links.length > 1 ? 's' : ''}{links[0]?.submittedAt ? ` · sent ${when(links[0].submittedAt, true)}` : ''}</p>
                <button type="button" onClick={() => run('retrieve')} disabled={!!busy} className={`${btn} bg-indigo-600 px-3 py-2 text-xs text-white hover:bg-indigo-700 focus-visible:ring-indigo-200`}>
                    {busy === 'retrieve' ? <Loader2 size={14} className="animate-spin" /> : <ScanSearch size={14} />} {counted.length || v ? 'Retrieve again' : links.length > 1 ? 'Verify all links' : 'Verify data'}
                </button>
            </div>
            {q.video?.caption && <p className="text-xs text-slate-500"><span className="font-semibold">Influencer’s note:</span> {q.video.caption}</p>}
            {links.map((l, i) => {
                const d = dataFor(i);
                return (
                    <div key={l.key || i} className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                            <Film size={16} className="shrink-0 text-indigo-600" />
                            <span className="shrink-0 text-sm font-bold text-slate-900">{PLATFORM[l.key] || l.platform || 'Video'}</span>
                            <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-1 text-sm text-indigo-600 hover:underline"><span className="truncate">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink size={12} className="shrink-0" /></a>
                            {d && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${d.status === 'found' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{d.status === 'found' ? 'Found' : d.status.replace('_', ' ')}</span>}
                        </div>
                        {d ? (
                            <>
                                <div className="flex flex-col gap-4 p-4 sm:flex-row">
                                    {d.thumbnail ? <img src={d.thumbnail} alt="" referrerPolicy="no-referrer" className="aspect-video w-full shrink-0 rounded-xl object-cover ring-1 ring-slate-200 sm:w-56" /> : <span className="aspect-video w-full shrink-0 rounded-xl bg-slate-100 sm:w-56" />}
                                    <div className="min-w-0 flex-1">
                                        <p className="line-clamp-2 font-bold text-slate-900">{d.title || '—'}</p>
                                        {d.channel && <p className="text-xs text-slate-500">{d.channel}</p>}
                                        {d.owner === 'match' && <p className="mt-1 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">On the influencer’s own channel</p>}
                                        {d.owner === 'mismatch' && <p className="mt-1 inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">Not the influencer’s channel — check before verifying</p>}
                                        {d.beforeQuote && <p className="mt-1 ml-1 inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">Published before this quote</p>}
                                        {d.message && <p className="mt-1 text-xs text-amber-700">{d.message}</p>}
                                        {d.description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Description</summary><p className="mt-2 whitespace-pre-line text-slate-600">{d.description}</p></details>}
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 border-t border-slate-100 sm:grid-cols-4">
                                    {[[Eye, 'Views', compact(d.views)], [ThumbsUp, 'Likes', compact(d.likes)], [MessageCircle, 'Comments', compact(d.comments)], [CalendarDays, 'Published', d.publishedAt ? when(d.publishedAt) : '—']].map(([I, k, val]) => (
                                        <div key={k} className="border-slate-100 p-3 [&:not(:last-child)]:border-r"><p className="flex items-center gap-1 text-[11px] text-slate-400"><I size={11} /> {k}</p><p className="font-bold tabular-nums text-slate-900">{val}</p></div>
                                    ))}
                                </div>
                                <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">Retrieved {when(d.checkedAt, true)}{d.checkedBy ? ` by ${d.checkedBy}` : ''}</p>
                            </>
                        ) : <p className="px-4 py-3 text-sm text-slate-500">Not checked yet. Use “{links.length > 1 ? 'Verify all links' : 'Verify data'}” or open the link.</p>}
                    </div>
                );
            })}
            {links.length > 1 && totalViews != null && <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900 ring-1 ring-indigo-100"><b className="tabular-nums">{totalViews.toLocaleString()}</b> views across {counted.length} of {links.length} posts.</p>}
            {q.rating?.stars && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                    <div className="flex items-center justify-between gap-3"><Stars value={q.rating.stars} size={18} /><span className="font-bold">{inr(q.payout?.amount)} · payment pending</span></div>
                    <p className="mt-2">Verified by {q.rating.byName} · {when(q.rating.at, true)} · {q.verifiedViews != null ? `${q.verifiedViews.toLocaleString()} views` : 'fixed price'}</p>
                    {q.rating.note && <p className="mt-1">{q.rating.note}</p>}
                </div>
            )}
        </div>
            {open && (
                <aside className="h-fit space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200 lg:sticky lg:top-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Verify this video</p>
                    {countFrom && (
                        <div className={`flex items-start gap-2 rounded-xl p-3 text-xs ring-1 ${tooEarly ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-emerald-50 text-emerald-900 ring-emerald-200'}`}>
                            <CalendarDays size={14} className="mt-0.5 shrink-0" />
                            <span>Views are counted from <b>{when(countFrom, true)}</b> ({q.pricing.countAfterDays ?? 7} days after the links were sent).{tooEarly ? ' Retrieve again on that day for the final count.' : ' You can count them now.'}</span>
                        </div>
                    )}
                    <div className="grid gap-4">
                        <div>
                            <label htmlFor="v-views" className="mb-1.5 block text-sm font-semibold text-slate-700">Verified views{links.length > 1 ? ' (all platforms)' : ''} {q.pricing.model === 'fixed' && <span className="font-normal text-slate-400">(not needed: fixed price)</span>}</label>
                            <input id="v-views" type="number" min="0" inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value)} placeholder={v ? 'Type if not found' : 'Retrieve first, or type'}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                        </div>
                        <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                            <p className="text-[11px] text-emerald-700">Payable on this quote</p>
                            <p className="text-xl font-bold tabular-nums text-slate-900">{inr(amountFor(q.pricing, viewsN || 0))}</p>
                            <p className="truncate text-[11px] text-slate-500">{priceLine(q.pricing)}</p>
                        </div>
                    </div>
                    <div><p className="mb-1.5 text-sm font-semibold text-slate-700">Rating</p><Stars value={stars} onChange={setStars} size={28} /></div>
                    <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" placeholder="Note for the influencer (required to send back)"
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                    {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
                    {early && (
                        <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                            <p>It’s before the counting day ({when(early)}). The views will still grow, so the payout would be lower than agreed. Verify now only if you’ve agreed this with the influencer.</p>
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setEarly(null)} className={`${btn} px-3 py-1.5 text-xs text-slate-600 hover:bg-white focus-visible:ring-slate-200`}>Wait</button>
                                <button type="button" onClick={() => run('verify', { early: true })} disabled={!!busy} className={`${btn} bg-amber-600 px-3 py-1.5 text-xs text-white hover:bg-amber-700 focus-visible:ring-amber-200`}>Verify early anyway</button>
                            </div>
                        </div>
                    )}
                    {confirm && (
                        <div role="alert" className="space-y-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200">
                            <p>{confirm.message}</p>
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setConfirm(null)} className={`${btn} px-3 py-1.5 text-xs text-slate-600 hover:bg-white focus-visible:ring-slate-200`}>Cancel</button>
                                <button type="button" onClick={() => run('verify', confirm.code === 'NOT_OWN_POST' ? { notOwnOk: true } : { largeOk: true })} disabled={!!busy} className={`${btn} bg-rose-600 px-3 py-1.5 text-xs text-white hover:bg-rose-700 focus-visible:ring-rose-200`}>I’ve checked it — verify</button>
                            </div>
                        </div>
                    )}
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <button type="button" onClick={() => run('changes')} disabled={!!busy} className={`${btn} text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 focus-visible:ring-rose-100`}>{busy === 'changes' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Send back</button>
                        <button type="button" onClick={() => run('verify')} disabled={!!busy} className={`${btn} bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 focus-visible:ring-emerald-200`}>{busy === 'verify' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Verify & submit</button>
                    </div>
                </aside>
            )}
        </div>
    );
}

const fieldCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100';

const Field = ({ id, label, err, children }) => (
    <div><label htmlFor={id} className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</label>{children}{err && <p className="mt-1 text-xs font-medium text-rose-600">{err}</p>}</div>
);

/** The admin's own edit of the script: save it for later, or save and approve in one go. */
function ScriptEditor({ q, onCancel, onChanged }) {
    const s0 = q.script || {};
    const [f, setF] = useState({ title: s0.title || '', hook: s0.hook || '', body: s0.body || '', cta: s0.cta || '', notes: s0.notes || '', durationSec: s0.durationSec || '' });
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); };
    const save = async (approve) => {
        setError(''); setBusy(approve ? 'approve' : 'save');
        try { onChanged((await api.put(`/admin/influencer-campaigns/quotes/${q._id}/script`, { ...f, approve })).data); onCancel(); }
        catch (e) { const d = e.response?.data || {}; if (d.errors) setErrors(d.errors); setError(d.message || 'That did not work. Try again.'); }
        finally { setBusy(''); }
    };
    return (
        <div className="space-y-4 rounded-2xl bg-white p-5 ring-2 ring-indigo-200">
            <p className="flex items-center gap-2 text-sm font-semibold text-indigo-700"><PenLine size={15} /> Editing the script · the influencer’s version is kept in the history</p>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
                <Field id="se-title" label="Title" err={errors.title}><input id="se-title" value={f.title} onChange={set('title')} maxLength={140} className={fieldCls} /></Field>
                <Field id="se-dur" label="Length (sec)"><input id="se-dur" type="number" min="0" value={f.durationSec} onChange={set('durationSec')} className={fieldCls} /></Field>
            </div>
            <Field id="se-hook" label="Hook (first seconds)" err={errors.hook}><textarea id="se-hook" rows={2} maxLength={600} value={f.hook} onChange={set('hook')} className={fieldCls + ' resize-y'} /></Field>
            <Field id="se-body" label="Script" err={errors.body}><textarea id="se-body" rows={8} maxLength={8000} value={f.body} onChange={set('body')} className={fieldCls + ' resize-y'} /></Field>
            <Field id="se-cta" label="Call to action" err={errors.cta}><textarea id="se-cta" rows={2} maxLength={400} value={f.cta} onChange={set('cta')} className={fieldCls + ' resize-y'} /></Field>
            <Field id="se-notes" label="Notes (optional)"><textarea id="se-notes" rows={2} maxLength={1000} value={f.notes} onChange={set('notes')} className={fieldCls + ' resize-y'} /></Field>
            {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={onCancel} disabled={!!busy} className={`${btn} text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-200`}>Cancel</button>
                <button type="button" onClick={() => save(false)} disabled={!!busy} className={`${btn} text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50 focus-visible:ring-indigo-100`}>{busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save edits</button>
                <button type="button" onClick={() => save(true)} disabled={!!busy} className={`${btn} bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 focus-visible:ring-emerald-200`}>{busy === 'approve' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save & approve</button>
            </div>
        </div>
    );
}

function DecisionBar({ q, kind, onChanged, onEdit }) {
    const [mode, setMode] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const send = async (action) => {
        setError('');
        if (action !== 'approve' && note.trim().length < 5) return setError('Tell the influencer why, in a few words.');
        setBusy(action);
        try { onChanged((await api.post(`/admin/influencer-campaigns/quotes/${q._id}/${kind}`, { action, note: note.trim() })).data); setMode(''); setNote(''); }
        catch (e) { setError(e.response?.data?.message || 'That did not work. Try again.'); }
        finally { setBusy(''); }
    };
    return (
        <div className="border-t border-slate-200 bg-white"><div className="mx-auto w-full max-w-4xl p-4 sm:px-8 sm:py-5">
            {error && <p role="alert" className="mb-3 text-sm font-medium text-rose-600">{error}</p>}
            {mode ? (
                <div className="space-y-3">
                    <label htmlFor="dec-note" className="block text-sm font-semibold text-slate-700">{mode === 'decline' ? 'Why are you declining it?' : 'What should they change?'} The influencer will see this.</label>
                    <textarea id="dec-note" autoFocus rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setMode(''); setError(''); }} className={`${btn} text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-200`}>Cancel</button>
                        <button type="button" onClick={() => send(mode)} disabled={!!busy} className={`${btn} ${mode === 'decline' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-orange-500 hover:bg-orange-600'} text-white focus-visible:ring-rose-100`}>{busy && <Loader2 size={15} className="animate-spin" />} {mode === 'decline' ? 'Decline quote' : 'Send back for changes'}</button>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    {kind === 'quote' && <button type="button" onClick={() => setMode('decline')} className={`${btn} text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 focus-visible:ring-rose-100`}><XCircle size={15} /> Decline</button>}
                    <button type="button" onClick={() => setMode('changes')} className={`${btn} text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-200`}><RotateCcw size={15} /> Ask for changes</button>
                    {onEdit && <button type="button" onClick={onEdit} className={`${btn} text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50 focus-visible:ring-indigo-100`}><PenLine size={15} /> Edit script</button>}
                    <button type="button" onClick={() => send('approve')} disabled={!!busy} className={`${btn} bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 focus-visible:ring-emerald-200`}>{busy === 'approve' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} {kind === 'quote' ? 'Approve quote' : 'Approve script'}</button>
                </div>
            )}
        </div></div>
    );
}

// ── Every step of a quote in detail (2026-11-26, the user: "show the same step details in admin side too") ──
const STEP_OF = { quote_review: 0, quote_changes: 0, declined: 0, scripting: 1, script_review: 1, script_changes: 1, recording: 2, video_review: 2, video_changes: 2, payment_pending: 3, paid: 4 };
const STEP_NAMES = ['Quote', 'Script', 'Video', 'Verified', 'Paid'];
const PLATFORM_DOT = { instagram_reel: 'bg-pink-500', instagram_post: 'bg-fuchsia-500', youtube_short: 'bg-red-500', youtube_video: 'bg-red-600', facebook: 'bg-blue-600', linkedin: 'bg-sky-700' };

function Journey({ stage }) {
    const at = STEP_OF[stage] ?? 0;
    const done = stage === 'paid' ? 5 : stage === 'payment_pending' ? 4 : at;
    return (
        <ol className="flex items-center gap-1" aria-label={`Step ${at + 1} of 5`}>
            {STEP_NAMES.map((s, i) => (
                <li key={s} className="flex flex-1 flex-col gap-1.5">
                    <span className={`h-1.5 rounded-full ${i < done ? 'bg-emerald-400' : i === at && stage !== 'declined' ? 'bg-indigo-500' : 'bg-slate-200'}`} />
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${i <= at ? 'text-slate-700' : 'text-slate-400'}`}>{s}</span>
                </li>
            ))}
        </ol>
    );
}

const Note = ({ tone = 'slate', label, children }) => {
    const c = { amber: 'border-amber-200 bg-amber-50 text-amber-900', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900', slate: 'border-slate-200 bg-white text-slate-700', rose: 'border-rose-200 bg-rose-50 text-rose-800' }[tone];
    return <div className={`rounded-xl border p-3 text-sm ${c}`}>{label && <b>{label} </b>}{children}</div>;
};
const Fact = ({ k, v }) => <div className="min-w-0"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</dt><dd className="mt-0.5 truncate text-sm font-semibold text-slate-800">{v}</dd></div>;
const Facts = ({ children }) => <dl className="grid grid-cols-2 gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 sm:grid-cols-4">{children}</dl>;
const by = (d) => (d?.byName ? ` by ${d.byName}` : '');

function Step({ i, title, state, date, last, action, children }) {
    const dot = { done: 'bg-emerald-500 text-white ring-emerald-100', current: 'bg-indigo-600 text-white ring-indigo-100', stopped: 'bg-slate-400 text-white ring-slate-100', upcoming: 'bg-white text-slate-400 ring-slate-200' }[state];
    const tag = { done: ['Done', 'text-emerald-700 bg-emerald-50'], current: ['Now', 'text-indigo-700 bg-indigo-50'], stopped: ['Stopped', 'text-slate-600 bg-slate-100'], upcoming: ['Up next', 'text-slate-500 bg-slate-100'] }[state];
    return (
        <li className="relative flex gap-4">
            {!last && <span aria-hidden className={`absolute top-9 bottom-0 left-[15px] w-0.5 ${state === 'done' ? 'bg-emerald-200' : 'bg-slate-200'}`} />}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-4 ${dot}`}>
                {state === 'done' ? <Check size={15} strokeWidth={3} /> : state === 'stopped' ? <X size={14} strokeWidth={3} /> : i + 1}
            </span>
            <div className={`min-w-0 flex-1 ${last ? '' : 'pb-7'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className={`font-bold ${state === 'upcoming' ? 'text-slate-400' : 'text-slate-900'}`}>{title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tag[1]}`}>{tag[0]}</span>
                    {date && <span className="text-xs text-slate-400">{date}</span>}
                    {action && <span className="ml-auto">{action}</span>}
                </div>
                {children && <div className={`mt-3 space-y-3 ${state === 'upcoming' ? 'opacity-70' : ''}`}>{children}</div>}
            </div>
        </li>
    );
}

/** The 15–30 day window in which a verified payout reaches the influencer. */
const PAY_MIN_DAYS = 15, PAY_MAX_DAYS = 30;
const addDays = (d, n) => new Date(new Date(d).getTime() + n * 86400000);
const shortDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Payment status (2026-11-27): mark a verified payout paid (with the bank reference), or move it back to pending. */
function PaymentPanel({ q, onChanged }) {
    const [mode, setMode] = useState('');
    const [ref, setRef] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const p = q.payout || {};
    const from = p.at ? addDays(p.at, PAY_MIN_DAYS) : null, to = p.at ? addDays(p.at, PAY_MAX_DAYS) : null;
    const overdue = q.stage === 'payment_pending' && to && Date.now() > to.getTime();
    // A creator who deleted their account left the details on the quote itself (payout.to).
    const pd = q.influencer?.payoutDetails || q.payout?.to;
    const send = async (action) => {
        setBusy(true); setError('');
        try { onChanged((await api.post(`/admin/influencer-campaigns/quotes/${q._id}/payment`, { action, reference: ref.trim(), note: note.trim() })).data); setMode(''); setRef(''); setNote(''); }
        catch (err) { setError(err.response?.data?.message || 'Could not update the payment.'); }
        finally { setBusy(false); }
    };
    if (q.stage === 'paid') return (
        <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
            <div className="flex items-center justify-between gap-4">
                <div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Paid{p.paidAt ? ` · ${shortDate(p.paidAt)}` : ''}</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{inr(p.amount)}</p></div>
                <CheckCircle2 size={28} className="shrink-0 text-emerald-500" />
            </div>
            {(p.reference || p.note || p.byName) && (
                <p className="mt-2 text-xs text-slate-600">{p.reference && <>Ref <b className="font-mono text-slate-800">{p.reference}</b></>}{p.reference && (p.note || p.byName) ? ' · ' : ''}{p.note}{p.note && p.byName ? ' · ' : ''}{p.byName && `by ${p.byName}`}</p>
            )}
            {error && <p role="alert" className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
            <button type="button" onClick={() => send('pending')} disabled={busy} className={`${btn} mt-3 px-3 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200 bg-white hover:bg-slate-50 focus-visible:ring-slate-200`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Undo · back to pending</button>
        </div>
    );
    return (
        <div className={`rounded-2xl p-4 ring-1 ${overdue ? 'bg-rose-50 ring-rose-200' : 'bg-amber-50 ring-amber-200'}`}>
            <div className="flex items-center justify-between gap-4">
                <div>
                    <p className={`text-xs font-bold uppercase tracking-wider ${overdue ? 'text-rose-700' : 'text-amber-700'}`}>{overdue ? 'Payment overdue' : 'Payment pending'}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{inr(p.amount)}</p>
                    {from && <p className="mt-1 text-xs text-slate-600">Due {shortDate(from)} – {shortDate(to)} <span className="text-slate-400">(15–30 days after verification; the influencer sees this)</span></p>}
                </div>
                <Clock size={26} className={`shrink-0 ${overdue ? 'text-rose-500' : 'text-amber-500'}`} />
            </div>
            {/* Where to pay (2026-11-27): super admins see it in full. */}
            <div className="mt-3 rounded-xl bg-white p-3 text-sm ring-1 ring-slate-200">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pay to</p>
                {pd?.method === 'upi' ? <p className="mt-1 font-mono font-semibold text-slate-900">{pd.upi} <span className="font-sans text-xs font-normal text-slate-500">· UPI</span></p>
                    : pd?.method === 'bank' ? <p className="mt-1 text-slate-800"><b>{pd.accountName}</b> · <span className="font-mono">{pd.accountNumber}</span> · <span className="font-mono">{pd.ifsc}</span></p>
                    : <p className="mt-1 font-medium text-rose-600">{q.influencer ? 'No UPI or bank details yet. The influencer must add them in their Profile before you can mark this paid.' : 'This creator deleted their account without adding UPI or bank details, so there is nowhere to send this payment.'}</p>}
            </div>
            {mode === 'paid' ? (
                <div className="mt-4 space-y-2.5 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                    <input autoFocus value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} aria-label="Payment reference" placeholder="UTR / transaction reference (optional)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-400 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
                    <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} aria-label="Note" placeholder="Note for the influencer (optional)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-400 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
                    {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setMode(''); setError(''); }} disabled={busy} className={`${btn} px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-200`}>Cancel</button>
                        <button type="button" onClick={() => send('paid')} disabled={busy} className={`${btn} bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700 focus-visible:ring-emerald-200`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Confirm paid · {inr(p.amount)}</button>
                    </div>
                </div>
            ) : (
                <button type="button" onClick={() => setMode('paid')} className={`${btn} mt-3 bg-emerald-600 px-3 py-2 text-xs text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 focus-visible:ring-emerald-200`}><IndianRupee size={14} /> Mark as paid</button>
            )}
        </div>
    );
}

function StepsView({ q, go, onChanged }) {
    const at = STEP_OF[q.stage] ?? 0;
    const doneTo = q.stage === 'paid' ? 5 : q.stage === 'payment_pending' ? 4 : at;
    const state = (i) => (q.stage === 'declined' && i === 0 ? 'stopped' : i < doneTo ? 'done' : i === at ? 'current' : 'upcoming');
    const qd = q.quoteDecision, sd = q.scriptDecision, vd = q.videoDecision;
    const links = q.videos?.length ? q.videos : q.video?.url ? [{ key: q.platform, url: q.video.url, submittedAt: q.video.submittedAt }] : [];
    const dataFor = (i) => q.videosData?.[i] ?? (i === 0 ? q.videoData : null);
    const sentVideo = links.map((l) => l.submittedAt).filter(Boolean).sort().pop();
    const versions = (q.scriptHistory?.length || 0) + (q.script ? 1 : 0);
    const jump = (tab, text, primary) => (
        <button type="button" onClick={() => go(tab)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${primary ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50'}`}>{text} <ArrowRight size={13} /></button>
    );
    const p = q.pricing || {};
    const counted = q.verifiedViews != null ? (p.viewCap > 0 ? Math.min(q.verifiedViews, p.viewCap) : q.verifiedViews) : 0;

    return (
        <ol>
            <Step i={0} title="Quote" state={state(0)} date={q.signature?.signedAt ? `Signed ${when(q.signature.signedAt, true)}` : when(q.createdAt, true)}
                action={jump('quote', q.stage === 'quote_review' ? 'Review & decide' : 'Open quote', q.stage === 'quote_review')}>
                <Facts>
                    <Fact k="Platforms" v={platformText(q)} />
                    <Fact k="Price" v={priceLine(p)} />
                    <Fact k="Deliver within" v={`${q.timelineDays} days`} />
                    <Fact k="Version" v={`v${q.revision || 1}`} />
                </Facts>
                <p className="text-xs text-slate-500">Signed by <b className="text-slate-700">{q.signature?.name || q.from?.name}</b>{q.pricing?.estimatedViews ? ` · expects ~${compact(q.pricing.estimatedViews)} views (≈ ${inr(amountFor(p, p.estimatedViews))})` : ''}</p>
                {q.stage === 'quote_review' && <Note tone="amber" label="Waiting for you.">Approve, ask for changes or decline.</Note>}
                {qd?.action === 'approved' && <Note tone="emerald" label={`Approved${by(qd)} · ${when(qd.at, true)}.`}>{qd.note}</Note>}
                {qd?.action === 'changes' && <Note tone="amber" label={`Changes asked${by(qd)} · ${when(qd.at, true)}:`}>{qd.note}{q.stage === 'quote_changes' ? ' — waiting for the influencer to revise.' : ''}</Note>}
                {q.stage === 'declined' && <Note tone="rose" label={`Declined${by(qd)} · ${when(qd?.at, true)}:`}>{qd?.note}</Note>}
            </Step>

            <Step i={1} title="Script" state={state(1)} date={q.script?.submittedAt ? `Sent ${when(q.script.submittedAt, true)}` : ''}
                action={q.script ? jump('script', q.stage === 'script_review' ? 'Review & decide' : 'Open script', q.stage === 'script_review') : null}>
                {!q.script ? <p className="text-sm text-slate-500">{q.stage === 'scripting' ? 'The influencer is writing the script.' : 'Written once the quote is approved.'}</p> : (
                    <Facts>
                        <Fact k="Title" v={q.script.title || '—'} />
                        <Fact k="Length" v={q.script.durationSec ? `${q.script.durationSec} sec` : '—'} />
                        <Fact k="Versions" v={versions} />
                        <Fact k="Status" v={q.stage === 'script_review' ? 'To review' : q.stage === 'script_changes' ? 'Sent back' : at > 1 ? 'Approved' : 'Draft'} />
                    </Facts>
                )}
                {q.script?.editedBy && <Note label="Edited">by {q.script.editedBy} before approval.</Note>}
                {q.stage === 'script_review' && <Note tone="amber" label="Waiting for you.">Approve the script, edit it, or send it back.</Note>}
                {sd?.action === 'approved' && at > 1 && <Note tone="emerald" label={`Approved${by(sd)} · ${when(sd.at, true)}.`}>{sd.note}</Note>}
                {sd?.action === 'changes' && q.stage === 'script_changes' && <Note tone="amber" label={`Sent back${by(sd)} · ${when(sd.at, true)}:`}>{sd.note}</Note>}
            </Step>

            <Step i={2} title="Video" state={state(2)} date={sentVideo ? `Sent ${when(sentVideo, true)}` : ''}
                action={links.length ? jump('video', q.stage === 'video_review' ? 'Retrieve & verify' : 'Open video', q.stage === 'video_review') : null}>
                {!links.length && <p className="text-sm text-slate-500">{q.stage === 'recording' ? 'The influencer is recording and publishing.' : 'Published links arrive after the script is approved.'}</p>}
                {vd?.action === 'changes' && <Note tone="amber" label={`Sent back${by(vd)} · ${when(vd.at, true)}:`}>{vd.note}</Note>}
                {links.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {links.map((l, idx) => {
                            const d = dataFor(idx);
                            return (
                                <li key={l.key || idx} className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
                                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 transition hover:bg-slate-50">
                                        {d?.thumbnail ? <img src={d.thumbnail} alt="" referrerPolicy="no-referrer" className="h-12 w-16 shrink-0 rounded-lg object-cover" /> : <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><Film size={18} /></span>}
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><span className={`h-2 w-2 rounded-full ${PLATFORM_DOT[l.key] || 'bg-slate-400'}`} />{PLATFORM[l.key] || l.platform}</span>
                                            <span className="block truncate text-xs text-slate-500">{d?.title || l.url}</span>
                                        </span>
                                        <ExternalLink size={14} className="shrink-0 text-slate-400" />
                                    </a>
                                    <div className="grid grid-cols-3 border-t border-slate-100 text-center text-xs">
                                        {[['Views', d?.views], ['Likes', d?.likes], ['Comments', d?.comments]].map(([k, v]) => <div key={k} className="py-2"><p className="font-bold tabular-nums text-slate-900">{typeof v === 'number' ? compact(v) : '—'}</p><p className="text-slate-400">{k}</p></div>)}
                                    </div>
                                    <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">{d ? `Retrieved ${when(d.checkedAt, true)}${d.checkedBy ? ` by ${d.checkedBy}` : ''}` : 'Not retrieved yet'}</p>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {q.video?.caption && <p className="text-xs text-slate-500"><b>Influencer’s note:</b> {q.video.caption}</p>}
                {q.stage === 'video_review' && <Note tone="amber" label="Waiting for you.">Retrieve the details, rate the video and verify it.</Note>}
            </Step>

            <Step i={3} title="Verified" state={state(3)} date={vd?.action === 'verified' ? `${when(vd.at, true)}${by(vd)}` : ''}>
                {at < 3 ? <p className="text-sm text-slate-500">After the views and quality are checked, the amount is worked out from the quote.</p> : (
                    <>
                        <Facts>
                            <Fact k="Verified views" v={q.verifiedViews != null ? q.verifiedViews.toLocaleString() : 'Not needed'} />
                            <Fact k={q.viewsCountedAt && q.verifiedViews != null ? 'Counted on' : 'Pricing'} v={q.viewsCountedAt && q.verifiedViews != null ? when(q.viewsCountedAt) : priceLine(p)} />
                            <Fact k="Amount" v={inr(q.payout?.amount)} />
                            <div><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rating</dt><dd className="mt-1"><Stars value={q.rating?.stars || 0} size={15} /></dd></div>
                        </Facts>
                        {p.model !== 'fixed' && q.verifiedViews != null && (
                            <p className="text-xs text-slate-500">Worked out: {p.model === 'base_plus_views' ? `${inr(p.baseAmount)} base + ` : ''}{inr(p.rate)} × {Math.floor(counted / (p.per || 1000)).toLocaleString()} (per {(p.per || 1000).toLocaleString()} views{p.viewCap > 0 ? `, capped at ${p.viewCap.toLocaleString()}` : ''}) = <b className="text-slate-800">{inr(q.payout?.amount)}</b></p>
                        )}
                        {q.rating?.note && <Note label={`${q.rating.byName || 'Note'}:`}>“{q.rating.note}”</Note>}
                    </>
                )}
            </Step>

            <Step i={4} title="Paid" state={state(4)} date={q.stage === 'paid' && (q.payout?.paidAt || q.payout?.at) ? when(q.payout.paidAt || q.payout.at, true) : ''} last>
                {['payment_pending', 'paid'].includes(q.stage) ? <PaymentPanel q={q} onChanged={onChanged} /> : <p className="text-sm text-slate-500">The verified amount is paid to the influencer within 15–30 days.</p>}
            </Step>
        </ol>
    );
}

function Detail({ q, onClose, onChanged }) {
    const [view, setView] = useState('steps');
    const [editing, setEditing] = useState(false);
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    const tabs = [['steps', 'Steps'], ['quote', 'Quote'], ['script', 'Script'], ['video', 'Video'], ['timeline', 'Timeline']];
    const wide = view === 'video' ? 'max-w-6xl' : 'max-w-4xl';
    return (
        <div className="fixed inset-0 z-[120] bg-slate-50">
            <div role="dialog" aria-modal="true" aria-labelledby="q-title" className="flex h-full w-full flex-col">
                <div className="border-b border-slate-200 bg-white"><div className={`mx-auto w-full ${wide} p-5 sm:px-8 sm:py-6`}>
                    <div className="flex items-start gap-4">
                        {q.from?.logo ? <img src={q.from.logo} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <span className="h-12 w-12 shrink-0 rounded-xl bg-slate-100" />}
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><h2 id="q-title" className="truncate text-lg font-bold text-slate-900">{q.productName}</h2><StageBadge stage={q.stage} /></div>
                            <p className="mt-0.5 truncate text-sm text-slate-500"><span className="font-mono">{q.number}</span> · {q.from?.channelName || q.from?.name} · {platformText(q)} · {priceLine(q.pricing)}</p>
                        </div>
                        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={20} /></button>
                    </div>
                    <div className="mt-5"><Journey stage={q.stage} /></div>
                    <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto">
                        {tabs.map(([id, label]) => (
                            <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}>{label}</button>
                        ))}
                    </div>
                </div></div>
                <div className="flex-1 overflow-y-auto"><div className={`mx-auto w-full ${wide} space-y-4 p-5 sm:px-8 sm:py-8`}>
                    {view === 'steps' && <StepsView q={q} go={setView} onChanged={onChanged} />}
                    {view === 'quote' && <><Decision d={q.quoteDecision} label="Quote" /><QuoteDocument q={q} /></>}
                    {view === 'script' && (editing && q.stage === 'script_review'
                        ? <ScriptEditor q={q} onCancel={() => setEditing(false)} onChanged={onChanged} />
                        : <><Decision d={q.scriptDecision} label="Script" /><ScriptView s={q.script} history={q.scriptHistory} /></>)}
                    {view === 'video' && <><Decision d={q.videoDecision?.action === 'changes' ? q.videoDecision : null} label="Video" /><VideoDesk q={q} onChanged={onChanged} /></>}
                    {view === 'timeline' && (
                        <ol className="space-y-3">
                            {[...(q.timeline || [])].reverse().map((t, i) => (
                                <li key={i} className="flex gap-3 text-sm"><Clock size={14} className="mt-0.5 shrink-0 text-slate-400" /><div><p className="font-medium text-slate-800">{t.text}</p><p className="text-xs text-slate-400">{t.who} · {when(t.at, true)}</p></div></li>
                            ))}
                        </ol>
                    )}
                </div></div>
                {view === 'quote' && q.stage === 'quote_review' && <DecisionBar q={q} kind="quote" onChanged={onChanged} />}
                {view === 'script' && q.stage === 'script_review' && !editing && <DecisionBar q={q} kind="script" onChanged={onChanged} onEdit={q.script ? () => setEditing(true) : undefined} />}
            </div>
        </div>
    );
}

export default function QuoteBoard({ desk = 'quotes' }) {
    const D = DESKS[desk];
    // A link from the dashboard or a creator's page picks the tab, the search and the quote to open (2026-12-16):
    // ?tab=payment_pending&q=QT-2026-0004&open=<quote id>.
    const [params] = useSearchParams();
    const asked = params.get('tab');
    const [tab, setTab] = useState(D.tabs.some(([id]) => id === asked) ? asked : D.tabs[0][0]);
    const [q, setQ] = useState(params.get('q') || '');
    const [query, setQuery] = useState(params.get('q') || '');
    const [quotes, setQuotes] = useState([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [stages, setStages] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [openId, setOpenId] = useState(params.get('open') || null);   // opens once that quote is in the list

    useEffect(() => { const t = setTimeout(() => { setPage(1); setQuery(q.trim()); }, 300); return () => clearTimeout(t); }, [q]);

    const load = useCallback(() => {
        setLoading(true); setError('');
        Promise.all([
            api.get('/admin/influencer-campaigns/quotes', { params: { stage: tab || undefined, q: query || undefined, page } }),
            api.get('/admin/influencer-campaigns/summary')
        ])
            .then(([a, b]) => { setQuotes((l) => (page > 1 ? [...l, ...a.data.quotes] : a.data.quotes)); setHasMore(!!a.data.hasMore); setStages(b.data.stages || {}); })
            .catch((e) => setError(e.response?.data?.message || 'Could not load quotes.'))
            .finally(() => setLoading(false));
    }, [tab, query, page]);
    useEffect(() => { load(); }, [load]);

    const open = useMemo(() => quotes.find((x) => x._id === openId) || null, [quotes, openId]);
    const onChanged = (row) => {
        setQuotes((list) => list.map((x) => (x._id === row._id ? row : x)));
        window.dispatchEvent(new Event('admin-influencers-changed'));
        api.get('/admin/influencer-campaigns/summary').then((b) => setStages(b.data.stages || {})).catch(() => { });
    };
    const count = (ids) => ids.split(',').filter(Boolean).reduce((n, s) => n + (stages[s] || 0), 0);
    const Icon = D.icon;
    const totals = useMemo(() => ({ value: quotes.reduce((n, x) => n + (x.payout?.amount || 0), 0) }), [quotes]);

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900"><Icon size={22} className="text-slate-400" /> {D.title}</h1>
                </div>
                <button type="button" onClick={() => (page === 1 ? load() : setPage(1))} className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 sm:self-auto">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div role="tablist" aria-label="Filter" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                    {D.tabs.map(([id, label], i) => {
                        const on = tab === id;
                        const n = id ? count(id) : Object.values(stages).reduce((a, b) => a + b, 0);
                        return (
                            <button key={label} type="button" role="tab" aria-selected={on} onClick={() => { setPage(1); setTab(id); }}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${on ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                                {label}
                                {n > 0 && <span className={`rounded-full px-1.5 text-[11px] ${on ? 'bg-white/20' : i === 0 ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'}`}>{n}</span>}
                            </button>
                        );
                    })}
                </div>
                <div className="relative w-full lg:w-72">
                    <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search quote no., product, influencer" aria-label="Search quotes"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                </div>
            </div>

            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
            {desk === 'videos' && ['payment_pending', 'paid', 'payment_pending,paid'].includes(tab) && quotes.length > 0 && (
                <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200"><IndianRupee size={16} /> <span><b>{inr(totals.value)}</b> {tab === 'payment_pending' ? 'to pay' : tab === 'paid' ? 'paid' : ''} across {quotes.length} verified video{quotes.length > 1 ? 's' : ''}.</span></div>
            )}

            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                {loading && !quotes.length ? (
                    <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>
                ) : !quotes.length ? (
                    <div className="px-6 py-20 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Icon size={22} /></span>
                        <p className="mt-4 font-semibold text-slate-800">{query ? 'No quotes match your search' : 'Nothing here right now'}</p>
                        <p className="mt-1 text-sm text-slate-500">New items appear here as influencers send them.</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {quotes.map((x) => (
                            <li key={x._id}>
                                <button type="button" onClick={() => setOpenId(x._id)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-slate-50 focus:bg-indigo-50/50 focus:outline-none sm:px-5">
                                    {x.from?.logo ? <img src={x.from.logo} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <span className="h-11 w-11 shrink-0 rounded-xl bg-slate-100" />}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold text-slate-900">{x.productName} <span className="font-mono text-xs font-normal text-slate-400">{x.number}</span></p>
                                        <p className="truncate text-sm text-slate-500">{x.from?.channelName || x.from?.name} · {platformText(x)}</p>
                                    </div>
                                    <div className="hidden w-52 shrink-0 md:block">
                                        <p className="truncate text-sm font-semibold text-slate-700">{x.payout?.amount != null ? inr(x.payout.amount) : priceLine(x.pricing)}</p>
                                        <p className="truncate text-xs text-slate-400">{x.rating?.stars ? '★'.repeat(x.rating.stars) : x.verifiedViews != null ? `${compact(x.verifiedViews)} views` : `est. ${compact(x.pricing?.estimatedViews)} views`}</p>
                                    </div>
                                    <p className="hidden w-24 shrink-0 text-right text-xs text-slate-400 lg:block">{when(x.updatedAt)}</p>
                                    {(x.videosData || []).some((d) => d?.owner === 'mismatch' || d?.beforeQuote) && <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">Check channel</span>}
                                    <StageBadge stage={x.stage} />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {hasMore && <div className="border-t border-slate-100 p-3 text-center"><button type="button" onClick={() => setPage((n) => n + 1)} disabled={loading} className="rounded-xl px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">{loading ? 'Loading…' : 'Load more'}</button></div>}
            </div>

            {open && <Detail key={open._id} q={open} onClose={() => setOpenId(null)} onChanged={onChanged} />}
        </div>
    );
}
