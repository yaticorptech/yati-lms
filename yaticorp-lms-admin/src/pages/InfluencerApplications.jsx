/**
 * Admin → Influencers → Applications (2026-11-24). Influencers sign up with Google on the student site, set up
 * their creator profile and send it here. An admin opens one, checks the channels and approves it (their
 * dashboard opens) or rejects it with a reason they are shown (they can fix it and send it again).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CreatorPass from './influencers/CreatorPass';
import { BadgeCheck, CheckCircle2, Clock, ExternalLink, Loader2, Mail, MapPin, Megaphone, Phone, RefreshCw, Search, User, Users, X, XCircle, FileEdit, Languages, CalendarDays, ScanSearch, AlertTriangle, ShieldCheck, Lock, HelpCircle } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

const TABS = [
    ['pending', 'Waiting', Clock],
    ['approved', 'Approved', BadgeCheck],
    ['rejected', 'Rejected', XCircle],
    ['incomplete', 'Not sent yet', FileEdit],
    ['all', 'All', Users]
];
const STATUS = {
    pending: ['Waiting', 'bg-amber-50 text-amber-700 ring-amber-200'],
    approved: ['Approved', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    rejected: ['Rejected', 'bg-rose-50 text-rose-700 ring-rose-200'],
    incomplete: ['Not sent yet', 'bg-slate-100 text-slate-600 ring-slate-200']
};
const SOCIALS = [
    ['instagram', 'Instagram', 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400'],
    ['youtube', 'YouTube', 'bg-red-600'],
    ['linkedin', 'LinkedIn', 'bg-sky-700'],
    ['facebook', 'Facebook', 'bg-blue-600']
];
const when = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ageOf = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / (365.25 * 24 * 3600 * 1000)) : null);

const Badge = ({ status }) => {
    const [label, cls] = STATUS[status] || STATUS.incomplete;
    return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{label}</span>;
};
const Logo = ({ i, size = 'h-11 w-11' }) => (
    <div className={`${size} shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200`}>
        {i.profile?.logo ? <img src={i.profile.logo} alt="" className="h-full w-full object-cover" />
            : i.googlePicture ? <img src={i.googlePicture} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                : <span className="flex h-full w-full items-center justify-center text-slate-400"><User size={18} /></span>}
    </div>
);
const Channels = ({ socials = {} }) => (
    <div className="flex gap-1">
        {SOCIALS.map(([k, label, bg]) => (
            <span key={k} title={socials[k] ? `${label}: ${socials[k]}` : `${label}: not added`} className={`h-2 w-5 rounded-full ${socials[k] ? bg : 'bg-slate-200'}`} />
        ))}
    </div>
);

// ── Channel check (verify on the server: src/influencers/verify.js) ─────────
const compact = (n) => (typeof n === 'number' ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : '—');
const exact = (n) => (typeof n === 'number' ? n.toLocaleString() : '');
const CHECK = {
    found: ['Exists', 'bg-emerald-50 text-emerald-700 ring-emerald-200', CheckCircle2],
    private: ['Private account', 'bg-amber-50 text-amber-700 ring-amber-200', Lock],
    not_found: ['Not found', 'bg-rose-50 text-rose-700 ring-rose-200', XCircle],
    unavailable: ['Could not check', 'bg-slate-100 text-slate-600 ring-slate-200', HelpCircle],
    manual: ['Check by hand', 'bg-slate-100 text-slate-600 ring-slate-200', ExternalLink],
    error: ['Check failed', 'bg-rose-50 text-rose-700 ring-rose-200', AlertTriangle]
};
const Stat = ({ label, value, title }) => (
    <div className="min-w-0"><p className="text-[11px] text-slate-400">{label}</p><p className="truncate text-base font-bold tabular-nums text-slate-900" title={title}>{value}</p></div>
);

/** More from the YouTube check (2026-11-26): the channel's details, its category against theirs, and the latest uploads. */
const ago = (d) => {
    if (!d) return '';
    const days = Math.floor((Date.now() - new Date(d)) / 864e5);
    return days < 1 ? 'today' : days < 30 ? `${days}d ago` : days < 365 ? `${Math.floor(days / 30)}mo ago` : `${Math.floor(days / 365)}y ago`;
};
function YouTubeMore({ r, stated }) {
    const perVideo = r.views && r.posts ? Math.round(r.views / r.posts) : null;
    const lastUpload = r.recentVideos?.[0]?.publishedAt;
    const catMatch = r.category && stated ? r.category === stated : null;
    return (
        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Avg views / video" value={compact(perVideo)} title={exact(perVideo)} />
                <Stat label="Avg views · last 6" value={r.avgRecentViews != null ? compact(r.avgRecentViews) : '—'} title={exact(r.avgRecentViews)} />
                <Stat label="Engagement" value={r.engagement != null ? `${r.engagement}%` : '—'} title="Likes + comments per view, latest videos" />
                <Stat label="Last upload" value={lastUpload ? ago(lastUpload) : '—'} title={lastUpload ? new Date(lastUpload).toLocaleString() : ''} />
            </dl>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {r.createdAt && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Since {new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>}
                {r.country && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{r.country}</span>}
                {r.category && (
                    <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${catMatch === false ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>
                        YouTube: {r.category}{catMatch === false ? ` · they chose ${stated}` : catMatch ? ' · matches' : ''}
                    </span>
                )}
                {(r.topics || []).filter((t) => t !== r.category).map((t) => <span key={t} className="rounded-full bg-slate-50 px-2 py-0.5 text-slate-500 ring-1 ring-slate-200">{t}</span>)}
                {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline">Open channel <ExternalLink size={11} /></a>}
            </div>
            {r.description && <details className="text-xs"><summary className="cursor-pointer font-semibold text-slate-600">Channel description</summary><p className="mt-1.5 whitespace-pre-line text-slate-600">{r.description}</p></details>}
            {r.recentVideos?.length > 0 ? (
                <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Latest videos</p>
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
                        {r.recentVideos.map((v) => (
                            <li key={v.id}>
                                <a href={v.url} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-lg ring-1 ring-slate-200 transition hover:ring-indigo-300">
                                    {v.thumbnail ? <img src={v.thumbnail} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-video w-full object-cover" /> : <span className="block aspect-video bg-slate-100" />}
                                    <span className="block p-2">
                                        <span className="line-clamp-2 text-xs font-semibold text-slate-800 group-hover:text-indigo-700">{v.title}</span>
                                        <span className="mt-1 block text-[11px] text-slate-500"><b className="tabular-nums text-slate-700">{compact(v.views)}</b> views · {ago(v.publishedAt)}</span>
                                    </span>
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : r.recentVideos === undefined ? <p className="text-xs text-slate-400">Verify again to see the latest videos and engagement.</p> : null}
        </div>
    );
}

function ChannelCheck({ i, canVerify, onChanged }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const v = i.verification;
    const run = async () => {
        setBusy(true); setError('');
        try { onChanged((await api.post(`/admin/influencers/${i._id}/verify`)).data); }
        catch (e) { setError(e.response?.data?.message || 'The check did not finish. Try again.'); }
        finally { setBusy(false); }
    };
    return (
        <section>
            <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Channel check</h3>
                {canVerify && (
                    <button type="button" onClick={run} disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60">
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <ScanSearch size={13} />} {busy ? 'Checking…' : v ? 'Verify again' : 'Verify data'}
                    </button>
                )}
            </div>
            {error && <p role="alert" className="mb-2 text-sm text-rose-600">{error}</p>}
            {!v ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 ring-1 ring-slate-200">
                    {canVerify ? 'Not checked yet. Verify data looks up each channel: whether it exists, followers, posts and views.' : 'Not checked yet. A super admin can verify the channels.'}
                </p>
            ) : (
                <div className="space-y-3">
                    {/* Total reach against what they said. */}
                    <div className={`flex items-start gap-3 rounded-xl p-3 text-sm ring-1 ${v.audienceMatch === 'lower' ? 'bg-amber-50 text-amber-800 ring-amber-200' : v.audienceMatch === 'ok' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-slate-50 text-slate-600 ring-slate-200'}`}>
                        {v.audienceMatch === 'lower' ? <AlertTriangle size={17} className="mt-0.5 shrink-0" /> : <ShieldCheck size={17} className="mt-0.5 shrink-0" />}
                        <p>
                            <span className="font-bold">{v.totalFollowers != null ? `${compact(v.totalFollowers)} followers found` : 'No follower count found'}</span>
                            {i.profile?.audienceSize && <> · they said {i.profile.audienceSize}.</>}
                            {v.audienceMatch === 'lower' && ' The real audience is lower than stated.'}
                            {v.audienceMatch === 'ok' && ' Matches what they stated.'}
                        </p>
                    </div>
                    {SOCIALS.map(([k, label, bg]) => {
                        const r = v.results?.[k];
                        if (!r) return null;
                        const [text, cls, Icon] = CHECK[r.status] || CHECK.error;
                        const hasNumbers = r.status === 'found' || r.status === 'private';
                        return (
                            <div key={k} className="rounded-xl p-3 ring-1 ring-slate-200">
                                <div className="flex items-center gap-3">
                                    {r.picture ? <img src={r.picture} alt="" referrerPolicy="no-referrer" className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
                                        : <span className={`h-9 w-9 shrink-0 rounded-full ${bg} opacity-90`} />}
                                    <div className="min-w-0 flex-1">
                                        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-800">
                                            {label}{r.name ? <span className="truncate font-normal text-slate-500">· {r.name}</span> : null}
                                            {r.verified && <BadgeCheck size={14} className="shrink-0 text-sky-500" aria-label="Verified account" />}
                                        </p>
                                        {r.handle && <p className="truncate text-xs text-slate-400">{r.handle}</p>}
                                    </div>
                                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${cls}`}><Icon size={12} /> {text}</span>
                                </div>
                                {hasNumbers && (
                                    <div className="mt-3 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                                        <Stat label={k === 'youtube' ? 'Subscribers' : 'Followers'} value={r.followersHidden ? 'Hidden' : `${r.approximate ? '≈' : ''}${compact(r.followers)}`} title={exact(r.followers)} />
                                        <Stat label={k === 'youtube' ? 'Videos' : 'Posts'} value={compact(r.posts)} title={exact(r.posts)} />
                                        {k === 'youtube' ? <Stat label="Total views" value={compact(r.views)} title={exact(r.views)} /> : <Stat label="Following" value={compact(r.following)} title={exact(r.following)} />}
                                    </div>
                                )}
                                {k === 'youtube' && r.status === 'found' && <YouTubeMore r={r} stated={i.profile?.category} />}
                                {r.message && <p className="mt-2 text-xs text-slate-500">{r.message}</p>}
                                {r.url && !hasNumbers && <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">Open link <ExternalLink size={11} /></a>}
                            </div>
                        );
                    })}
                    <p className="text-[11px] text-slate-400">Checked {new Date(v.checkedAt).toLocaleString()}{v.checkedBy?.name ? ` by ${v.checkedBy.name}` : ' automatically when sent'}.</p>
                </div>
            )}
        </section>
    );
}

function Detail({ i, onClose, onChanged }) {
    // Approving and rejecting is a super admin's alone; other admins can only look.
    const { admin } = useAuth();
    const canDecide = admin?.role === 'superadmin';
    const [busy, setBusy] = useState('');
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [error, setError] = useState('');
    const p = i.profile || {};
    const age = ageOf(p.dob);
    // The creator's pass: their main channel as last checked (YouTube first, then Instagram), else the profile as sent.
    const checked = i.verification?.results || {};
    const linked = ['youtube', 'instagram', 'linkedin', 'facebook'].filter((k) => p.socials?.[k]);
    const pass = checked.youtube?.status === 'found' ? ['youtube', checked.youtube]
        : ['found', 'private'].includes(checked.instagram?.status) ? ['instagram', checked.instagram]
            : [linked[0] || 'youtube', { name: p.channelName || i.name, picture: p.logo, category: p.category, url: p.socials?.[linked[0]] || i._id, handle: (p.socials?.[linked[0]] || '').replace(/^https?:\/\/(www\.)?/, '') }, false];

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const decide = async (action) => {
        setError('');
        if (action === 'reject' && reason.trim().length < 5) { setError('Tell the influencer why, in a few words.'); return; }
        setBusy(action);
        try {
            const r = action === 'suspend' || action === 'reactivate'
                ? await api.post(`/admin/influencers/${i._id}/active`, { active: action === 'reactivate' })
                : await api.post(`/admin/influencers/${i._id}/${action}`, action === 'reject' ? { reason: reason.trim() } : {});
            onChanged(r.data);
            setRejecting(false); setReason('');
        } catch (e) { setError(e.response?.data?.message || 'That did not work. Try again.'); }
        finally { setBusy(''); }
    };

    return (
        <div className="fixed inset-0 z-[120] bg-slate-50">
            <div role="dialog" aria-modal="true" aria-labelledby="inf-title"
                className="flex h-full w-full flex-col">
                <div className="border-b border-slate-200 bg-white"><div className="flex w-full items-start gap-4 p-5 sm:px-8 sm:py-6 2xl:px-12">
                    <Logo i={i} size="h-16 w-16" />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><h2 id="inf-title" className="line-clamp-2 break-words text-lg font-bold text-slate-900 sm:truncate">{p.channelName || i.name}</h2><Badge status={i.status} /></div>
                        <p className="mt-0.5 text-sm text-slate-500">{i.name}{p.category ? ` · ${p.category}` : ''}{p.audienceSize ? ` · ${p.audienceSize}` : ''}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={20} /></button>
                </div></div>

                <div className="flex-1 overflow-y-auto"><div className="w-full space-y-7 p-5 sm:px-8 sm:py-8 2xl:px-12">
                    {i.status === 'rejected' && i.rejectionReason && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><span className="font-semibold">Rejected{i.decidedBy ? ` by ${i.decidedBy.name}` : ''}:</span> {i.rejectionReason}</div>
                    )}
                    {i.active === false && (
                        <div className="rounded-xl border border-slate-300 bg-slate-100 p-3 text-sm text-slate-700"><b>Suspended.</b> They can’t sign in until a super admin reactivates the account.</div>
                    )}
                    {i.changedAfterApproval && (
                        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                            <p><b>Added after approval:</b> {i.changedAfterApproval.fields.join(', ')} · {when(i.changedAfterApproval.at)}. Check the new channel{i.changedAfterApproval.fields.length > 1 ? 's' : ''} below.</p>
                            {canDecide && <button type="button" onClick={() => decide('approve')} disabled={!!busy} className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60">{busy === 'approve' ? 'Saving…' : 'Mark reviewed'}</button>}
                        </div>
                    )}
                    {i.status === 'approved' && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Approved {when(i.decidedAt)}{i.decidedBy ? ` by ${i.decidedBy.name}` : ''}. Their dashboard is open.</div>
                    )}

                    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] 2xl:gap-10">
                    <div className="min-w-0 space-y-7">
                        <CreatorPass ch={{ ...pass[1], name: pass[1].name || p.channelName || i.name }} platform={pass[0]} others={linked.filter((k) => k !== pass[0])} verified={pass[2] !== false} cut="#f8fafc" />
                        {p.bio && (
                            <section>
                                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">About</h3>
                                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{p.bio}</p>
                            </section>
                        )}
                    <section>
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Social channels</h3>
                        <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
                            {SOCIALS.map(([k, label, bg]) => {
                                const url = p.socials?.[k];
                                return (
                                    <li key={k} className="flex items-center gap-3 px-3 py-2.5">
                                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${url ? bg : 'bg-slate-200'}`} />
                                        <span className="w-20 shrink-0 text-sm font-semibold text-slate-700">{label}</span>
                                        {url ? (
                                            <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-1 text-sm text-indigo-600 hover:underline">
                                                <span className="truncate">{url.replace(/^https?:\/\/(www\.)?/, '')}</span> <ExternalLink size={13} className="shrink-0" />
                                            </a>
                                        ) : <span className="text-sm text-slate-400">Not added</span>}
                                    </li>
                                );
                            })}
                            {(p.otherLinks || []).map((o, n) => (
                                <li key={`other-${n}`} className="flex items-center gap-3 px-3 py-2.5">
                                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-500" />
                                    <span className="w-20 shrink-0 truncate text-sm font-semibold text-slate-700" title={o.name}>{o.name}</span>
                                    <a href={o.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-1 text-sm text-indigo-600 hover:underline">
                                        <span className="truncate">{o.url.replace(/^https?:\/\/(www\.)?/, '')}</span> <ExternalLink size={13} className="shrink-0" />
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section>
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Personal details</h3>
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                            {[
                                [Mail, 'Email', i.email],
                                [Phone, 'Mobile', i.phone],
                                // Only what was asked (2026-11-27): older applications may still carry date of birth, gender or languages.
                                [MapPin, 'Location', [p.taluk || p.city, p.district, p.state, p.pincode].filter(Boolean).join(', '), true],
                                [CalendarDays, 'Date of birth', p.dob ? `${when(p.dob)}${age != null ? ` (${age})` : ''}` : ''],
                                [User, 'Gender', p.gender],
                                [Languages, 'Languages', p.languages]
                            ].filter(([, , v]) => v).map(([Icon, k, v, wide]) => (
                                <div key={k} className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
                                    <dt className="flex items-center gap-1.5 text-xs text-slate-400"><Icon size={12} /> {k}</dt>
                                    <dd className={`font-medium text-slate-800 ${wide ? 'break-words' : 'truncate'}`} title={String(v)}>{v}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    <section className="text-xs text-slate-400">Signed up {when(i.createdAt)} · Sent {when(i.submittedAt)} · Last sign-in {when(i.lastLoginAt)}</section>
                    </div>
                    <div className="min-w-0"><ChannelCheck i={i} canVerify={canDecide} onChanged={onChanged} /></div>
                    </div>
                </div></div>

                {i.status !== 'incomplete' && !canDecide && (
                    <p className="border-t border-slate-200 bg-white p-4 text-center text-sm text-slate-500 sm:p-5">Only a super admin can approve or reject applications.</p>
                )}
                {i.status !== 'incomplete' && canDecide && (
                    <div className="border-t border-slate-200 bg-white"><div className="w-full p-4 sm:px-8 sm:py-5 2xl:px-12">
                        {error && <p role="alert" className="mb-3 text-sm font-medium text-rose-600">{error}</p>}
                        {rejecting ? (
                            <div className="space-y-3">
                                <label htmlFor="reject-reason" className="block text-sm font-semibold text-slate-700">Why are you rejecting it? The influencer will see this.</label>
                                <textarea id="reject-reason" autoFocus rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" placeholder="e.g. The YouTube link does not open. Please check it." />
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => { setRejecting(false); setError(''); }} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                                    <button type="button" onClick={() => decide('reject')} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60">
                                        {busy === 'reject' && <Loader2 size={15} className="animate-spin" />} Reject application
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                <button type="button" onClick={() => decide(i.active === false ? 'reactivate' : 'suspend')} disabled={!!busy} className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-60 sm:mr-auto">
                                    {busy === 'suspend' || busy === 'reactivate' ? <Loader2 size={15} className="animate-spin" /> : null} {i.active === false ? 'Reactivate account' : 'Suspend account'}
                                </button>
                                {i.status !== 'rejected' && (
                                    <button type="button" onClick={() => setRejecting(true)} disabled={!!busy} className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-60">
                                        <XCircle size={16} /> {i.status === 'approved' ? 'Revoke access' : 'Reject'}
                                    </button>
                                )}
                                {i.status !== 'approved' && (
                                    <button type="button" onClick={() => decide('approve')} disabled={!!busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-60">
                                        {busy === 'approve' ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Approve & open dashboard
                                    </button>
                                )}
                            </div>
                        )}
                    </div></div>
                )}
            </div>
        </div>
    );
}

export default function InfluencerApplications() {
    // A link from the dashboard or a creator's page picks the tab, the search and who to open (2026-12-16).
    const [params] = useSearchParams();
    const [tab, setTab] = useState(TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'pending');
    const [q, setQ] = useState(params.get('q') || '');
    const [query, setQuery] = useState(params.get('q') || '');
    const [data, setData] = useState({ influencers: [], counts: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [openId, setOpenId] = useState(params.get('open') || null);   // opens once that influencer is in the list
    const [page, setPage] = useState(1);

    // Search as they type, after a short pause.
    useEffect(() => { const t = setTimeout(() => { setPage(1); setQuery(q.trim()); }, 300); return () => clearTimeout(t); }, [q]);

    const load = useCallback(() => {
        setLoading(true); setError('');
        api.get('/admin/influencers', { params: { status: tab === 'all' ? undefined : tab, q: query || undefined, page } })
            .then((r) => setData((d) => (page > 1 ? { ...r.data, influencers: [...d.influencers, ...r.data.influencers] } : r.data)))
            .catch((e) => setError(e.response?.data?.message || 'Could not load applications.'))
            .finally(() => setLoading(false));
    }, [tab, query, page]);
    useEffect(() => { load(); }, [load]);

    const open = useMemo(() => data.influencers.find((x) => x._id === openId) || null, [data, openId]);
    const onChanged = (row) => {
        setData((d) => ({ ...d, influencers: d.influencers.map((x) => (x._id === row._id ? row : x)) }));
        window.dispatchEvent(new Event('admin-influencers-changed'));
        if (page === 1) load();
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Applications</h1>
                </div>
                <button type="button" onClick={() => (page === 1 ? load() : setPage(1))} className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 sm:self-auto">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div role="tablist" aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                    {TABS.map(([id, label, Icon]) => {
                        const on = tab === id;
                        const n = data.counts?.[id];
                        return (
                            <button key={id} type="button" role="tab" aria-selected={on} onClick={() => { setPage(1); setTab(id); }}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${on ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                                <Icon size={15} /> {label}
                                {n > 0 && <span className={`rounded-full px-1.5 text-[11px] ${on ? 'bg-white/20' : id === 'pending' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'}`}>{n}</span>}
                            </button>
                        );
                    })}
                </div>
                <div className="relative w-full lg:w-72">
                    <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search name, email, channel" aria-label="Search influencers"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100" />
                </div>
            </div>

            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                {loading && !data.influencers.length ? (
                    <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>
                ) : !data.influencers.length ? (
                    <div className="px-6 py-20 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Megaphone size={22} /></span>
                        <p className="mt-4 font-semibold text-slate-800">{query ? 'No influencers match your search' : tab === 'pending' ? 'No applications waiting' : 'Nothing here yet'}</p>
                        <p className="mt-1 text-sm text-slate-500">{tab === 'pending' && !query ? 'New applications appear here as influencers send them.' : 'Try another filter.'}</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {data.influencers.map((i) => (
                            <li key={i._id}>
                                <button type="button" onClick={() => setOpenId(i._id)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-slate-50 focus:bg-indigo-50/50 focus:outline-none sm:px-5">
                                    <Logo i={i} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold text-slate-900">{i.profile?.channelName || i.name}</p>
                                        <p className="truncate text-sm text-slate-500">{i.name} · {i.email}</p>
                                    </div>
                                    <div className="hidden w-36 shrink-0 md:block">
                                        <p className="truncate text-sm text-slate-700">{i.profile?.category || '—'}</p>
                                        <p className="truncate text-xs text-slate-400">{i.profile?.audienceSize || ''}</p>
                                    </div>
                                    <div className="hidden shrink-0 sm:block"><Channels socials={i.profile?.socials} /></div>
                                    <p className="hidden w-24 shrink-0 text-right text-xs text-slate-400 lg:block">{when(i.submittedAt || i.createdAt)}</p>
                                    {i.active === false && <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">Suspended</span>}
                                    {i.changedAfterApproval && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">New channel</span>}
                                    <Badge status={i.status} />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {data.hasMore && <div className="border-t border-slate-100 p-3 text-center"><button type="button" onClick={() => setPage((n) => n + 1)} disabled={loading} className="rounded-xl px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">{loading ? 'Loading…' : 'Load more'}</button></div>}
            </div>

            {open && <Detail i={open} onClose={() => setOpenId(null)} onChanged={onChanged} />}
        </div>
    );
}
