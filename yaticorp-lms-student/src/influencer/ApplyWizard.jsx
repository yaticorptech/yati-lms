/**
 * The influencer application, one short step at a time (2026-11-27, the user: "make it simple, minimum details,
 * section-wise, big"). The account step (name, mobile, email) is done at sign-up; this asks for only:
 *   1. Their social media: they pick the platforms they're on (YouTube, Instagram, LinkedIn, Facebook) and type just
 *      the username after a fixed link for each one picked. YouTube and Instagram are looked up live, and the main
 *      channel shows as the YATICORPX3 Creator Pass, so its name, logo and numbers are never typed.
 *   2. Pincode → state, district and taluk filled in from India Post.
 *   3. A review, then "Send for approval".
 */
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Link2, Loader2, MapPin, Pencil, Plus, Send, Trash2, User } from 'lucide-react';
import influencerApi from './influencerSession';
import CreatorPass, { SocialGlyph } from './CreatorPass';

const AUDIENCE_RANGE = [['Under 10K', 0], ['10K – 50K', 10e3], ['50K – 100K', 50e3], ['100K – 500K', 100e3], ['500K – 1M', 500e3], ['1M+', 1e6]];
const audienceFor = (n) => (typeof n === 'number' ? [...AUDIENCE_RANGE].reverse().find(([, min]) => n >= min)?.[0] || '' : '');

/** Each platform: the fixed start of its link, and how a typed or pasted value becomes the username. */
const PLATFORMS = [
    { key: 'youtube', label: 'YouTube', prefix: 'youtube.com/@', host: /(?:youtube\.com\/@)/i, url: (h) => `https://www.youtube.com/@${h}`, placeholder: 'yourchannel', min: 3, color: '#ff0033', check: true },
    { key: 'instagram', label: 'Instagram', prefix: 'instagram.com/', host: /(?:instagram\.com\/)/i, url: (h) => `https://www.instagram.com/${h}`, placeholder: 'yourhandle', min: 1, color: '#dd2a7b', check: true },
    { key: 'linkedin', label: 'LinkedIn', prefix: 'linkedin.com/in/', host: /(?:linkedin\.com\/(?:in|company)\/)/i, url: (h) => `https://www.linkedin.com/in/${h}`, placeholder: 'yourname', min: 2, color: '#0a66c2' },
    { key: 'facebook', label: 'Facebook', prefix: 'facebook.com/', host: /(?:facebook\.com\/|fb\.com\/)/i, url: (h) => `https://www.facebook.com/${h}`, placeholder: 'yourpage', min: 2, color: '#1877f2' }
];
const P = Object.fromEntries(PLATFORMS.map((x) => [x.key, x]));
const OTHER_COLOR = '#475569';

/** "Other" links (2026-11-27): any platform, by name and full link. */
const linkOk = (raw) => {
    try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); return /\.[a-z]{2,}$/i.test(u.hostname); } catch { return false; }
};
const fullLink = (raw) => { const s = String(raw || '').trim(); return !s ? '' : /^https?:\/\//i.test(s) ? s : `https://${s}`; };
const blankOther = () => ({ name: '', url: '' });

/** Whatever they type or paste → just the username: the link's start, "@" and anything after it are dropped. */
const usernameFrom = (key, raw) => {
    let s = String(raw || '').trim();
    const m = s.match(new RegExp(P[key].host.source + '([^/?#\\s]+)', 'i'));
    if (m) s = m[1];
    return s.replace(/^@+/, '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60);
};

/** A platform's username, looked up 0.6 s after they stop typing: the check result or { status }. */
function useSocialCheck(key, name, on) {
    const [res, setRes] = useState({ status: 'idle' });
    useEffect(() => {
        if (!on || !P[key].check || name.length < P[key].min) { setRes({ status: 'idle' }); return undefined; }
        let live = true;
        setRes({ status: 'loading' });
        const t = setTimeout(() => {
            influencerApi.post('/me/socials/check', { platform: key, url: P[key].url(name) })
                .then((r) => { if (live) setRes(r.data); })
                .catch((e) => { if (live) setRes({ status: 'error', message: e.response?.data?.message || 'Could not check right now.' }); });
        }, 600);
        return () => { live = false; clearTimeout(t); };
    }, [key, name, on]);
    return res;
}

/** A 6-digit pincode → { status, state, district, taluks, message }, looked up as soon as all six are typed. */
export function usePincode(pin) {
    const [res, setRes] = useState({ status: 'idle' });
    useEffect(() => {
        if (!/^[1-9]\d{5}$/.test(pin)) { setRes({ status: pin.length === 6 ? 'error' : 'idle', message: pin.length === 6 ? 'Enter a valid 6-digit pincode.' : '' }); return undefined; }
        let live = true;
        setRes({ status: 'loading' });
        influencerApi.get(`/me/pincode/${pin}`)
            .then((r) => { if (live) setRes({ status: 'found', ...r.data }); })
            .catch((e) => { if (live) setRes({ status: 'error', message: e.response?.data?.message || 'Could not look up this pincode. Type your details instead.' }); });
        return () => { live = false; };
    }, [pin]);
    return res;
}

const bigInput = 'block w-full rounded-2xl border-2 border-slate-200 bg-white px-5 py-4 text-xl font-semibold text-slate-900 placeholder-slate-300 transition focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15';
const smallInput = 'block w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-base font-medium text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15';

const STEPS = [
    { key: 'account', label: 'Account' },
    { key: 'social', label: 'Social media' },
    { key: 'place', label: 'Location' },
    { key: 'review', label: 'Review' }
];

function Progress({ step }) {
    return (
        <ol className="grid grid-cols-4 gap-2" aria-label="Application steps">
            {STEPS.map((s, i) => {
                const done = i < step, now = i === step;
                return (
                    <li key={s.key} className="min-w-0" aria-current={now ? 'step' : undefined}>
                        <span className={`block h-1.5 rounded-full transition-colors duration-300 ${done ? 'bg-indigo-600' : now ? 'bg-indigo-400' : 'bg-slate-200'}`} />
                        <span className={`mt-2 flex items-center gap-1 truncate text-xs font-semibold ${now ? 'text-indigo-700' : done ? 'text-slate-700' : 'text-slate-400'}`}>
                            {done && <CheckCircle2 size={13} className="shrink-0 text-indigo-600" />}{s.label}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

function Heading({ n, title, text }) {
    return (
        <div>
            <p className="font-mono text-xs font-semibold tracking-[0.2em] text-indigo-600">STEP {n} OF 3</p>
            <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[34px]">{title}</h1>
            <p className="mt-2 text-base text-slate-500">{text}</p>
        </div>
    );
}

export default function ApplyWizard({ me, onSaved }) {
    const p = me.profile || {};
    // Where they stopped (2026-12-16): the step is remembered on this device, so coming back opens it and not step 1.
    // A rejected application starts at the top, since something in it has to change.
    const stepKey = `influencerApplyStep:${me._id || me.email}`;
    const [step, setStep] = useState(() => {
        if (me.status !== 'incomplete') return 1;
        try { const n = Number(localStorage.getItem(stepKey)); return n >= 1 && n <= 3 ? n : 1; } catch { return 1; }
    });
    useEffect(() => { try { localStorage.setItem(stepKey, String(step)); } catch { /* private mode: it opens at step 1 */ } }, [step, stepKey]);
    const [pin, setPin] = useState(p.pincode || '');
    const [place, setPlace] = useState({ state: p.state || '', district: p.district || '', taluk: p.taluk || '' });
    const stored = p.socials || {};
    const [picked, setPicked] = useState(() => {
        const k = PLATFORMS.filter((x) => stored[x.key]).map((x) => x.key);
        if (p.otherLinks?.length) k.push('other');
        return k.length ? k : ['youtube'];
    });
    const [others, setOthers] = useState(() => (p.otherLinks?.length ? p.otherLinks.map((o) => ({ name: o.name || '', url: o.url || '' })) : [blankOther()]));
    const setOther = (i, k, v) => { setMessage(''); setOthers((list) => list.map((o, j) => (j === i ? { ...o, [k]: v } : o))); };
    const [names, setNames] = useState(() => Object.fromEntries(PLATFORMS.map((x) => [x.key, usernameFrom(x.key, stored[x.key])])));
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const topRef = useRef(null);
    const pinRes = usePincode(pin);

    // A found pincode fills state and district; one taluk is picked for them, several are offered.
    useEffect(() => {
        if (pinRes.status !== 'found') return;
        setPlace((x) => ({
            state: pinRes.state,
            district: pinRes.district,
            taluk: pinRes.taluks.includes(x.taluk) ? x.taluk : pinRes.taluks.length === 1 ? pinRes.taluks[0] : ''
        }));
    }, [pinRes]);

    const yt = useSocialCheck('youtube', names.youtube, picked.includes('youtube'));
    const ig = useSocialCheck('instagram', names.instagram, picked.includes('instagram'));
    const checks = { youtube: yt, instagram: ig };

    useEffect(() => { topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [step]);

    const manualPlace = pinRes.status === 'error' && /^\d{6}$/.test(pin);
    const placeOk = /^\d{6}$/.test(pin) && place.state.trim().length >= 2 && place.district.trim().length >= 2
        && (pinRes.status === 'found' ? (!pinRes.taluks.length || !!place.taluk) : manualPlace);
    const ordered = PLATFORMS.filter((x) => picked.includes(x.key));
    // Every picked platform needs its username; YouTube must be found, and Instagram must not be missing.
    const socialProblem = (() => {
        if (!ordered.length && !picked.includes('other')) return 'Pick at least one platform you create on.';
        for (const x of ordered) {
            if (names[x.key].length < x.min) return `Type your ${x.label} username.`;
            const st = checks[x.key]?.status;
            if (st === 'loading') return `Checking your ${x.label}…`;
            if (x.key === 'youtube' && st !== 'found') return 'We couldn’t find this YouTube channel. Check the username.';
            if (x.key === 'instagram' && st === 'not_found') return 'We couldn’t find this Instagram account. Check the username.';
        }
        if (picked.includes('other')) {
            for (const o of others) {
                if (!o.name.trim()) return 'Type the platform name for each other link.';
                if (!linkOk(o.url.trim())) return `Enter a valid link for ${o.name.trim()}.`;
            }
        }
        return '';
    })();
    const socialOk = !socialProblem;
    // The pass shows the main channel: YouTube when found, else Instagram.
    const main = yt.status === 'found' && picked.includes('youtube') ? ['youtube', yt]
        : ['found', 'private'].includes(ig.status) && picked.includes('instagram') ? ['instagram', ig] : null;
    const reach = [yt, ig].filter((r, i) => picked.includes(['youtube', 'instagram'][i]) && typeof r.followers === 'number').reduce((n, r) => n + r.followers, 0);
    const toggle = (k) => { setMessage(''); setPicked((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k])); };

    const payload = (submit) => ({
        ...p,
        pincode: pin,
        state: place.state.trim(),
        district: place.district.trim(),
        taluk: place.taluk.trim(),
        city: place.taluk.trim() || place.district.trim(),
        country: 'India',
        socials: Object.fromEntries(PLATFORMS.map((x) => [x.key, picked.includes(x.key) && names[x.key].length >= x.min ? x.url(names[x.key]) : ''])),
        otherLinks: picked.includes('other') ? others.filter((o) => o.name.trim() && o.url.trim()).map((o) => ({ name: o.name.trim(), url: fullLink(o.url) })) : [],
        channelName: (main?.[1].name || p.channelName || me.name).slice(0, 80),
        category: (yt.status === 'found' && yt.category) || p.category || '',
        audienceSize: audienceFor(reach || null) || p.audienceSize || '',
        ...((main?.[1].pictureHigh || main?.[1].picture) ? { logo: main[1].pictureHigh || main[1].picture } : {}),
        submit
    });

    /**
     * The draft (2026-12-16, the user: "after filling each save it to draft"). It is kept as each detail is filled, a
     * moment after they stop typing, and on every Next, so leaving at any point loses nothing. One save runs at a
     * time; a change made while one is running is saved straight after it. A failed draft never blocks them.
     * The key is what they filled and what the lookups found, so saving (which refreshes `me`) does not save again.
     * The channel logo is sent once per picture: the server fetches and stores it each time it is sent.
     */
    const settling = ordered.some((x) => checks[x.key]?.status === 'loading');
    const draftKey = JSON.stringify([pin, place, picked, names, others, main?.[1].name, main?.[1].pictureHigh || main?.[1].picture, yt.category, reach]);
    const [draft, setDraft] = useState('');
    const savedKey = useRef(draftKey);
    const sentLogo = useRef('');
    const latest = useRef(null);
    const saving = useRef(false);
    const again = useRef(false);
    const saveDraft = async () => {
        if (saving.current) { again.current = true; return; }
        saving.current = true; setDraft('saving');
        try {
            do {
                again.current = false;
                const { key, body } = latest.current;
                const { logo, ...rest } = body;
                const fresh = !!logo && logo !== sentLogo.current;
                let r;
                try { r = await influencerApi.put('/me/profile', fresh ? body : rest); }
                // A picture that can't be fetched must not cost them the rest of the draft.
                catch (err) { if (fresh && err.response?.data?.field === 'logo') r = await influencerApi.put('/me/profile', rest); else throw err; }
                if (logo) sentLogo.current = logo;
                savedKey.current = key;
                onSaved(r.data);
            } while (again.current);
            setDraft('saved');
        } catch { setDraft('failed'); } finally { saving.current = false; }
    };
    const flush = useRef(() => { });
    useEffect(() => {
        latest.current = { key: draftKey, body: payload(false) };
        flush.current = () => { if (draftKey !== savedKey.current) saveDraft(); };
    });
    useEffect(() => {
        if (draftKey === savedKey.current || settling) return undefined;
        const t = setTimeout(() => flush.current(), 900);
        return () => clearTimeout(t);
    }, [draftKey, settling]);
    // Leaving the form inside the wait: what is not saved yet is saved on the way out.
    useEffect(() => () => flush.current(), []);

    const next = () => {
        setMessage('');
        if (step === 2 && !placeOk) { setMessage(pinRes.status === 'found' && pinRes.taluks.length && !place.taluk ? 'Choose your taluk.' : 'Enter your pincode and check your location.'); return; }
        if (step === 1 && !socialOk) { setMessage(socialProblem); return; }
        saveDraft();
        setStep((s) => s + 1);
    };

    const send = async () => {
        setMessage('');
        // Opened straight at the review from a draft: the earlier steps are still checked before it is sent.
        if (!socialOk) { setMessage(socialProblem); if (!settling) setStep(1); return; }
        if (!placeOk) { setMessage('Enter your pincode and check your location.'); setStep(2); return; }
        setBusy(true);
        try {
            const r = await influencerApi.put('/me/profile', payload(true));
            try { localStorage.removeItem(stepKey); } catch { /* nothing kept */ }
            onSaved(r.data);
        } catch (err) {
            const d = err.response?.data || {};
            const first = d.errors ? Object.values(d.errors)[0] : '';
            setMessage(first || d.message || (!err.response ? 'Check your connection and try again.' : 'Could not send your application.'));
            setBusy(false);
        }
    };

    return (
        <div ref={topRef} className="mx-auto w-full max-w-xl scroll-mt-24">
            <Progress step={step} />
            <p aria-live="polite" className="mt-3 flex min-h-5 items-center gap-1.5 text-xs font-medium text-slate-500">
                {draft === 'saving' && <><Loader2 size={12} className="animate-spin" /> Saving your draft…</>}
                {draft === 'saved' && <><CheckCircle2 size={13} className="shrink-0 text-emerald-600" /> Draft saved. You can leave and finish it later.</>}
                {draft === 'failed' && <><AlertTriangle size={13} className="shrink-0 text-amber-600" /> Draft not saved yet. Check your connection.</>}
            </p>

            {me.status === 'rejected' && step === 1 && (
                <div role="status" className="mt-8 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                    <div className="text-sm">
                        <p className="font-semibold text-amber-900">Your last application needs changes</p>
                        <p className="mt-0.5 text-amber-800">{me.rejectionReason || 'Check your details and send it again.'}</p>
                    </div>
                </div>
            )}

            <div className="mt-10 min-h-[380px]">
                {step === 2 && (
                    <div className="space-y-7">
                        <Heading n={2} title="Where are you based?" text="Just your pincode — we fill in the rest." />
                        <div>
                            <label htmlFor="pincode" className="mb-2 block text-sm font-semibold text-slate-700">Pincode</label>
                            <div className="relative">
                                <input id="pincode" inputMode="numeric" autoComplete="postal-code" autoFocus value={pin} maxLength={6}
                                    onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setMessage(''); }}
                                    className={`${bigInput} pr-14 font-mono text-2xl tracking-[0.35em]`} placeholder="560001" aria-describedby="pincode-status" />
                                <span className="absolute top-1/2 right-5 -translate-y-1/2">
                                    {pinRes.status === 'loading' && <Loader2 size={22} className="animate-spin text-indigo-500" />}
                                    {pinRes.status === 'found' && <CheckCircle2 size={22} className="text-emerald-500" />}
                                </span>
                            </div>
                            <p id="pincode-status" aria-live="polite" className={`mt-2 text-sm ${pinRes.status === 'error' ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                                {pinRes.status === 'error' ? pinRes.message : pinRes.status === 'loading' ? 'Finding your area…' : pinRes.status === 'found' ? `Found ${pinRes.areas?.length || 0} post office area${pinRes.areas?.length === 1 ? '' : 's'}` : '6 digits'}
                            </p>
                        </div>

                        {pinRes.status === 'found' && (
                            <div className="space-y-5 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
                                <div className="grid grid-cols-2 gap-4">
                                    {[['State', place.state], ['District', place.district]].map(([k, v]) => (
                                        <div key={k}><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k}</p><p className="mt-1 text-lg font-semibold text-slate-900">{v}</p></div>
                                    ))}
                                </div>
                                {pinRes.taluks.length > 0 && (
                                    <fieldset>
                                        <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">Taluk</legend>
                                        {pinRes.taluks.length === 1
                                            ? <p className="mt-1 text-lg font-semibold text-slate-900">{pinRes.taluks[0]}</p>
                                            : (
                                                <div className="mt-2 flex flex-wrap gap-2">
                                                    {pinRes.taluks.map((t) => (
                                                        <button key={t} type="button" aria-pressed={place.taluk === t} onClick={() => { setPlace((x) => ({ ...x, taluk: t })); setMessage(''); }}
                                                            className={`min-h-[44px] rounded-xl px-4 text-base font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 ${place.taluk === t ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'}`}>
                                                            {t}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                    </fieldset>
                                )}
                            </div>
                        )}

                        {manualPlace && (
                            <div className="grid gap-4 sm:grid-cols-3">
                                {[['state', 'State', 'Karnataka'], ['district', 'District', 'Bengaluru'], ['taluk', 'Taluk', 'Optional']].map(([k, label, ph]) => (
                                    <div key={k}>
                                        <label htmlFor={`place-${k}`} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
                                        <input id={`place-${k}`} value={place[k]} onChange={(e) => setPlace((x) => ({ ...x, [k]: e.target.value }))} maxLength={80} className={smallInput} placeholder={ph} />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {step === 1 && (
                    <div className="space-y-7">
                        <Heading n={1} title="Where do you create?" text="Pick your platforms, then type just your username. We bring in your name, logo and followers." />

                        <fieldset>
                            <legend className="mb-3 text-sm font-semibold text-slate-700">I’m on <span className="font-normal text-slate-400">· pick all that apply</span></legend>
                            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                                {[...PLATFORMS, { key: 'other', label: 'Other', color: OTHER_COLOR }].map((x) => {
                                    const on = picked.includes(x.key);
                                    const G = SocialGlyph[x.key] || ((q) => <Link2 {...q} />);
                                    return (
                                        <button key={x.key} type="button" aria-pressed={on} onClick={() => toggle(x.key)}
                                            className={`relative flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 ${on ? 'bg-white text-slate-900 shadow-sm ring-2' : 'bg-white/60 text-slate-500 ring-1 ring-slate-200 hover:bg-white hover:text-slate-800'}`}
                                            style={on ? { '--tw-ring-color': x.color } : undefined}>
                                            <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white transition" style={{ background: on ? x.color : '#cbd5e1' }}><G width={20} height={20} size={20} /></span>
                                            <span className="whitespace-nowrap">{x.label}</span>
                                            <span className={`absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full transition ${on ? 'text-white' : 'text-slate-400 ring-1 ring-slate-300'}`} style={on ? { background: x.color } : undefined}>
                                                {on ? <Check size={12} strokeWidth={3} /> : <Plus size={11} />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>

                        <div className="space-y-5">
                            {ordered.map((x) => {
                                const G = SocialGlyph[x.key];
                                const r = checks[x.key] || { status: 'idle' };
                                const ok = x.key === 'youtube' ? r.status === 'found' : x.check ? ['found', 'private'].includes(r.status) : names[x.key].length >= x.min;
                                const bad = ['not_found', 'error'].includes(r.status) || (x.key === 'youtube' && r.status === 'unavailable');
                                const id = `social-${x.key}`;
                                return (
                                    <div key={x.key}>
                                        <label htmlFor={id} className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"><G width={17} height={17} style={{ color: x.color }} /> {x.label} username</label>
                                        <div className={`flex items-stretch overflow-hidden rounded-2xl border-2 bg-white transition focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/15 ${bad ? 'border-amber-300' : 'border-slate-200'}`}>
                                            <span className="flex shrink-0 select-none items-center bg-slate-50 pr-1 pl-4 text-[15px] font-semibold text-slate-500 sm:pl-5 sm:text-lg" aria-hidden>{x.prefix}</span>
                                            <input id={id} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={names[x.key]} aria-describedby={`${id}-status`}
                                                onChange={(e) => { const v = usernameFrom(x.key, e.target.value); setNames((n) => ({ ...n, [x.key]: v })); setMessage(''); }}
                                                className="min-w-0 flex-1 bg-transparent py-4 pr-3 pl-1 text-[15px] font-semibold text-slate-900 placeholder-slate-300 focus:outline-none sm:text-lg" placeholder={x.placeholder} />
                                            <span className="flex items-center pr-4">
                                                {r.status === 'loading' && <Loader2 size={20} className="animate-spin text-indigo-500" />}
                                                {r.status !== 'loading' && ok && <CheckCircle2 size={20} className="text-emerald-500" />}
                                            </span>
                                        </div>
                                        <p id={`${id}-status`} aria-live="polite" className={`mt-1.5 text-sm ${bad ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                                            {r.status === 'loading' ? `Looking up your ${x.label}…`
                                                : r.status === 'found' || r.status === 'private' ? <><span className="font-semibold text-slate-800">{r.name || r.handle}</span>{typeof r.followers === 'number' ? ` · ${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(r.followers)} ${x.key === 'youtube' ? 'subscribers' : 'followers'}` : ''}{r.status === 'private' ? ' · private account' : ''}</>
                                                    : r.status === 'not_found' ? `No ${x.label} account with this username. Check the spelling.`
                                                        : r.status === 'unavailable' || r.status === 'error' ? (x.key === 'youtube' ? (r.message || 'Could not check right now.') : 'Couldn’t check it automatically — our team will check it by hand.')
                                                            : x.check ? `Type it as it appears on ${x.label}.` : 'Our team checks this one by hand.'}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>

                        {picked.includes('other') && (
                            <div className="space-y-3">
                                <p className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Link2 size={17} className="text-slate-500" /> Other links</p>
                                {others.map((o, i) => (
                                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                                        <input aria-label={`Platform name ${i + 1}`} value={o.name} maxLength={40} onChange={(e) => setOther(i, 'name', e.target.value)}
                                            className="min-w-0 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-3 text-base font-semibold text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15" placeholder="Platform, e.g. X" />
                                        <input aria-label={`Link ${i + 1}`} value={o.url} maxLength={300} inputMode="url" autoCapitalize="none" spellCheck={false} onChange={(e) => setOther(i, 'url', e.target.value.trim())}
                                            className={`order-3 col-span-2 min-w-0 rounded-xl border-2 bg-white px-3.5 py-3 text-base font-medium text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 sm:order-none sm:col-span-1 ${o.url && !linkOk(o.url) ? 'border-amber-300' : 'border-slate-200'}`} placeholder="https://x.com/yourhandle" />
                                        <button type="button" onClick={() => { setMessage(''); setOthers((list) => (list.length > 1 ? list.filter((_, j) => j !== i) : [blankOther()])); if (others.length === 1) toggle('other'); }}
                                            aria-label={`Remove ${o.name || 'this link'}`}
                                            className="flex h-12 w-12 items-center justify-center self-start rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                ))}
                                {others.length < 8 && (
                                    <button type="button" onClick={() => setOthers((list) => [...list, blankOther()])}
                                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/15">
                                        <Plus size={16} /> Add another link
                                    </button>
                                )}
                            </div>
                        )}

                        {main && <CreatorPass ch={main[1]} platform={main[0]} others={picked.filter((k) => k !== main[0])} />}
                    </div>
                )}

                {step === 3 && (
                    <div className="space-y-6">
                        <Heading n={3} title="Check and send" text="Our team reviews it, usually within two working days." />
                        {main && <CreatorPass ch={main[1]} platform={main[0]} others={picked.filter((k) => k !== main[0])} />}
                        <dl className="divide-y divide-slate-100 rounded-3xl bg-white ring-1 ring-slate-200">
                            {[
                                ...ordered.map((x) => [SocialGlyph[x.key], x.label, `${x.prefix}${names[x.key]}`, 1]),
                                ...(picked.includes('other') ? others.filter((o) => o.name.trim()).map((o) => [Link2, o.name.trim(), o.url.replace(/^https?:\/\/(www\.)?/, ''), 1]) : []),
                                [User, 'You', [me.name, me.phone, me.email].filter(Boolean).join(' · '), null],
                                [MapPin, 'Location', [place.taluk, place.district, place.state, pin].filter(Boolean).join(', '), 2]
                            ].map(([Icon, k, v, goTo], n) => (
                                <div key={`${k}-${n}`} className="flex items-center gap-4 px-5 py-4">
                                    <Icon width={18} height={18} size={18} className="shrink-0 text-slate-400" />
                                    <div className="min-w-0 flex-1">
                                        <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k}</dt>
                                        <dd className="mt-0.5 truncate text-base font-medium text-slate-900" title={v}>{v}</dd>
                                    </div>
                                    {goTo && (
                                        <button type="button" onClick={() => setStep(goTo)} aria-label={`Change ${k.toLowerCase()}`}
                                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                                            <Pencil size={14} /> Change
                                        </button>
                                    )}
                                </div>
                            ))}
                        </dl>
                    </div>
                )}
            </div>

            {message && <p role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{message}</p>}

            <div className="sticky bottom-0 -mx-4 mt-8 flex items-center gap-3 border-t border-slate-200 bg-white/90 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
                {step > 1 && (
                    <button type="button" onClick={() => { setMessage(''); setStep((s) => s - 1); }} disabled={busy}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 disabled:opacity-60">
                        <ArrowLeft size={18} /> Back
                    </button>
                )}
                {step < 3 ? (
                    <button type="button" onClick={next} disabled={(step === 1 && !socialOk) || (step === 2 && !placeOk)}
                        className="group inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(79,70,229,0.8)] transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none">
                        Next <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
                    </button>
                ) : (
                    <button type="button" onClick={send} disabled={busy}
                        className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(79,70,229,0.8)] transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:opacity-60">
                        {busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />} {busy ? 'Sending…' : 'Send for approval'}
                    </button>
                )}
            </div>
        </div>
    );
}
