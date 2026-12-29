/**
 * The influencer portal at /influencer (2026-11-24).
 *   incomplete / rejected → set up the creator profile (logo, Instagram and YouTube required, LinkedIn and Facebook optional, and personal
 *                           details) beside a live preview of the creator card, then send it for approval.
 *   pending               → under review, with what was sent.
 *   approved              → the creator studio (InfluencerStudio.jsx).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, ChevronRight, Menu, X, BadgeCheck, CalendarDays, Camera, CheckCircle2, Clock, FileSignature, Package, UserCog, Wallet, ImagePlus, Languages, Loader2, Lock, LogOut, MapPin, Plus, Save, Send, Sparkles, User, Users } from 'lucide-react';
import InfluencerStudio from './InfluencerStudio';
import ApplyWizard, { usePincode } from './ApplyWizard';
import influencerApi, { readInfluencer, readInfluencerAdminView, saveInfluencer, signOutInfluencer } from './influencerSession';
import useBackClose from '../native/useBackClose';
import { loadSalesIQ } from './salesiq';

// ── Brand glyphs (simple marks, drawn here so no icon set is needed) ────────
const Glyph = {
    instagram: (p) => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...p}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>),
    youtube: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></svg>),
    linkedin: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.05c.53-1 1.84-2.05 3.78-2.05 4.04 0 4.79 2.66 4.79 6.12v5.43h-4v-4.81c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.89h-4v-11Z" /></svg>),
    facebook: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.25-1.46 1.5-1.46h1.55V4.47A20 20 0 0 0 14.3 4.3c-2.25 0-3.8 1.37-3.8 3.9v2.3H8v3h2.5V21h3Z" /></svg>)
};
const SOCIALS = [
    { key: 'instagram', label: 'Instagram', placeholder: 'instagram.com/yourhandle', tint: 'text-pink-600', on: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400 text-white' },
    { key: 'youtube', label: 'YouTube', placeholder: 'youtube.com/@yourchannel', tint: 'text-red-600', on: 'bg-red-600 text-white' },
    { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/yourname', tint: 'text-sky-700', on: 'bg-sky-700 text-white' },
    { key: 'facebook', label: 'Facebook', placeholder: 'facebook.com/yourpage', tint: 'text-blue-600', on: 'bg-blue-600 text-white' }
];
const HOSTS = { instagram: /(^|\.)instagram\.com$/i, youtube: /(^|\.)(youtube\.com|youtu\.be)$/i, linkedin: /(^|\.)linkedin\.com$/i, facebook: /(^|\.)(facebook\.com|fb\.com)$/i };
const FALLBACK_OPTIONS = {
    categories: ['Education', 'Technology', 'Career & jobs', 'Lifestyle', 'Entertainment', 'Finance', 'Health & fitness', 'Gaming', 'Travel', 'Food', 'Other'],
    audience: ['Under 10K', '10K – 50K', '50K – 100K', '100K – 500K', '500K – 1M', '1M+'],
    genders: ['Female', 'Male', 'Non-binary', 'Prefer not to say'],
    requiredSocials: []
};

const linkProblem = (key, raw) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
        const host = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.replace(/^www\./i, '');
        return HOSTS[key].test(host) ? '' : `This is not a valid ${SOCIALS.find((x) => x.key === key).label} link.`;
    } catch { return 'Enter a valid link.'; }
};
const handleOf = (raw) => {
    try {
        const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        const seg = u.pathname.split('/').filter(Boolean).filter((x) => !['in', 'c', 'channel', 'user', 'company'].includes(x)).pop();
        return seg ? (seg.startsWith('@') ? seg : `@${seg}`) : u.hostname.replace(/^www\./, '');
    } catch { return ''; }
};
const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const when = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** A picked image → a 320 px square JPEG data URL (centre crop). */
const squareImage = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
        const size = 320;
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const side = Math.min(img.width, img.height);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
    img.src = url;
});

const emptyForm = (p = {}) => ({
    channelName: p.channelName || '',
    category: p.category || '',
    audienceSize: p.audienceSize || '',
    bio: p.bio || '',
    socials: { instagram: p.socials?.instagram || '', youtube: p.socials?.youtube || '', linkedin: p.socials?.linkedin || '', facebook: p.socials?.facebook || '' },
    dob: toDateInput(p.dob),
    gender: p.gender || '',
    pincode: p.pincode || '',
    taluk: p.taluk || '',
    district: p.district || '',
    city: p.city || '',
    state: p.state || '',
    country: p.country || 'India',
    languages: p.languages || ''
});

// ── Small building blocks ───────────────────────────────────────────────────
const inputCls = 'block w-full rounded-xl border border-slate-200 bg-white shadow-sm px-4 py-3 text-[15px] text-slate-800 placeholder-slate-400 transition focus:border-indigo-300/50 focus:outline-none focus:ring-4 focus:ring-indigo-400/15 disabled:opacity-60';
const errCls = ' border-red-400/70';

function Field({ id, label, error, hint, children, className = '' }) {
    return (
        <div className={className}>
            <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-slate-600">{label}</label>
            {children}
            {error ? <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
        </div>
    );
}

function Section({ n, title, text, children, aside }) {
    return (
        <section className="border-t border-slate-200 pt-8 first:border-t-0 first:pt-0">
            <div className="mb-5 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                    <span className="mt-0.5 font-mono text-xs font-semibold text-indigo-500">{String(n).padStart(2, '0')}</span>
                    <div>
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
                        <p className="mt-0.5 text-sm text-slate-500">{text}</p>
                    </div>
                </div>
                {aside}
            </div>
            {children}
        </section>
    );
}

/** Where we pay the creator (2026-11-27): UPI or bank, saved on its own so the profile form never wipes it. */
function PayoutDetails({ me, onSaved }) {
    const d0 = me.payoutDetails || {};
    const [d, setD] = useState({ method: d0.method || 'upi', upi: d0.upi || '', accountName: d0.accountName || me.name || '', accountNumber: d0.accountNumber || '', ifsc: d0.ifsc || '' });
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState('');
    const set = (k) => (e) => { setD((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); setDone(''); };
    const save = async () => {
        setBusy(true); setErrors({}); setDone('');
        try { onSaved((await influencerApi.put('/me/payout', d)).data); setDone('Payout details saved.'); }
        catch (err) { const r = err.response?.data || {}; setErrors(r.errors || { form: r.message || 'Could not save. Try again.' }); }
        finally { setBusy(false); }
    };
    return (
        <Section n={5} title="Payout details" text="Where we send your payments. Only our payments team sees these.">
            {!d0.method && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Add these so we can pay you once a video is verified.</p>}
            <div role="radiogroup" aria-label="Payout method" className="flex gap-2">
                {[['upi', 'UPI'], ['bank', 'Bank account']].map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={d.method === id} onClick={() => set('method')({ target: { value: id } })}
                        className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ring-1 transition ${d.method === id ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-200 hover:ring-indigo-300'}`}>{label}</button>
                ))}
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {d.method === 'upi' ? (
                    <Field id="upi" label="UPI ID" error={errors.upi}>
                        <input id="upi" value={d.upi} onChange={set('upi')} autoCapitalize="none" className={inputCls + (errors.upi ? errCls : '')} placeholder="name@okaxis" />
                    </Field>
                ) : (
                    <>
                        <Field id="accountName" label="Account holder name" error={errors.accountName}>
                            <input id="accountName" value={d.accountName} onChange={set('accountName')} className={inputCls + (errors.accountName ? errCls : '')} />
                        </Field>
                        <Field id="accountNumber" label="Account number" error={errors.accountNumber}>
                            <input id="accountNumber" inputMode="numeric" value={d.accountNumber} onChange={(e) => set('accountNumber')({ target: { value: e.target.value.replace(/\D/g, '').slice(0, 18) } })} className={inputCls + ' font-mono' + (errors.accountNumber ? errCls : '')} />
                        </Field>
                        <Field id="ifsc" label="IFSC" error={errors.ifsc}>
                            <input id="ifsc" value={d.ifsc} onChange={(e) => set('ifsc')({ target: { value: e.target.value.toUpperCase().slice(0, 11) } })} className={inputCls + ' font-mono uppercase' + (errors.ifsc ? errCls : '')} placeholder="SBIN0001234" />
                        </Field>
                    </>
                )}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                {errors.form && <p role="alert" className="mr-auto text-sm font-medium text-red-600">{errors.form}{errors.method ? ` ${errors.method}` : ''}</p>}
                {done && <p role="status" className="mr-auto text-sm font-medium text-emerald-600">{done}</p>}
                <button type="button" onClick={save} disabled={busy} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-50 disabled:opacity-60">
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save payout details
                </button>
            </div>
        </Section>
    );
}

/** Tap-to-pick options instead of a dropdown. */
function ChipGroup({ label, value, options, onPick, error, className = '' }) {
    return (
        <div className={className} role="radiogroup" aria-label={label}>
            <p className="mb-2 text-[13px] font-semibold text-slate-600">{label}</p>
            <div className="flex flex-wrap gap-2">
                {options.map((o) => {
                    const on = value === o;
                    return <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onPick(on ? '' : o)} className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ring-1 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40 ${on ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-200 hover:ring-indigo-300'}`}>{o}</button>;
                })}
            </div>
            {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
        </div>
    );
}

/** The creator card: the live preview while editing, and the profile on the other screens. */
function CreatorCard({ me, form, logo, compact = false }) {
    const links = SOCIALS.filter((s) => form.socials[s.key] && !linkProblem(s.key, form.socials[s.key]));
    const place = [form.city, form.state].filter(Boolean).join(', ');
    return (
        <div className="relative overflow-hidden rounded-[26px] bg-white p-6 ring-1 ring-slate-200 shadow-[0_30px_60px_-40px_rgba(27,29,43,0.35)]">
            <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-indigo-200/50 blur-[70px]" />
            <span aria-hidden className="pointer-events-none absolute -bottom-28 -left-10 h-48 w-48 rounded-full bg-amber-100/60 blur-[70px]" />
            <div className="relative flex items-center gap-4">
                <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200">
                    {logo ? <img src={logo} alt="Channel logo" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-slate-400"><ImagePlus size={24} /></span>}
                </div>
                <div className="min-w-0">
                    <p className="truncate text-xl font-semibold tracking-tight text-slate-900">{form.channelName || 'Your channel'}</p>
                    <p className="truncate text-sm text-slate-500">{me?.name}{form.category ? ` · ${form.category}` : ''}</p>
                    {form.audienceSize && <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200"><Users size={11} /> {form.audienceSize} audience</p>}
                </div>
            </div>
            {!compact && <p className={`relative mt-5 line-clamp-4 text-sm leading-relaxed ${form.bio ? 'text-slate-600' : 'text-slate-400'}`}>{form.bio || 'Your bio appears here — what you create and who watches it.'}</p>}
            <div className="relative mt-5 flex flex-wrap gap-2">
                {SOCIALS.map((s) => {
                    const on = links.some((l) => l.key === s.key);
                    const G = Glyph[s.key];
                    return (
                        <span key={s.key} title={on ? form.socials[s.key] : `${s.label} not added`}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${on ? s.on : 'bg-slate-50 text-slate-400 ring-1 ring-slate-200'}`}>
                            <G width={13} height={13} /> {on ? handleOf(form.socials[s.key]) : s.label}
                        </span>
                    );
                })}
            </div>
            {!compact && (place || form.languages) && (
                <div className="relative mt-5 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-xs text-slate-500">
                    {place && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {place}</span>}
                    {form.languages && <span className="inline-flex items-center gap-1"><Languages size={12} /> {form.languages}</span>}
                </div>
            )}
        </div>
    );
}

/** A channel's live followers under its link (2026-11-26): checked 0.7 s after the creator stops typing. */
const compactN = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
function LiveFollowers({ platform, url, ok, onUse, used }) {
    const [state, setState] = useState({ status: 'idle' });
    useEffect(() => {
        if (!ok) { setState({ status: 'idle' }); return undefined; }
        let live = true;
        setState({ status: 'loading' });
        const t = setTimeout(() => {
            influencerApi.post('/me/socials/check', { platform, url: url.trim() })
                .then((r) => { if (live) setState(r.data); })
                .catch((e) => { if (live) setState({ status: 'error', message: e.response?.data?.message || 'Could not check right now.' }); });
        }, 700);
        return () => { live = false; clearTimeout(t); };
    }, [platform, url, ok]);
    const st = state.status;
    if (st === 'idle') return null;
    if (st === 'loading') return <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500" aria-live="polite"><Loader2 size={12} className="animate-spin" /> Checking followers…</p>;
    if (st === 'found' || st === 'private') {
        const unit = platform === 'youtube' ? 'subscribers' : 'followers';
        return (
            <div className="mt-2 flex items-center gap-2.5 rounded-xl bg-emerald-50/70 px-2.5 py-2 ring-1 ring-emerald-100" aria-live="polite">
                {state.picture ? <img src={state.picture} alt="" referrerPolicy="no-referrer" className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white" /> : <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600"><Users size={13} /></span>}
                <span className="min-w-0 flex-1 truncate text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">{state.name || state.handle}</span>{state.verified && <BadgeCheck size={12} className="ml-1 inline text-sky-500" />}
                    {st === 'private' && <span className="ml-1 text-amber-700">· private account</span>}
                    {state.category && <span className="block truncate text-[11px] text-slate-500">{state.category}{typeof state.followers === 'number' ? ` · ${audienceFor(state.followers)} audience` : ''}</span>}
                </span>
                <span className="shrink-0 text-right text-xs leading-tight">
                    {typeof state.followers === 'number'
                        ? <><b className="text-sm tabular-nums text-slate-900">{state.approximate ? '~' : ''}{compactN(state.followers)}</b> <span className="text-slate-500">{unit}</span></>
                        : <span className="text-slate-500">{state.followersHidden ? 'Count hidden' : '—'}</span>}
                    {typeof state.posts === 'number' && <span className="block text-[11px] text-slate-400">{compactN(state.posts)} {platform === 'youtube' ? 'videos' : 'posts'}</span>}
                </span>
                {onUse && st === 'found' && state.name && (
                    used(state)
                        ? <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200"><CheckCircle2 size={13} /> In use</span>
                        : <button type="button" onClick={() => onUse(state)} title="Fill your channel name, logo, category and audience from this channel"
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"><Sparkles size={13} /> Use channel details</button>
                )}
            </div>
        );
    }
    if (st === 'not_found') return <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700"><AlertTriangle size={12} /> {state.message || 'No account found at this link.'}</p>;
    return <p className="mt-2 text-xs text-slate-500">{state.message || 'Followers couldn’t be read automatically — our team checks it by hand.'}</p>;
}

/** A follower count → our audience bucket (the same ranges the server checks against). */
const AUDIENCE_RANGE = [['Under 10K', 0], ['10K – 50K', 10e3], ['50K – 100K', 50e3], ['100K – 500K', 100e3], ['500K – 1M', 500e3], ['1M+', 1e6]];
const audienceFor = (n) => (typeof n === 'number' ? [...AUDIENCE_RANGE].reverse().find(([, min]) => n >= min)?.[0] || '' : '');
const audienceRank = (b) => AUDIENCE_RANGE.findIndex(([k]) => k === b);

/** Required channels added, as a ring. */
function ChannelMeter({ count, need }) {
    const r = 15, c = 2 * Math.PI * r, done = Math.min(count / need, 1);
    return (
        <div className="flex shrink-0 items-center gap-2" aria-label={`${count} of ${need} required channels added`}>
            <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
                <circle cx="19" cy="19" r={r} fill="none" stroke="#e2e8f0" strokeWidth="4" />
                <circle cx="19" cy="19" r={r} fill="none" stroke={count >= need ? '#34d399' : '#fb7185'} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - done)} transform="rotate(-90 19 19)" style={{ transition: 'stroke-dashoffset .4s ease' }} />
            </svg>
            <span className={`text-sm font-semibold ${count >= need ? 'text-emerald-600' : 'text-slate-600'}`}>{count}/{need}</span>
        </div>
    );
}

// ── Screens ─────────────────────────────────────────────────────────────────
function ProfileSetup({ me, options, onSaved, editing = false, onCancel }) {
    const [form, setForm] = useState(() => emptyForm(me.profile));
    const [logo, setLogo] = useState(me.profile?.logo || '');
    const [newLogo, setNewLogo] = useState(null);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState(null);
    const [busy, setBusy] = useState('');
    const fileRef = useRef(null);
    const topRef = useRef(null);
    const [step, setStep] = useState(0);
    // Only the linked platforms show as fields; the rest are "+ Add" buttons (2026-11-27).
    const [shownSocials, setShownSocials] = useState(() => {
        const has = SOCIALS.filter((x) => (me.profile?.socials?.[x.key] || '').trim()).map((x) => x.key);
        return has.length ? has : ['youtube'];
    });
    const [editPlace, setEditPlace] = useState(false);
    const pinRes = usePincode(form.pincode);
    useEffect(() => {
        if (pinRes.status !== 'found') return;
        setForm((f) => ({ ...f, state: pinRes.state, district: pinRes.district, taluk: pinRes.taluks.includes(f.taluk) ? f.taluk : pinRes.taluks[0] || f.taluk, city: f.city || pinRes.taluks[0] || pinRes.district }));
    }, [pinRes]);

    const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };
    const setSocial = (k) => (e) => {
        const v = e.target.value;
        setForm((f) => ({ ...f, socials: { ...f.socials, [k]: v } }));
        setErrors((x) => ({ ...x, [`socials.${k}`]: '', socials: '' }));
    };
    // Any platform; at least one (2026-11-27).
    const required = options.requiredSocials || FALLBACK_OPTIONS.requiredSocials;

    const pickLogo = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { setErrors((x) => ({ ...x, logo: 'Use a PNG, JPG or WebP image.' })); return; }
        if (file.size > 8 * 1024 * 1024) { setErrors((x) => ({ ...x, logo: 'Use an image under 8 MB.' })); return; }
        try { const d = await squareImage(file); setLogo(d); setNewLogo(d); setErrors((x) => ({ ...x, logo: '' })); }
        catch (err) { setErrors((x) => ({ ...x, logo: err.message })); }
    };

    const validate = () => {
        const e = {};
        if (form.channelName.trim().length < 2) e.channelName = 'Enter your channel or brand name.';
        if (!logo) e.logo = 'Upload your channel logo.';
        for (const s of SOCIALS) {
            const p = form.socials[s.key].trim() ? linkProblem(s.key, form.socials[s.key]) : required.includes(s.key) ? `Add your ${s.label} link.` : '';
            if (p) e[`socials.${s.key}`] = p;
        }
        if (!SOCIALS.some((x) => form.socials[x.key].trim())) e.socials = 'Add at least one social media account.';
        if (form.pincode && !/^\d{6}$/.test(form.pincode)) e.pincode = 'Enter a valid 6-digit pincode.';
        if (form.pincode && form.district.trim().length < 2) e.district = 'Enter your district.';
        if (form.state.trim().length < 2) e.state = 'Enter your state.';
        return e;
    };

    // Step by step (2026-11-27): one short screen at a time; tap any step to jump to it.
    const PROFILE_STEPS = ['Channel', 'About', 'Socials', 'Location'];
    const stepFor = (k) => (['channelName', 'logo'].includes(k) ? 0 : ['category', 'audienceSize', 'bio'].includes(k) ? 1 : k.startsWith('socials') ? 2 : 3);
    const goStep = (i) => { setStep(i); setMessage(null); topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const next = () => {
        const e = Object.fromEntries(Object.entries(validate()).filter(([k]) => stepFor(k) === step));
        setErrors(e);
        if (Object.keys(e).length) { setMessage({ tone: 'error', text: 'Fill in the highlighted details to continue.' }); return; }
        goStep(step + 1);
    };

    const save = async (submit) => {
        setMessage(null);
        if (submit) {
            const e = validate();
            setErrors(e);
            if (Object.keys(e).length) { setStep(stepFor(Object.keys(e)[0])); if (Object.keys(e).some((k) => stepFor(k) === 3)) setEditPlace(true); setMessage({ tone: 'error', text: 'Some details are missing. Check the highlighted fields.' }); topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        }
        setBusy(submit ? 'submit' : 'save');
        try {
            const r = await influencerApi.put('/me/profile', { ...form, ...(newLogo ? { logo: newLogo } : {}), submit });
            setNewLogo(null);
            onSaved(r.data);
            if (editing) { setMessage({ tone: 'ok', text: 'Your profile is updated.' }); topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            else if (!submit) setMessage({ tone: 'ok', text: 'Draft saved. You can come back and finish it any time.' });
        } catch (err) {
            const d = err.response?.data || {};
            if (d.errors) setErrors(d.errors);
            else if (d.field) setErrors({ [d.field]: d.message });
            setMessage({ tone: 'error', text: d.message || (!err.response ? 'Check your connection and try again.' : 'Could not save your profile.') });
            topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } finally { setBusy(''); }
    };

    return (
        <div ref={topRef} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
            <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-indigo-600">{editing ? 'Settings' : 'Creator profile'}</p>
                <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[32px]">{editing ? 'Your profile' : 'Set up your influencer profile'}</h1>
                <p className="mt-2 max-w-xl text-[15px] text-slate-500">{editing ? 'Keep your channel details current. Changes go live straight away and new quotes use them on the letterhead.' : 'Tell us about your channel. Our team reviews every application, usually within two working days.'}</p>

                {me.status === 'rejected' && (
                    <div role="status" className="mt-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                        <div className="text-sm">
                            <p className="font-semibold text-amber-900">Your last application needs changes</p>
                            <p className="mt-0.5 text-amber-800">{me.rejectionReason || 'Update your details and send it again.'}</p>
                        </div>
                    </div>
                )}
                {message && (
                    <div role={message.tone === 'error' ? 'alert' : 'status'} className={`mt-6 rounded-xl border p-3 text-sm font-medium ${message.tone === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{message.text}</div>
                )}

                {!editing && <ol className="mt-8 grid grid-cols-4 gap-1.5" aria-label="Profile steps">
                    {PROFILE_STEPS.map((t, i) => (
                        <li key={t}><button type="button" onClick={() => goStep(i)} aria-current={i === step ? 'step' : undefined} className="group w-full text-left focus:outline-none">
                            <span className={`block h-1.5 rounded-full transition-colors ${i < step ? 'bg-indigo-400' : i === step ? 'bg-indigo-600' : 'bg-slate-200 group-hover:bg-slate-300'}`} />
                            <span className={`mt-1.5 block truncate text-xs font-semibold ${i === step ? 'text-indigo-700' : 'text-slate-500 group-hover:text-slate-700'}`}>{t}</span>
                        </button></li>
                    ))}
                </ol>}

                <div className={editing ? 'mt-10 space-y-10' : 'mt-8'}>
                    {(editing || step === 0) && <Section n={1} title="Your channel" text="Your logo and name — on every quote you send.">
                        <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
                            <div>
                                <span className="mb-1.5 block text-[13px] font-semibold text-slate-600">Channel logo</span>
                                <button type="button" onClick={() => fileRef.current?.click()}
                                    className={`group relative flex h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-2xl border border-dashed bg-white transition hover:border-indigo-300/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400/20 ${errors.logo ? 'border-indigo-400/70' : 'border-slate-300'}`}
                                    aria-label={logo ? 'Change channel logo' : 'Upload channel logo'}>
                                    {logo ? (
                                        <>
                                            <img src={logo} alt="" className="h-full w-full object-cover" />
                                            <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition group-hover:opacity-100"><Camera size={20} /></span>
                                        </>
                                    ) : (
                                        <span className="flex flex-col items-center gap-1 text-slate-400"><ImagePlus size={22} /><span className="text-[11px] font-semibold">Upload</span></span>
                                    )}
                                </button>
                                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
                                {errors.logo ? <p role="alert" className="mt-1.5 max-w-[140px] text-xs font-semibold text-red-600">{errors.logo}</p> : <p className="mt-1.5 text-[11px] text-slate-500">Square, PNG/JPG</p>}
                            </div>
                            <div className="grid gap-5">
                                <Field id="channelName" label="Channel or brand name" error={errors.channelName}>
                                    <input id="channelName" value={form.channelName} onChange={set('channelName')} maxLength={80} className={inputCls + (errors.channelName ? errCls : '')} placeholder="e.g. Learn with Asha" />
                                </Field>
                            </div>
                        </div>
                    </Section>}

                    {(editing || step === 1) && <Section n={2} title="About your content" text="Tap what fits. The note is optional.">
                        <ChipGroup label="Content category" value={form.category} options={options.categories} onPick={(v) => { setForm((f) => ({ ...f, category: v })); setErrors((x) => ({ ...x, category: '' })); }} error={errors.category} />
                        <ChipGroup label="Total audience" value={form.audienceSize} options={options.audience} onPick={(v) => { setForm((f) => ({ ...f, audienceSize: v })); setErrors((x) => ({ ...x, audienceSize: '' })); }} error={errors.audienceSize} className="mt-6" />
                        <Field id="bio" label="About your content (optional)" error={errors.bio} hint={`${form.bio.trim().length}/600 · what you create and who your audience is`} className="mt-6">
                            <textarea id="bio" rows={3} maxLength={600} value={form.bio} onChange={set('bio')} className={inputCls + ' resize-y' + (errors.bio ? errCls : '')} placeholder="I make short videos on coding and careers for college students…" />
                        </Field>
                    </Section>}

                    {(editing || step === 2) && <Section n={3} title="Social channels" text="At least one. Your YouTube link fills your name, logo and audience.">
                        {errors.socials && <p role="alert" className="mb-4 text-sm font-semibold text-red-600">{errors.socials}</p>}
                        <div className="grid gap-4 sm:grid-cols-2">
                            {SOCIALS.filter((s) => shownSocials.includes(s.key)).map((s) => {
                                const G = Glyph[s.key];
                                const err = errors[`socials.${s.key}`];
                                const ok = form.socials[s.key].trim() && !linkProblem(s.key, form.socials[s.key]);
                                // Approved: a linked channel is locked (2026-11-27).
                                const lockedLink = editing && me.status === 'approved' && !!me.profile?.socials?.[s.key];
                                return (
                                    <div key={s.key}>
                                        <div className="mb-1.5 flex items-center justify-between gap-2">
                                            <label htmlFor={`social-${s.key}`} className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-600"><G width={14} height={14} className={s.tint} /> {s.label}</label>
                                            {shownSocials.length > 1 && !lockedLink && <button type="button" onClick={() => { setShownSocials((l) => l.filter((k) => k !== s.key)); setForm((f) => ({ ...f, socials: { ...f.socials, [s.key]: '' } })); setErrors((x) => ({ ...x, [`socials.${s.key}`]: '' })); }} className="text-xs font-semibold text-slate-400 hover:text-red-600">Remove</button>}
                                        </div>
                                        <div className="relative">
                                            <input id={`social-${s.key}`} type="url" inputMode="url" value={form.socials[s.key]} onChange={setSocial(s.key)} readOnly={lockedLink} title={lockedLink ? 'Linked channels can’t be changed. Contact support.' : undefined}
                                                onBlur={() => { const p = linkProblem(s.key, form.socials[s.key]); if (p) setErrors((x) => ({ ...x, [`socials.${s.key}`]: p })); }}
                                                className={inputCls + ' pr-10' + (lockedLink ? ' cursor-not-allowed bg-slate-50 text-slate-500' : '') + (err ? errCls : '')} placeholder={s.placeholder} />
                                            {ok && <CheckCircle2 size={17} className="absolute top-1/2 right-3 -translate-y-1/2 text-emerald-500" aria-label="Looks good" />}
                                        </div>
                                        {lockedLink && !err && <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500"><Lock size={11} /> Locked after approval · contact support to change</p>}
                                        {err ? <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{err}</p> : lockedLink ? null : <LiveFollowers platform={s.key} url={form.socials[s.key]} ok={!!ok}
                                            onUse={s.key === 'youtube' ? (ch) => {
                                                const aud = audienceFor(ch.followers);
                                                setForm((f) => ({
                                                    ...f, channelName: ch.name.slice(0, 80),
                                                    ...(ch.category && options.categories.includes(ch.category) ? { category: ch.category } : {}),
                                                    // Total audience is every platform together: never lower what they chose.
                                                    ...(aud && audienceRank(aud) > audienceRank(f.audienceSize) ? { audienceSize: aud } : {})
                                                }));
                                                setErrors((x) => ({ ...x, channelName: '', logo: '', category: '', audienceSize: '' }));
                                                const pic = ch.pictureHigh || ch.picture;
                                                if (pic) { setLogo(pic); setNewLogo(pic); }
                                            } : undefined}
                                            used={(ch) => form.channelName === ch.name.slice(0, 80) && (!(ch.pictureHigh || ch.picture) || logo === (ch.pictureHigh || ch.picture))
                                                && (!ch.category || !options.categories.includes(ch.category) || form.category === ch.category)
                                                && (!audienceFor(ch.followers) || audienceRank(form.audienceSize) >= audienceRank(audienceFor(ch.followers)))} />}
                                    </div>
                                );
                            })}
                        </div>
                        {shownSocials.length < SOCIALS.length && (
                            <div className="mt-4 flex flex-wrap gap-2">
                                {SOCIALS.filter((x) => !shownSocials.includes(x.key)).map((x) => {
                                    const G = Glyph[x.key];
                                    return (
                                        <button key={x.key} type="button" onClick={() => { setShownSocials((l) => [...l, x.key]); setTimeout(() => document.getElementById(`social-${x.key}`)?.focus(), 0); }}
                                            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:ring-indigo-300 hover:text-indigo-700">
                                            <Plus size={14} /> <G width={14} height={14} className={x.tint} /> Add {x.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </Section>}

                    {(editing || step === 3) && <Section n={4} title="Where are you based?" text="Just your pincode — we fill in the rest. Kept private.">
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field id="pincode" label="Pincode" error={errors.pincode} hint={pinRes.status === 'loading' ? 'Finding your area…' : pinRes.status === 'error' ? pinRes.message : 'Fills taluk, district and state'}>
                                <input id="pincode" inputMode="numeric" maxLength={6} value={form.pincode} onChange={(e) => { setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })); setErrors((x) => ({ ...x, pincode: '' })); }} autoComplete="postal-code" className={inputCls + ' font-mono tracking-widest' + (errors.pincode ? errCls : '')} placeholder="560001" />
                            </Field>
                            {pinRes.status === 'found' && pinRes.taluks.length > 1 && (
                                <Field id="taluk" label="Taluk">
                                    <select id="taluk" value={form.taluk} onChange={set('taluk')} className={inputCls + ' [color-scheme:light]'}>{pinRes.taluks.map((t) => <option key={t}>{t}</option>)}</select>
                                </Field>
                            )}
                        </div>
                        {!editPlace && (form.district || form.state) && (
                            <div className="mt-5 flex items-start justify-between gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
                                <p className="flex items-start gap-2 text-sm text-slate-700"><MapPin size={16} className="mt-0.5 shrink-0 text-emerald-600" /><span>{[form.taluk, form.district, form.state, form.country].filter(Boolean).join(', ')}</span></p>
                                <button type="button" onClick={() => setEditPlace(true)} className="shrink-0 text-sm font-semibold text-indigo-600 hover:underline">Edit</button>
                            </div>
                        )}
                        {(editPlace || !(form.district || form.state)) && (
                        <div className="mt-5 grid gap-5 sm:grid-cols-2">
                            {!(pinRes.status === 'found' && pinRes.taluks.length > 1) && <Field id="taluk" label="Taluk">
                                <input id="taluk" value={form.taluk} onChange={set('taluk')} className={inputCls} placeholder="Bangalore North" />
                            </Field>}
                            <Field id="district" label="District" error={errors.district}>
                                <input id="district" value={form.district} onChange={set('district')} className={inputCls + (errors.district ? errCls : '')} placeholder="Bengaluru" />
                            </Field>
                            <Field id="state" label="State" error={errors.state}>
                                <input id="state" value={form.state} onChange={set('state')} autoComplete="address-level1" className={inputCls + (errors.state ? errCls : '')} placeholder="Karnataka" />
                            </Field>
                            <Field id="country" label="Country" error={errors.country}>
                                <input id="country" value={form.country} onChange={set('country')} autoComplete="country-name" className={inputCls + (errors.country ? errCls : '')} />
                            </Field>
                        </div>
                        )}
                    </Section>}
                    {editing && <PayoutDetails me={me} onSaved={onSaved} />}
                </div>

                <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
                    <button type="button" onClick={() => (editing ? onCancel?.() : step ? goStep(step - 1) : save(false))} disabled={!!busy}
                        className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 disabled:opacity-60">
                        {editing ? 'Cancel' : step ? <><ArrowLeft size={16} /> Back</> : <>{busy === 'save' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save draft</>}
                    </button>
                    {!editing && step < 3 ? (
                        <button type="button" onClick={next} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(79,70,229,0.7)] transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30">
                            Continue <ArrowRight size={16} />
                        </button>
                    ) : (
                    <button type="button" onClick={() => save(true)} disabled={!!busy}
                        className="group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(79,70,229,0.7)] transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:opacity-60">
                        {busy === 'submit' ? <Loader2 size={16} className="animate-spin" /> : editing ? <Save size={16} /> : <Send size={16} />} {editing ? 'Save changes' : 'Send for approval'}
                    </button>
                    )}
                </div>
            </div>

            <aside className="order-first lg:order-none">
                <div className="lg:sticky lg:top-24">
                    <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">Live preview</p>
                    <CreatorCard me={me} form={form} logo={logo} />
                    <p className="mt-3 text-xs text-slate-500">{editing ? 'This is how your profile looks to our team.' : 'This is how your profile will look to our team and, later, to learners.'}</p>
                </div>
            </aside>
        </div>
    );
}

function UnderReview({ me }) {
    const form = useMemo(() => emptyForm(me.profile), [me]);
    const steps = [
        ['Account created', when(me.createdAt), true],
        ['Application sent', when(me.submittedAt), true],
        ['Review by our team', 'In progress', false],
        ['Dashboard opens', '', false]
    ];
    return (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
            <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200"><Clock size={13} /> Under review</span>
                <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[32px]">Thanks, {me.name.split(' ')[0]}. Your application is with our team.</h1>
                <p className="mt-3 max-w-xl text-[15px] text-slate-500">We check every channel by hand. You’ll get access to your dashboard here as soon as it’s approved — usually within two working days. Sign in any time to check.</p>
                <ol className="mt-10 space-y-0">
                    {steps.map(([t, d, done], i) => (
                        <li key={t} className="relative flex gap-4 pb-7 last:pb-0">
                            {i < steps.length - 1 && <span aria-hidden className={`absolute top-7 left-[13px] h-[calc(100%-20px)] w-px ${done ? 'bg-indigo-300' : 'bg-slate-100'}`} />}
                            <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${done ? 'bg-indigo-600 text-white' : i === 2 ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300' : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'}`}>
                                {done ? <CheckCircle2 size={15} /> : i === 2 ? <Loader2 size={14} className="animate-spin [animation-duration:2.4s]" /> : <span className="text-xs font-semibold">{i + 1}</span>}
                            </span>
                            <div className="pt-0.5">
                                <p className={`text-sm font-semibold ${done || i === 2 ? 'text-slate-900' : 'text-slate-500'}`}>{t}</p>
                                {d && <p className="text-xs text-slate-500">{d}</p>}
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
            <aside className="order-first lg:order-none"><CreatorCard me={me} form={form} logo={me.profile?.logo} /></aside>
        </div>
    );
}

/** Approved: the creator studio (InfluencerStudio.jsx) — products, quotes, scripts, videos and earnings. */
function Dashboard({ me, options, onSaved, tab, onTab, onTodo }) {
    const form = useMemo(() => emptyForm(me.profile), [me]);
    return <InfluencerStudio me={me} tab={tab} onTab={onTab} onTodo={onTodo} CreatorCard={<CreatorCard me={me} form={form} logo={me.profile?.logo} compact />}
        profile={(close) => <ProfileSetup key={me.updatedAt || 'p'} me={me} options={options} onSaved={onSaved} editing onCancel={close} />} />;
}

const NAV = [['overview', 'Overview', Wallet], ['products', 'Products', Package], ['quotes', 'My quotes', FileSignature], ['profile', 'Profile', UserCog]];

export default function InfluencerPortal() {
    const [me, setMe] = useState(readInfluencer);
    const [options, setOptions] = useState(FALLBACK_OPTIONS);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [tab, setTab] = useState('overview');
    const [todo, setTodo] = useState(0);
    const goTab = useCallback((id) => { setTab(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);

    const load = () => {
        setLoading(true); setLoadError('');
        influencerApi.get('/me')
            .then((r) => { const { options: o, ...rest } = r.data; setMe(rest); saveInfluencer(rest); if (o) setOptions(o); })
            .catch((e) => setLoadError(e.response?.data?.message || 'Could not load your account. Check your connection.'))
            .finally(() => setLoading(false));
    };
    useEffect(load, []);
    /**
     * Live (2026-12-16, the user: after approval the dashboard "needs a refresh"). An approval, a rejection or a
     * change our team made to the account now shows by itself: the account is asked for again every 12 seconds
     * while the tab is in front, and at once when they come back to it. Nothing is redrawn unless it changed.
     */
    const known = useRef('');
    useEffect(() => {
        let on = true;
        const check = () => {
            if (document.hidden) return;
            influencerApi.get('/me', { params: { quiet: 1 } }).then((r) => {
                if (!on) return;
                const rest = { ...r.data }; delete rest.options;
                const now = JSON.stringify(rest);
                if (now === known.current) return;
                known.current = now;
                setMe(rest); saveInfluencer(rest);
            }).catch(() => { /* the next one tries again */ });
        };
        const timer = setInterval(check, 12000);
        document.addEventListener('visibilitychange', check);
        window.addEventListener('focus', check);
        return () => { on = false; clearInterval(timer); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
    }, []);
    // A super admin looking at this creator's portal (InfluencerAdminAccess.jsx): a banner, and no support chat in the creator's name.
    const [adminView] = useState(readInfluencerAdminView);
    useEffect(() => { if (!adminView) loadSalesIQ(); }, [adminView]);

    const onSaved = (data) => { setMe(data); saveInfluencer(data); if (data.status === 'pending') window.scrollTo({ top: 0, behavior: 'smooth' }); };

    const approved = me?.status === 'approved';
    const [drawer, setDrawer] = useState(false);
    const [asking, setAsking] = useState(false);
    // Android's back button closes the sign-out question or the phone's menu, not the page.
    useBackClose(() => { setDrawer(false); setAsking(false); }, drawer || asking);
    const go = (id) => { setDrawer(false); goTab(id); };
    const pageTitle = approved ? NAV.find(([id]) => id === tab)?.[1] : me?.status === 'pending' ? 'Under review' : 'Creator profile';
    useEffect(() => {
        if (!drawer && !asking) return undefined;
        const esc = (e) => { if (e.key === 'Escape') { setDrawer(false); setAsking(false); } };
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [drawer, asking]);

    const sidebar = (
        <div className="flex h-full flex-col">
            <nav aria-label="Creator studio" className="flex-1 space-y-1 overflow-y-auto p-3">
                <p className="px-3 pt-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Studio</p>
                {NAV.map(([id, label, I]) => {
                    const on = tab === id;
                    return (
                        <button key={id} type="button" aria-current={on ? 'page' : undefined} onClick={() => go(id)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${on ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                            <I size={18} /> <span className="flex-1 text-left">{label}</span>
                            {id === 'quotes' && todo > 0 && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? 'bg-white/25 text-white' : 'bg-indigo-600 text-white'}`} aria-label={`${todo} need your action`}>{todo}</span>}
                        </button>
                    );
                })}
                <div className="mx-1 mt-5 rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 p-4 ring-1 ring-indigo-100">
                    <p className="text-sm font-semibold text-slate-900">Ready for a new campaign?</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">Pick a product, set your price and sign — our team replies quickly.</p>
                    <button type="button" onClick={() => go('products')} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline">Browse products <ArrowRight size={13} /></button>
                </div>
            </nav>
            <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 p-3">
                <button type="button" onClick={() => go('profile')} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
                        {me?.profile?.logo ? <img src={me.profile.logo} alt="" className="h-full w-full object-cover" /> : me?.googlePicture ? <img src={me.googlePicture} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-slate-400"><User size={16} /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{me?.profile?.channelName || me?.name}</span>
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600"><BadgeCheck size={12} /> Approved creator</span>
                    </span>
                </button>
                <button type="button" onClick={() => { setDrawer(false); setAsking(true); }} className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-600 hover:text-white">
                    <LogOut size={17} /> Sign out
                </button>
                {/* Both app stores require deleting the account from inside the app (InfluencerDeleteAccount.jsx). */}
                {!adminView && <Link to="/influencer/delete-account" className="flex min-h-[40px] w-full items-center justify-center rounded-xl text-xs font-semibold text-slate-500 transition hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">Delete my account</Link>}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800">
            {adminView && (
                <div role="status" className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                    <p className="min-w-0 flex-1">
                        <span className="font-semibold">Viewing {me?.name || adminView.name}’s dashboard</span>
                        <span className="hidden sm:inline"> as the platform administrator ({adminView.by})</span> · read-only, nothing can be changed
                    </p>
                    <button type="button" onClick={() => { window.close(); signOutInfluencer(); }} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">Exit</button>
                </div>
            )}
            <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/95 backdrop-blur">
                <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5">
                    {approved && <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu size={20} /></button>}
                    <div className={`flex shrink-0 items-center gap-2.5 ${approved ? 'lg:w-[15.5rem]' : ''}`}>
                        <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-7 max-w-[7.5rem] object-contain" />
                        <span className="hidden items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 sm:inline-flex"><Sparkles size={12} /> Creator</span>
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <span className="hidden text-slate-400 md:inline">Creator studio</span>
                        <ChevronRight size={14} className="hidden shrink-0 text-slate-300 md:inline" />
                        <span className="truncate font-semibold text-slate-900 max-sm:hidden">{pageTitle}</span>
                    </div>
                    {approved && todo > 0 && (
                        <button type="button" onClick={() => go('quotes')} className="hidden items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-100 sm:inline-flex">
                            <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" /> {todo} need{todo === 1 ? 's' : ''} you
                        </button>
                    )}
                    {me && (
                        <button type="button" onClick={() => approved && go('profile')} disabled={!approved} title={approved ? 'Your profile' : undefined}
                            className="hidden items-center gap-2.5 rounded-full py-1 pr-3 pl-1 transition enabled:hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:flex">
                            {me.googlePicture ? <img src={me.googlePicture} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200" /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100"><User size={15} /></span>}
                            <span className="max-w-[160px] truncate text-sm font-medium text-slate-700">{me.name}</span>
                        </button>
                    )}
                    <button type="button" onClick={() => setAsking(true)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${approved ? 'lg:hidden' : ''}`}>
                        <LogOut size={17} /><span className="hidden sm:inline">Sign out</span>
                    </button>
                </div>
            </header>

            <div className="flex">
                {approved && (
                    <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 border-r border-slate-200/70 bg-white lg:block">{sidebar}</aside>
                )}
                {approved && drawer && (
                    <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setDrawer(false)}>
                        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" />
                        <aside role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()} className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
                            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
                                <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-7 object-contain" />
                                <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                            </div>
                            <div className="min-h-0 flex-1">{sidebar}</div>
                        </aside>
                    </div>
                )}
                <main className="relative min-w-0 flex-1 overflow-x-clip px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
                    <div className={approved ? 'mx-auto max-w-[1400px]' : 'mx-auto max-w-6xl'}>
                        {loading && <div className="flex justify-center py-24 text-slate-500"><Loader2 className="animate-spin" /></div>}
                        {loadError && (
                            <div role="alert" className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                                {loadError}
                                <button type="button" onClick={load} className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline">Try again <ArrowRight size={14} /></button>
                            </div>
                        )}
                        {!loading && me && (me.status === 'incomplete' || me.status === 'rejected') && <ApplyWizard key={me.status} me={me} onSaved={onSaved} />}
                        {!loading && me?.status === 'pending' && <UnderReview me={me} />}
                        {!loading && approved && <Dashboard me={me} options={options} onSaved={onSaved} tab={tab} onTab={goTab} onTodo={setTodo} />}
                    </div>
                    {/* On every screen, approved or not: the account, and the way to delete it. Clear of the studio's bottom bar on phones. */}
                    {!loading && me && !adminView && (
                        <footer className={`mx-auto mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-slate-200 pt-4 text-xs text-slate-500 ${approved ? 'max-w-[1400px] pb-24 lg:pb-0' : 'max-w-6xl'}`}>
                            <span className="min-w-0 truncate">Signed in as {me.email}</span>
                            <span className="flex items-center gap-5">
                                <Link to="/privacy" className="inline-flex min-h-[40px] items-center font-semibold hover:text-slate-800 hover:underline">Privacy</Link>
                                <Link to="/influencer/delete-account" className="inline-flex min-h-[40px] items-center font-semibold hover:text-red-600 hover:underline">Delete my account</Link>
                            </span>
                        </footer>
                    )}
                </main>
            </div>

            {asking && (
                <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onClick={() => setAsking(false)}>
                    <div role="dialog" aria-modal="true" aria-labelledby="inf-signout" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
                        <h2 id="inf-signout" className="text-lg font-bold text-slate-900">Sign out?</h2>
                        <p className="mt-2 text-sm text-slate-600">You will leave the creator studio on this device. Your quotes and earnings stay saved.</p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button type="button" onClick={() => setAsking(false)} autoFocus className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancel</button>
                            <button type="button" onClick={signOutInfluencer} className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700"><LogOut size={15} /> Sign out</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
