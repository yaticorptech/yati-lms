/**
 * Admin → Influencers → Creators → one creator (2026-12-16). Their dashboard as they see it (earned, paid,
 * pending, quotes and where each one stands), their profile and channels, and what they did in the portal.
 * A super admin can edit their details, suspend the account or delete it; other admins can read.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    AlertTriangle, ArrowLeft, ArrowRight, Ban, CalendarDays, CheckCircle2, ClipboardCheck, ExternalLink, Eye, FileSignature, History, IndianRupee,
    Landmark, Loader2, Mail, MapPin, MonitorUp, PenLine, Phone, RotateCcw, Save, Star, Trash2, Wallet, X
} from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import ConfirmDialog from '../../components/ConfirmDialog';
import { StageBadge, compact, inr, platformText, priceLine, when } from './quoteShared';
import { ActivityLine, Avatar, StatusBadge, ago, quoteLink, shortDate } from './creatorShared';
import { SplitBar } from './charts';
import { canOpenDashboard, openCreatorDashboard } from './openDashboard';

const SOCIALS = [['youtube', 'YouTube'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['facebook', 'Facebook']];
const panel = 'rounded-2xl bg-white ring-1 ring-slate-200';
const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-60 focus:outline-none focus-visible:ring-4';
const field = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100';
const Eyebrow = ({ icon: Icon, children }) => <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">{Icon && <Icon size={13} />}{children}</h2>;
const Fact = ({ k, children }) => <div className="min-w-0"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</dt><dd className="mt-0.5 text-sm font-medium break-words text-slate-800">{children || '—'}</dd></div>;

// ── Edit details: every section on one page, already filled in ──────────────
function Input({ id, label, error, hint, ...rest }) {
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</label>
            <input id={id} aria-invalid={!!error} className={`${field} ${error ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100' : ''} ${rest.disabled ? 'bg-slate-50 text-slate-500' : ''}`} {...rest} />
            {error ? <p className="mt-1 text-xs font-medium text-rose-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
        </div>
    );
}

function EditDetails({ creator, options, onClose, onSaved }) {
    const p = creator.profile || {};
    const [f, setF] = useState({
        name: creator.name || '', phone: creator.phone || '', channelName: p.channelName || '', category: p.category || '', audienceSize: p.audienceSize || '', bio: p.bio || '',
        socials: Object.fromEntries(SOCIALS.map(([k]) => [k, p.socials?.[k] || ''])),
        pincode: p.pincode || '', city: p.city || '', district: p.district || '', state: p.state || '', languages: p.languages || ''
    });
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [busy, onClose]);
    const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); };
    const setSocial = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, socials: { ...x.socials, [k]: v } })); setErrors((x) => ({ ...x, [`socials.${k}`]: '' })); };
    const save = async (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        try {
            // What this form doesn't show (date of birth, gender, other links…) is sent back as it is, so it is kept.
            const { logo: _logo, ...kept } = p;   // the logo is theirs to upload, and can be a large image
            onSaved((await api.put(`/admin/influencers/creators/${creator._id}`, { ...kept, ...f })).data);
        } catch (err) {
            const d = err.response?.data || {};
            setErrors(d.errors || {});
            setError(d.message || 'Could not save. Try again.');
        } finally { setBusy(false); }
    };
    const pick = (id, label, key, list) => (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</label>
            <select id={id} value={f[key]} onChange={set(key)} className={field}><option value="">Not set</option>{list.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            {errors[key] && <p className="mt-1 text-xs font-medium text-rose-600">{errors[key]}</p>}
        </div>
    );
    const Section = ({ title, children }) => <fieldset className="space-y-3 border-t border-slate-100 pt-5 first:border-t-0 first:pt-0"><legend className="float-left mb-3 w-full text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</legend><div className="clear-both grid gap-3 sm:grid-cols-2">{children}</div></fieldset>;
    return (
        <div className="fixed inset-0 z-[120] flex justify-end bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="edit-title" className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <div><h2 id="edit-title" className="text-lg font-bold text-slate-900">Edit details</h2><p className="text-sm text-slate-500">{creator.profile?.channelName || creator.name}</p></div>
                    <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={20} /></button>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6 custom-scrollbar">
                    {Section({ title: 'Account', children: <>
                        <Input id="e-name" label="Full name" value={f.name} onChange={set('name')} maxLength={80} error={errors.name} autoFocus />
                        <Input id="e-phone" label="Mobile number" value={f.phone} onChange={set('phone')} inputMode="tel" maxLength={20} error={errors.phone} />
                        <div className="sm:col-span-2"><Input id="e-email" label="Email" value={creator.email} disabled readOnly hint="Their Google sign-in. It can’t be changed here." /></div>
                    </> })}
                    {Section({ title: 'Channel', children: <>
                        <div className="sm:col-span-2"><Input id="e-channel" label="Channel or brand name" value={f.channelName} onChange={set('channelName')} maxLength={80} error={errors.channelName} /></div>
                        {pick('e-cat', 'Category', 'category', options?.categories || [])}
                        {pick('e-aud', 'Audience size', 'audienceSize', options?.audience || [])}
                        <div className="sm:col-span-2">
                            <label htmlFor="e-bio" className="mb-1.5 block text-xs font-semibold text-slate-600">About</label>
                            <textarea id="e-bio" rows={3} maxLength={600} value={f.bio} onChange={set('bio')} className={`${field} resize-y`} />
                        </div>
                    </> })}
                    {Section({ title: 'Channel links', children: SOCIALS.map(([k, label]) => (
                        <div key={k} className="sm:col-span-2"><Input id={`e-${k}`} label={label} value={f.socials[k]} onChange={setSocial(k)} inputMode="url" maxLength={300} placeholder={`${label} link`} error={errors[`socials.${k}`]} /></div>
                    )) })}
                    {Section({ title: 'Location', children: <>
                        <Input id="e-pin" label="Pincode" value={f.pincode} onChange={set('pincode')} inputMode="numeric" maxLength={6} error={errors.pincode} />
                        <Input id="e-city" label="City" value={f.city} onChange={set('city')} maxLength={80} />
                        <Input id="e-district" label="District" value={f.district} onChange={set('district')} maxLength={80} error={errors.district} />
                        <Input id="e-state" label="State" value={f.state} onChange={set('state')} maxLength={80} error={errors.state} />
                        <div className="sm:col-span-2"><Input id="e-lang" label="Languages" value={f.languages} onChange={set('languages')} maxLength={120} placeholder="English, Hindi, Kannada" /></div>
                    </> })}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
                    {error && <p role="alert" className="w-full text-sm font-medium text-rose-600 sm:mr-auto sm:w-auto">{error}</p>}
                    <button type="button" onClick={onClose} disabled={busy} className={`${btn} text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-200`}>Cancel</button>
                    <button type="submit" disabled={busy} className={`${btn} bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 focus-visible:ring-indigo-200`}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save</button>
                </div>
            </form>
        </div>
    );
}

// ── Delete account ──────────────────────────────────────────────────────────
function DeleteAccount({ creator, onClose, onDeleted }) {
    const [busy, setBusy] = useState(false);
    const [stop, setStop] = useState(null);   // { code, message } from the server: UNPAID blocks, OPEN_QUOTES asks again
    const name = creator.profile?.channelName || creator.name;
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [busy, onClose]);
    const remove = async (force) => {
        setBusy(true);
        try { onDeleted((await api.delete(`/admin/influencers/creators/${creator._id}`, { params: force ? { force: 1 } : {} })).data); }
        catch (err) { setStop({ code: err.response?.data?.code || 'ERROR', message: err.response?.data?.message || 'Could not delete the account. Try again.' }); }
        finally { setBusy(false); }
    };
    const blocked = stop?.code === 'UNPAID';
    const force = stop?.code === 'OPEN_QUOTES';
    return (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="del-title" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="p-6 text-center">
                    <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${blocked ? 'bg-amber-100 text-amber-600' : 'bg-rose-100 text-rose-600'}`}>{blocked ? <IndianRupee size={26} /> : <Trash2 size={26} />}</span>
                    <h2 id="del-title" className="mt-4 text-lg font-bold text-slate-900">{blocked ? 'Pay this creator first' : `Delete ${name}’s account?`}</h2>
                    {stop
                        ? <p role="alert" className="mt-2 text-sm text-slate-600">{stop.message}</p>
                        : <p className="mt-2 text-sm text-slate-500">They will no longer be able to sign in, and this can’t be undone. Their finished quotes and payment records are kept.</p>}
                    {force && <p className="mt-2 text-sm text-slate-500">Finished quotes and payment records are kept.</p>}
                </div>
                <div className="flex flex-col-reverse gap-3 px-6 pb-6 sm:flex-row">
                    <button type="button" onClick={onClose} disabled={busy} autoFocus className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{blocked ? 'Close' : 'Keep account'}</button>
                    {blocked
                        ? <Link to="/influencers/videos?tab=payment_pending" className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-center text-sm font-bold text-white hover:bg-indigo-700">Open payments</Link>
                        : <button type="button" onClick={() => remove(force)} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60">{busy && <Loader2 size={15} className="animate-spin" />} {force ? 'Close quotes and delete' : stop ? 'Try again' : 'Delete account'}</button>}
                </div>
            </div>
        </div>
    );
}

// ── The page ────────────────────────────────────────────────────────────────
export default function CreatorView() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { admin } = useAuth();
    const superAdmin = admin?.role === 'superadmin';
    const [opening, setOpening] = useState(false);
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [mode, setMode] = useState('');   // edit | delete | suspend
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');

    const load = useCallback(() => {
        setLoading(true); setError('');
        api.get(`/admin/influencers/creators/${id}`)
            .then((r) => setData(r.data))
            .catch((e) => setError(e.response?.status === 404 ? 'This creator’s account no longer exists.' : e.response?.data?.message || 'Could not load this creator.'))
            .finally(() => setLoading(false));
    }, [id]);
    useEffect(() => { load(); }, [load]);

    const back = <Link to="/influencers/creators" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-indigo-700"><ArrowLeft size={15} /> Creators</Link>;
    if (!data) {
        return (
            <div className="space-y-6">
                {back}
                {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
                    : <div className="space-y-5" aria-busy="true"><div className="h-36 animate-pulse rounded-2xl bg-slate-200/60" /><div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" /></div>}
            </div>
        );
    }

    const c = data.creator;
    const p = c.profile || {};
    const s = data.summary;
    const title = p.channelName || c.name;
    // Their own portal in a new tab, read-only (openDashboard.js).
    const openDashboard = async () => {
        setOpening(true); setError('');
        try { await openCreatorDashboard(c._id); } catch (e) { setError(e.message); } finally { setOpening(false); }
    };
    const setActive = async (active) => {
        setBusy(true); setError('');
        try {
            await api.post(`/admin/influencers/${c._id}/active`, { active });
            setMode(''); setNote(active ? 'The account is active again.' : 'The account is suspended. They can’t sign in.');
            window.dispatchEvent(new Event('admin-influencers-changed'));
            load();
        } catch (e) { setMode(''); setError(e.response?.data?.message || 'Could not change the account.'); }
        finally { setBusy(false); }
    };

    return (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-70' : ''}`}>
            {back}
            {note && <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} className="shrink-0" /><span className="flex-1">{note}</span><button type="button" onClick={() => setNote('')} aria-label="Dismiss" className="rounded p-1 hover:bg-emerald-100"><X size={14} /></button></div>}
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

            {/* Who they are */}
            <section className={`${panel} p-5 sm:p-6`}>
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                        <Avatar src={p.logo || c.googlePicture} name={title} size="h-12 w-12 sm:h-16 sm:w-16" round="rounded-2xl" />
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><h1 className="max-w-full min-w-0 text-xl font-bold tracking-tight break-words text-slate-900 sm:text-2xl">{title}</h1><StatusBadge status={c.status} active={c.active} /></div>
                            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                                {p.channelName && <span>{c.name}</span>}
                                <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-1.5 break-all hover:text-indigo-700"><Mail size={13} className="text-slate-400" />{c.email}</a>
                                <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 hover:text-indigo-700"><Phone size={13} className="text-slate-400" />{c.phone}</a>
                            </p>
                            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1.5"><CalendarDays size={12} /> Joined {shortDate(c.createdAt)}</span>
                                <span className="inline-flex items-center gap-1.5"><Eye size={12} /> Last seen {ago(c.lastSeenAt)}</span>
                                <span>{s.signins30} sign-in{s.signins30 === 1 ? '' : 's'} in 30 days</span>
                            </p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        {canOpenDashboard(admin) && <button type="button" onClick={openDashboard} disabled={!c.active || opening} title={c.active ? 'Their own portal in a new tab, read-only' : 'Reactivate the account to open its dashboard'} className={`${btn} col-span-2 bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 focus-visible:ring-indigo-200`}>{opening ? <Loader2 size={15} className="animate-spin" /> : <MonitorUp size={15} />} Open dashboard</button>}
                        <Link to={`/influencers/applications?tab=${c.status}&q=${encodeURIComponent(c.email)}&open=${c._id}`} className={`${btn} text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-200`}><ClipboardCheck size={15} /> Application</Link>
                        {superAdmin && <button type="button" onClick={() => setMode('edit')} className={`${btn} text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50 focus-visible:ring-indigo-100`}><PenLine size={15} /> Edit details</button>}
                        {superAdmin && (c.active
                            ? <button type="button" onClick={() => setMode('suspend')} className={`${btn} text-amber-700 ring-1 ring-amber-200 hover:bg-amber-50 focus-visible:ring-amber-100`}><Ban size={15} /> Suspend</button>
                            : <button type="button" onClick={() => setActive(true)} disabled={busy} className={`${btn} text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 focus-visible:ring-emerald-100`}>{busy ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Reactivate</button>)}
                        {superAdmin && <button type="button" onClick={() => setMode('delete')} className={`${btn} text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 focus-visible:ring-rose-100`}><Trash2 size={15} /> Delete</button>}
                    </div>
                </div>
                {c.status === 'rejected' && c.rejectionReason && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200"><b>Rejected:</b> {c.rejectionReason}</p>}
                {c.changedAfterApproval && <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> Added after approval: {c.changedAfterApproval.fields.join(', ')}. Check the new channel in their application.</p>}
            </section>

            {/* Their dashboard, as the creator sees it */}
            <section className={panel} aria-labelledby="cv-dash">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <Eyebrow icon={Wallet}><span id="cv-dash">Their dashboard</span></Eyebrow>
                    <span className="text-xs text-slate-400">What {c.name.split(' ')[0]} sees in the studio</span>
                </div>
                <div className="grid grid-cols-1 *:min-w-0 lg:grid-cols-12">
                    <div className="border-b border-slate-100 p-5 sm:p-6 lg:col-span-5 lg:border-r lg:border-b-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Earned so far</p>
                        <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums text-slate-900">{inr(s.earned)}</p>
                        <div className="mt-4"><SplitBar caption="Paid and pending amounts" parts={[{ label: 'Paid', value: s.paid, className: 'bg-emerald-500' }, { label: 'Payment pending', value: s.pending, className: 'bg-amber-400' }]} /></div>
                        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                            <div><dt className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Paid</dt><dd className="font-bold tabular-nums text-slate-900">{inr(s.paid)}</dd></div>
                            <div><dt className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-sm bg-amber-400" /> Payment pending</dt><dd className={`font-bold tabular-nums ${s.pending ? 'text-amber-700' : 'text-slate-900'}`}>{inr(s.pending)}</dd></div>
                        </dl>
                        {s.pending > 0 && !c.payout && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">No UPI or bank details yet — this can’t be paid until they add them.</p>}
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-5 sm:grid-cols-3 sm:p-6 lg:col-span-7">
                        {[
                            ['Quotes', s.total, `${s.active} in progress`],
                            ['Videos verified', s.videos, s.views ? `${compact(s.views)} verified views` : 'none counted yet'],
                            ['In the pipeline', inr(s.pipeline), 'approved quotes, at their estimate'],
                            ['Average rating', s.avgStars ? <span className="inline-flex items-center gap-1">{s.avgStars}<Star size={18} className="fill-amber-400 text-amber-400" /></span> : '—', 'from verified videos'],
                            ['Followers', typeof c.verification?.totalFollowers === 'number' ? compact(c.verification.totalFollowers) : '—', 'across checked channels'],
                            ['Audience (stated)', p.audienceSize || '—', p.category || 'no category']
                        ].map(([k, v, sub]) => (
                            <div key={k} className="min-w-0"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</dt><dd className="mt-1 text-xl font-bold tracking-tight break-words tabular-nums text-slate-900 sm:text-2xl">{v}</dd><p className="text-xs text-slate-500 sm:truncate">{sub}</p></div>
                        ))}
                    </dl>
                </div>
            </section>

            <div className="grid grid-cols-1 gap-5 *:min-w-0 lg:grid-cols-12">
                {/* Their quotes */}
                <section className={`${panel} overflow-hidden lg:col-span-7`} aria-labelledby="cv-quotes">
                    <div className="px-5 py-4 sm:px-6"><Eyebrow icon={FileSignature}><span id="cv-quotes">Quotes and videos · {data.quotes.length}</span></Eyebrow></div>
                    {data.quotes.length ? (
                        <ul className="divide-y divide-slate-100 border-t border-slate-100">
                            {data.quotes.map((q) => (
                                <li key={q._id}>
                                    <Link to={quoteLink(q)} className="group flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50 focus:bg-indigo-50/50 focus:outline-none sm:px-6">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-slate-900">{q.productName} <span className="font-mono text-xs font-normal text-slate-400">{q.number}</span></p>
                                            <p className="truncate text-xs text-slate-500">{platformText(q)} · {q.payout?.amount != null ? inr(q.payout.amount) : priceLine(q.pricing)} · {when(q.createdAt)}</p>
                                        </div>
                                        <StageBadge stage={q.stage} />
                                        <ArrowRight size={14} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">{c.status === 'approved' ? 'No quotes yet. They haven’t started a campaign.' : 'Quotes start once the application is approved.'}</p>}
                </section>

                <div className="space-y-5 lg:col-span-5">
                    {/* Profile and channels */}
                    <section className={`${panel} p-5 sm:p-6`} aria-labelledby="cv-profile">
                        <Eyebrow icon={MapPin}><span id="cv-profile">Profile</span></Eyebrow>
                        {p.bio && <p className="mt-3 text-sm leading-relaxed text-slate-600">{p.bio}</p>}
                        <dl className="mt-4 grid grid-cols-2 gap-4">
                            <Fact k="Category">{p.category}</Fact>
                            <Fact k="Languages">{p.languages}</Fact>
                            <Fact k="Location">{[p.city, p.district !== p.city && p.district, p.state].filter(Boolean).join(', ')}</Fact>
                            <Fact k="Pincode">{p.pincode}</Fact>
                        </dl>
                        <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4">
                            {SOCIALS.filter(([k]) => p.socials?.[k]).map(([k, label]) => {
                                const r = c.verification?.results?.[k];
                                return (
                                    <li key={k}>
                                        <a href={p.socials[k]} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                                            <span className="w-20 shrink-0 font-semibold text-slate-700">{label}</span>
                                            <span className="min-w-0 flex-1 truncate text-slate-500 group-hover:text-indigo-700">{p.socials[k].replace(/^https?:\/\/(www\.)?/, '')}</span>
                                            {typeof r?.followers === 'number' && <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700">{compact(r.followers)}</span>}
                                            <ExternalLink size={12} className="shrink-0 text-slate-400" />
                                        </a>
                                    </li>
                                );
                            })}
                            {(p.otherLinks || []).map((o) => (
                                <li key={o.url}><a href={o.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"><span className="w-20 shrink-0 truncate font-semibold text-slate-700">{o.name}</span><span className="min-w-0 flex-1 truncate text-slate-500 group-hover:text-indigo-700">{o.url.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink size={12} className="shrink-0 text-slate-400" /></a></li>
                            ))}
                            {!SOCIALS.some(([k]) => p.socials?.[k]) && !(p.otherLinks || []).length && <li className="text-sm text-slate-500">No channels added yet.</li>}
                        </ul>
                    </section>

                    <section className={`${panel} p-5 sm:p-6`} aria-labelledby="cv-payout">
                        <Eyebrow icon={Landmark}><span id="cv-payout">Where we pay them</span></Eyebrow>
                        {c.payout?.method === 'upi' ? <p className="mt-3 font-mono text-sm font-semibold text-slate-900">{c.payout.upi} <span className="font-sans text-xs font-normal text-slate-500">· UPI</span></p>
                            : c.payout?.method === 'bank' ? <p className="mt-3 text-sm text-slate-800"><b>{c.payout.accountName}</b><span className="mt-0.5 block font-mono text-slate-600">{c.payout.accountNumber} · {c.payout.ifsc}</span></p>
                                : <p className="mt-3 text-sm text-slate-500">They haven’t added a UPI ID or bank account yet.</p>}
                        {c.payout && !superAdmin && <p className="mt-2 text-xs text-slate-400">Shown in full to super admins only.</p>}
                    </section>
                </div>
            </div>

            {/* In the portal */}
            <section className={`${panel} overflow-hidden`} aria-labelledby="cv-activity">
                <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <Eyebrow icon={History}><span id="cv-activity">In the portal</span></Eyebrow>
                    <Link to={`/influencers/activity?creator=${c._id}&days=`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">Full activity log <ArrowRight size={13} /></Link>
                </div>
                {data.activity.length
                    ? <ul className="divide-y divide-slate-100 border-t border-slate-100">{data.activity.map((r) => <li key={r._id}><ActivityLine r={r} who={false} date /></li>)}</ul>
                    : <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">Nothing recorded yet{c.lastLoginAt ? ` — they last signed in ${ago(c.lastLoginAt)}, before the log started` : ''}.</p>}
            </section>

            {mode === 'edit' && <EditDetails creator={c} options={data.options} onClose={() => setMode('')} onSaved={(next) => { setData(next); setMode(''); setNote('Details saved.'); }} />}
            {mode === 'delete' && <DeleteAccount creator={c} onClose={() => setMode('')} onDeleted={(r) => { window.dispatchEvent(new Event('admin-influencers-changed')); navigate('/influencers/creators', { replace: true, state: { flash: `${r.name}’s account was deleted${r.closedQuotes ? ` and ${r.closedQuotes} open quote${r.closedQuotes > 1 ? 's were' : ' was'} closed` : ''}.` } }); }} />}
            <ConfirmDialog open={mode === 'suspend'} icon={Ban} tone="amber" title={`Suspend ${title}?`} message="They won’t be able to sign in until you reactivate the account. Their quotes and payments stay as they are."
                confirmLabel="Suspend account" cancelLabel="Keep active" busy={busy} onConfirm={() => setActive(false)} onClose={() => setMode('')} />
        </div>
    );
}
