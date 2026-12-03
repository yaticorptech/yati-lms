/**
 * The approved influencer's creator studio (2026-11-25).
 *   Overview — earnings (total, payment pending, paid, in progress) and quote-wise earnings.
 *   Products — our products with their brief and resources; "Send a quote" opens the quote composer: the price terms
 *              (fixed, base + views, or per views), deliverables, a live preview of the standard quote on their own
 *              letterhead (name + logo), and their signature before it is sent.
 *   Quotes   — each quote's journey: quote → script → published video → verified (stars) → payment, with the
 *              step that is theirs to do right there.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Check, CheckCircle2, ChevronDown, Clock3, Eraser, ExternalLink, Eye, FileSignature, FileText, Film, ImageIcon, Link2, Loader2, Package, Paperclip, PenLine, RotateCcw, ScrollText, Search, Send, Sparkles, Star, TrendingUp, UserCog, Wallet, X } from 'lucide-react';
import influencerApi from './influencerSession';
import { SocialGlyph } from './CreatorPass';
import { QuoteDocument, Stars, PLATFORM, platformsOf, platformText, inr, compact, when, priceLine, amountFor } from './quoteShared';

// ── Where a quote is, from the influencer's side ────────────────────────────
// Payouts reach the influencer 15–30 days after verification (2026-11-27).
const payDay = (d, n) => new Date(new Date(d).getTime() + n * 86400000);
const payDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const dayInput = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const STEPS = ['Quote', 'Script', 'Video', 'Verified', 'Paid'];
const STEP_OF = { quote_review: 0, quote_changes: 0, declined: 0, scripting: 1, script_review: 1, script_changes: 1, recording: 2, video_review: 2, video_changes: 2, payment_pending: 3, paid: 4 };
const MINE = {
    quote_review: ['Quote with our team', 'wait'], quote_changes: ['Revise your quote', 'act'], declined: ['Quote declined', 'stop'],
    scripting: ['Write your script', 'act'], script_review: ['Script with our team', 'wait'], script_changes: ['Revise your script', 'act'],
    recording: ['Record & publish, then send the link', 'act'], video_review: ['Video being verified', 'wait'], video_changes: ['Send the video link again', 'act'],
    payment_pending: ['Verified · payment pending', 'done'], paid: ['Paid', 'done']
};
const TONE = { act: 'bg-indigo-600 text-white', wait: 'bg-amber-100 text-amber-800', stop: 'bg-slate-200 text-slate-600', done: 'bg-emerald-100 text-emerald-800' };
const RES_ICON = { image: ImageIcon, video: Film, document: FileText, link: Link2, file: Paperclip };

const inputCls = 'block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-800 placeholder-slate-400 transition focus:border-indigo-300 focus:outline-none focus:ring-4 focus:ring-indigo-400/15';
const Err = ({ children }) => (children ? <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{children}</p> : null);
const Lbl = ({ htmlFor, children }) => <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-slate-600">{children}</label>;

// ── Signature pad ───────────────────────────────────────────────────────────
function SignaturePad({ onChange, error }) {
    const ref = useRef(null);
    const drawing = useRef(false);
    const [empty, setEmpty] = useState(true);
    useEffect(() => {
        const c = ref.current;
        const ratio = window.devicePixelRatio || 1;
        c.width = c.offsetWidth * ratio; c.height = c.offsetHeight * ratio;
        const ctx = c.getContext('2d');
        ctx.scale(ratio, ratio);
        ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1b1d2b';
    }, []);
    const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e) => { e.preventDefault(); ref.current.setPointerCapture(e.pointerId); drawing.current = true; const ctx = ref.current.getContext('2d'); ctx.beginPath(); ctx.moveTo(...pos(e)); };
    const move = (e) => { if (!drawing.current) return; const ctx = ref.current.getContext('2d'); ctx.lineTo(...pos(e)); ctx.stroke(); };
    const up = () => {
        if (!drawing.current) return;
        drawing.current = false; setEmpty(false);
        onChange(ref.current.toDataURL('image/png'));
    };
    const clear = () => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setEmpty(true); onChange(''); };
    return (
        <div>
            <div className={`relative h-36 overflow-hidden rounded-2xl border bg-white ${error ? 'border-red-400' : 'border-slate-200'}`}>
                <canvas ref={ref} aria-label="Signature pad: draw your signature" className="h-full w-full touch-none cursor-crosshair" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
                {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-400"><PenLine size={16} /> Sign here with your mouse or finger</span>}
                <span aria-hidden className="pointer-events-none absolute right-6 bottom-8 left-6 border-b border-dashed border-slate-300" />
                {!empty && <button type="button" onClick={clear} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg bg-white/90 px-2 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"><Eraser size={12} /> Clear</button>}
            </div>
            <Err>{error}</Err>
        </div>
    );
}

// ── Quote composer ──────────────────────────────────────────────────────────
const PLATFORM_KEYS = Object.keys(PLATFORM);
/** Real brand marks in brand colours for the platform tiles (2026-11-27). */
const BRAND_OF = (k) => k.split('_')[0];
const BRAND_BG = { instagram: 'linear-gradient(135deg,#f58529,#dd2a7b 55%,#8134af)', youtube: '#ff0033', facebook: '#1877f2', linkedin: '#0a66c2' };
function PlatformLogo({ k }) {
    const b = BRAND_OF(k);
    const G = SocialGlyph[b];
    return <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: BRAND_BG[b] || '#475569' }}>{G ? <G width={20} height={20} /> : null}</span>;
}
const PLATFORM_DOT = { instagram_reel: 'bg-pink-500', instagram_post: 'bg-fuchsia-500', youtube_short: 'bg-red-500', youtube_video: 'bg-red-600', facebook: 'bg-blue-600', linkedin: 'bg-sky-700' };
const defaultDeliverables = (platforms, name) => platforms.length
    ? `${platforms.map((k) => `1 × ${PLATFORM[k]}`).join(', ')} featuring ${name}, 30–60 seconds, with the product link in the caption.`
    : '';

const MODELS = [
    ['fixed', 'Fixed price', 'One amount for the video'],
    ['base_plus_views', 'Base + views', 'A base fee plus an amount per views'],
    ['per_views', 'Per views', 'Paid only on the views it gets']
];

function QuoteComposer({ me, product, existing, backLabel, onClose, onSent }) {
    const p0 = existing?.pricing || {};
    const [f, setF] = useState({
        platforms: existing ? platformsOf(existing) : ['instagram_reel'], model: p0.model || 'base_plus_views', baseAmount: p0.baseAmount || '', rate: p0.rate || '', per: p0.per || 1000,
        viewCap: p0.viewCap || '', estimatedViews: p0.estimatedViews || '', timelineDays: existing?.timelineDays || 7,
        deliverables: existing?.deliverables || defaultDeliverables(['instagram_reel'], product.name),
        notes: existing?.notes || ''
    });
    const [sig, setSig] = useState('');
    const [sigName, setSigName] = useState(me.name || '');
    const [agree, setAgree] = useState(false);
    const [errors, setErrors] = useState({});
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [step, setStep] = useState(0);
    const [more, setMore] = useState(!!(p0.viewCap || p0.estimatedViews));
    const [editText, setEditText] = useState(!!existing?.notes);
    const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); if (k === 'deliverables') delTouched.current = true; };
    const delTouched = useRef(!!existing);
    const togglePlatform = (k) => {
        setF((x) => {
            const platforms = x.platforms.includes(k) ? x.platforms.filter((p) => p !== k) : PLATFORM_KEYS.filter((p) => p === k || x.platforms.includes(p));
            return { ...x, platforms, deliverables: delTouched.current ? x.deliverables : defaultDeliverables(platforms, product.name) };
        });
        setErrors((x) => ({ ...x, platform: '' }));
    };

    const pricing = { model: f.model, baseAmount: Number(f.baseAmount) || 0, rate: Number(f.rate) || 0, per: Number(f.per) || 1000, viewCap: Number(f.viewCap) || 0, estimatedViews: Number(f.estimatedViews) || 0 };
    const preview = {
        number: existing?.number || 'QT-DRAFT', revision: (existing?.revision || 0) + (existing ? 1 : 0), productName: product.name, platform: f.platforms[0], platforms: f.platforms,
        deliverables: f.deliverables, notes: f.notes, timelineDays: f.timelineDays, pricing, createdAt: new Date(),
        from: { name: me.name, channelName: me.profile?.channelName, logo: me.profile?.logo, email: me.email, phone: me.phone, city: me.profile?.city, state: me.profile?.state, country: me.profile?.country },
        signature: { image: sig, name: sigName, signedAt: new Date() }
    };

    const validate = () => {
        const e = {};
        if (!f.platforms.length) e.platform = 'Tick at least one platform.';
        if (f.model !== 'per_views' && !(pricing.baseAmount > 0)) e.baseAmount = 'Enter your base price.';
        if (f.model !== 'fixed' && !(pricing.rate > 0)) e.rate = 'Enter the amount per views.';
        if (pricing.baseAmount > 1000000) e.baseAmount = 'The most you can quote is ₹10,00,000.';
        if (pricing.rate * (1000 / pricing.per) > 5000) e.rate = 'The most is ₹5,000 per 1,000 views.';
        if (f.deliverables.trim().length < 10) e.deliverables = 'Describe what you will deliver.';
        if (!(f.timelineDays >= 1 && f.timelineDays <= 120)) e.timelineDays = 'Enter 1 to 120 days.';
        if (sigName.trim().length < 2) e.signatureName = 'Type your full name to sign.';
        if (!sig) e.signature = 'Sign the quote before sending it.';
        if (!agree) e.agree = 'Accept the terms to send the quote.';
        return e;
    };
    // Step by step (2026-11-27): one small question per screen, the rest pre-filled.
    const STEP_KEYS = [['platform'], ['baseAmount', 'rate'], ['timelineDays', 'deliverables'], ['signatureName', 'signature', 'agree']];
    const stepOf = (e) => STEP_KEYS.findIndex((ks) => ks.some((k) => e[k]));
    const next = () => {
        const all = validate();
        const e = Object.fromEntries(Object.entries(all).filter(([k]) => STEP_KEYS[step].includes(k)));
        setErrors(e); setMsg('');
        if (Object.keys(e).length) { if (e.deliverables) setEditText(true); return; }
        setStep((x) => x + 1); window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const back = () => { setErrors({}); setMsg(''); setStep((x) => x - 1); };
    const send = async () => {
        const e = validate(); setErrors(e); setMsg('');
        if (Object.keys(e).length) { const at = stepOf(e); if (at >= 0 && at !== step) setStep(at); return setMsg('Some details are missing.'); }
        setBusy(true);
        try {
            const body = { product: product._id, platforms: f.platforms, deliverables: f.deliverables, notes: f.notes, timelineDays: Number(f.timelineDays), pricing, signature: { image: sig, name: sigName }, agree };
            const r = existing ? await influencerApi.put(`/quotes/${existing._id}`, body) : await influencerApi.post('/quotes', body);
            onSent(r.data);
        } catch (err) {
            const d = err.response?.data || {};
            if (d.errors) setErrors(d.errors);
            setMsg(d.message || 'Could not send the quote. Try again.');
        } finally { setBusy(false); }
    };

    useEffect(() => { window.scrollTo({ top: 0 }); }, []);
    const STEP_NAMES = ['Platforms', 'Price', 'Delivery', 'Sign'];


    return (
        <div className="mt-2 pb-10">
            {/* Inside the studio page (2026-11-27): the dashboard's side nav stays; the four stages run across the top. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" onClick={onClose} className="group -ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-500 transition hover:bg-white hover:text-indigo-700"><ArrowLeft size={16} className="transition group-hover:-translate-x-0.5" /> {backLabel || (existing ? 'My quotes' : 'Products')}</button>
            </div>
            <div className="mt-3 flex items-center gap-3">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">{product.cover ? <img src={product.cover} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-slate-400"><Package size={18} /></span>}</div>
                <div className="min-w-0">
                    <p className="text-xs text-slate-500">{existing ? `Revision · ${existing.number}` : 'New quote'}</p>
                    <h1 id="composer-title" className="truncate font-semibold text-slate-900">{product.name}</h1>
                </div>
            </div>

                    <div key={step} className={`mx-auto w-full pt-6 pb-5 lg:pt-8 motion-safe:animate-[stageIn_.45s_cubic-bezier(.2,.8,.2,1)_both] ${step === 3 ? '' : 'max-w-3xl'}`}>
                        <style>{'@keyframes stageIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}'}</style>
                        {existing?.quoteDecision?.note && <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>Our team asked:</b> {existing.quoteDecision.note}</div>}
                        <div className={step === 3 ? 'grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)]' : ''}>
                            <div className="min-w-0">
                    {step === 0 && <ComposerStep n={1} title="Where will you publish?" text="Tick every platform this quote covers.">
                        <fieldset>
                            <legend className="sr-only">Platforms</legend>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                {PLATFORM_KEYS.map((k) => {
                                    const on = f.platforms.includes(k);
                                    return (
                                        <label key={k} className={`relative flex min-h-[104px] cursor-pointer flex-col justify-between rounded-2xl p-4 ring-1 transition duration-200 focus-within:ring-2 focus-within:ring-indigo-400 active:scale-[0.98] ${on ? 'bg-white shadow-[0_18px_40px_-24px_rgba(79,70,229,0.6)] ring-2 ring-indigo-500' : 'bg-white/70 ring-slate-200 hover:bg-white hover:ring-indigo-200'}`}>
                                            <input type="checkbox" checked={on} onChange={() => togglePlatform(k)} className="sr-only" />
                                            <PlatformLogo k={k} />
                                            <span aria-hidden className={`absolute top-3.5 right-3.5 flex h-6 w-6 items-center justify-center rounded-full transition ${on ? 'bg-indigo-600 text-white' : 'ring-1 ring-slate-300'}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                                            <span className={`text-[15px] font-semibold leading-tight ${on ? 'text-slate-900' : 'text-slate-600'}`}>{PLATFORM[k]}</span>
                                        </label>
                                    );
                                })}
                            </div>
                            <Err>{errors.platform}</Err>
                        </fieldset>
                    </ComposerStep>}

                    {step === 1 && <ComposerStep n={2} title="How do you want to be paid?" text="Pick one, then type your price.">
                        <fieldset>
                            <legend className="sr-only">Payment model</legend>
                            <div className="grid gap-2 sm:grid-cols-3">
                                {MODELS.map(([id, t, d]) => (
                                    <label key={id} className={`cursor-pointer rounded-2xl p-3.5 ring-1 transition focus-within:ring-2 focus-within:ring-indigo-400 ${f.model === id ? 'bg-indigo-50 text-slate-900 ring-2 ring-indigo-500' : 'bg-white text-slate-700 ring-slate-200 hover:ring-indigo-300'}`}>
                                        <input type="radio" name="model" value={id} checked={f.model === id} onChange={set('model')} className="sr-only" />
                                        <span className="flex items-center justify-between text-sm font-semibold">{t}{f.model === id && <CheckCircle2 size={15} className="text-indigo-600" />}</span>
                                        <span className={`mt-0.5 block text-xs ${f.model === id ? 'text-slate-600' : 'text-slate-500'}`}>{d}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {f.model !== 'per_views' && (
                                <div><Lbl htmlFor="q-base">{f.model === 'fixed' ? 'Price (₹)' : 'Base price (₹)'}</Lbl><input id="q-base" type="number" min="0" inputMode="numeric" value={f.baseAmount} onChange={set('baseAmount')} className={inputCls} placeholder="5000" aria-invalid={!!errors.baseAmount} /><Err>{errors.baseAmount}</Err></div>
                            )}
                            {f.model !== 'fixed' && (
                                <div className="min-w-0">
                                    <Lbl htmlFor="q-rate">Amount (₹) per views</Lbl>
                                    <div className="flex gap-2">
                                        <input id="q-rate" type="number" min="0" inputMode="numeric" value={f.rate} onChange={set('rate')} className={inputCls + ' min-w-0 flex-1'} placeholder="100" aria-invalid={!!errors.rate} />
                                        <select aria-label="Per how many views" value={f.per} onChange={set('per')} className={inputCls + ' !w-auto shrink-0 pr-8 [color-scheme:light]'}>
                                            {[100, 1000, 10000, 100000].map((n) => <option key={n} value={n}>per {n.toLocaleString()}</option>)}
                                        </select>
                                    </div>
                                    <Err>{errors.rate}</Err>
                                </div>
                            )}
                        </div>
                        {f.model !== 'fixed' && (more ? (
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div><Lbl htmlFor="q-cap">Views cap <span className="font-normal text-slate-400">(optional)</span></Lbl><input id="q-cap" type="number" min="0" inputMode="numeric" value={f.viewCap} onChange={set('viewCap')} className={inputCls} placeholder="No cap" /></div>
                                <div><Lbl htmlFor="q-est">Expected views <span className="font-normal text-slate-400">(optional)</span></Lbl><input id="q-est" type="number" min="0" inputMode="numeric" value={f.estimatedViews} onChange={set('estimatedViews')} className={inputCls} placeholder="50000" /></div>
                            </div>
                        ) : <button type="button" onClick={() => setMore(true)} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">More options <ChevronDown size={14} /></button>)}
                        {f.model !== 'fixed' && pricing.estimatedViews > 0 && (
                            <p className="mt-4 flex items-center gap-2 rounded-xl bg-indigo-50/70 p-3 text-sm text-slate-600 ring-1 ring-indigo-100"><TrendingUp size={15} className="shrink-0 text-indigo-600" /> At {compact(pricing.estimatedViews)} views this pays <b className="text-slate-900">{inr(amountFor(pricing, pricing.estimatedViews))}</b>.</p>
                        )}
                    </ComposerStep>}

                    {step === 2 && <ComposerStep n={3} title="When will you deliver?" text="Pick a date.">
                        <label htmlFor="q-date" className="block max-w-xs">
                            <span className="relative flex items-center">
                                <CalendarDays size={18} className="pointer-events-none absolute left-4 text-indigo-600" />
                                <input id="q-date" type="date" min={dayInput(1)} max={dayInput(120)} value={dayInput(Number(f.timelineDays) || 7)}
                                    onChange={(e) => { if (!e.target.value) return; const d = Math.round((new Date(e.target.value + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5); set('timelineDays')({ target: { value: Math.min(120, Math.max(1, d)) } }); }}
                                    onClick={(e) => e.currentTarget.showPicker?.()}
                                    className={inputCls + ' cursor-pointer pl-11 text-base font-semibold [color-scheme:light]'} aria-invalid={!!errors.timelineDays} />
                            </span>
                        </label>
                        <p className="mt-3 text-sm text-slate-500">{f.timelineDays} days from today.</p>
                        <Err>{errors.timelineDays}</Err>
                        <div className="mt-5 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">What you’ll deliver</p>
                                {!editText && <button type="button" onClick={() => setEditText(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline"><PenLine size={13} /> Edit</button>}
                            </div>
                            {editText ? (
                                <div className="mt-3 space-y-3">
                                    <textarea id="q-del" aria-label="Deliverables" rows={3} maxLength={1000} value={f.deliverables} onChange={set('deliverables')} className={inputCls + ' resize-y'} aria-invalid={!!errors.deliverables} />
                                    <Err>{errors.deliverables}</Err>
                                    <textarea id="q-notes" aria-label="Notes (optional)" rows={2} maxLength={1000} value={f.notes} onChange={set('notes')} className={inputCls + ' resize-y'} placeholder="Notes (optional): usage rights, revisions included…" />
                                </div>
                            ) : <p className="mt-2 text-sm text-slate-700">{f.deliverables}</p>}
                        </div>
                    </ComposerStep>}

                    {step === 3 && <ComposerStep n={4} title="Sign and send" text="Your signature appears on the quote our team receives." icon={FileSignature}>
                        <div className="space-y-4">
                            <SignaturePad onChange={(d) => { setSig(d); setErrors((x) => ({ ...x, signature: '' })); }} error={errors.signature} />
                            <div><Lbl htmlFor="q-signame">Full name</Lbl><input id="q-signame" value={sigName} onChange={(e) => setSigName(e.target.value)} maxLength={80} className={inputCls} aria-invalid={!!errors.signatureName} /><Err>{errors.signatureName}</Err></div>
                            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 ring-1 ring-slate-200">
                                <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErrors((x) => ({ ...x, agree: '' })); }} className="mt-0.5 h-4 w-4 accent-indigo-600" />
                                <span>I confirm these terms. {f.model === 'fixed' ? '' : 'Views are counted 7 days after I send the published links. '}Payment follows verification.</span>
                            </label>
                            <Err>{errors.agree}</Err>
                        </div>
                    </ComposerStep>}
                            </div>
                {step === 3 && (
                    <aside className="order-first min-w-0 motion-safe:animate-[quoteReveal_.6s_cubic-bezier(.2,.8,.2,1)_both]">
                        <style>{'@keyframes quoteReveal{from{opacity:0;transform:translateY(18px) scale(.98)}to{opacity:1;transform:none}}'}</style>
                        <div className="xl:sticky xl:top-0">
                            <div className="mb-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-white p-4 ring-1 ring-emerald-200">
                                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><Sparkles size={16} /> Your quotation is ready</p>
                                <p className="mt-1 text-sm text-slate-600">From just 3 answers, we filled in the rest for you:</p>
                                <ul className="mt-3 flex flex-wrap gap-1.5">
                                    {['Your letterhead & logo', 'Contact details', 'Address', 'Quote number & date', 'Pricing table', 'Deliverables', 'Payment terms'].map((t) => (
                                        <li key={t} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-emerald-200"><Check size={12} strokeWidth={3} className="text-emerald-600" /> {t}</li>
                                    ))}
                                </ul>
                            </div>
                            <QuoteDocument q={preview} />
                        </div>
                    </aside>
                )}
                        </div>
                    </div>

                {/* Just the two buttons, under the question (2026-11-27). */}
                <div className={`mx-auto w-full ${step === 3 ? '' : 'max-w-3xl'}`}>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        {msg && <p role="alert" className="mr-auto min-w-0 text-sm font-medium text-red-600">{msg}</p>}
                        <div className="flex shrink-0 gap-2 max-sm:ml-auto">
                            <button type="button" onClick={step ? back : onClose} className="inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50">{step ? <><ArrowLeft size={15} /> Back</> : 'Cancel'}</button>
                            {step < 3 ? (
                                <button type="button" onClick={next} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14112b] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-12px_rgba(20,17,43,0.8)] transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50">Continue <ArrowRight size={16} /></button>
                            ) : (
                                <button type="button" onClick={send} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(79,70,229,0.7)] transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50 disabled:opacity-60">
                                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Sign & send quote
                                </button>
                            )}
                        </div>
                    </div>
                </div>
        </div>
    );
}

function ComposerStep({ title, text, children }) {
    return (
        <section className="rounded-3xl bg-white p-6 shadow-[0_24px_60px_-40px_rgba(30,27,75,0.35)] ring-1 ring-slate-200 sm:p-10">
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[34px]">{title}</h2>
            {text && <p className="mt-2 text-[15px] text-slate-500">{text}</p>}
            <div className="mt-8">{children}</div>
        </section>
    );
}

// ── Product page ────────────────────────────────────────────────────────────
function ProductPage({ product, quote, done = 0, onClose, onQuote, onView }) {
    useEffect(() => { window.scrollTo({ top: 0 }); }, []);
    const [label, tone] = quote ? MINE[quote.stage] || [] : [];
    const action = quote ? (
        <button type="button" onClick={onView} className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40">View quote {quote.number} <ArrowRight size={16} /></button>
    ) : (
        <button type="button" onClick={onQuote} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(79,70,229,0.7)] transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50"><FileSignature size={16} /> {done ? 'Send a new quote' : 'Send a quote'}</button>
    );
    return (
        <div className="mt-2">
            <button type="button" onClick={onClose} className="group -ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-500 transition hover:bg-white hover:text-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40">
                <ArrowLeft size={16} className="transition group-hover:-translate-x-0.5" /> Back to products
            </button>

            {/* Hero: the product's cover with its name over it. */}
            <header className="relative mt-3 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 text-white shadow-[0_30px_60px_-30px_rgba(79,70,229,0.55)]">
                {product.cover && <img src={product.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                <span aria-hidden className={`absolute inset-0 ${product.cover ? 'bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-slate-950/10' : ''}`} />
                {!product.cover && <span aria-hidden className="pointer-events-none absolute -top-20 -right-10 h-64 w-64 rounded-full bg-white/10 blur-2xl" />}
                <div className="relative flex min-h-[220px] flex-col justify-end p-5 sm:min-h-[300px] sm:p-8">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/25 backdrop-blur-sm">{product.category || 'Product'}</span>
                        {quote && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${TONE[tone]}`}>{label}</span>}
                        {done > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2.5 py-1 text-[11px] font-semibold"><CheckCircle2 size={12} /> {done} completed</span>}
                    </div>
                    <h1 id="product-title" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{product.name}</h1>
                    {product.tagline && <p className="mt-1 max-w-2xl text-sm text-white/85 sm:text-base">{product.tagline}</p>}
                </div>
            </header>

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0 space-y-5">
                    {(product.description || product.website) && (
                        <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">About the product</h2>
                            {product.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-700">{product.description}</p>}
                            {product.website && <a href={product.website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">Visit product <ExternalLink size={13} /></a>}
                        </section>
                    )}
                    {product.keyPoints?.length > 0 && (
                        <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Your video must mention</h2>
                            <ul className="grid gap-2 sm:grid-cols-2">{product.keyPoints.map((k) => <li key={k} className="flex gap-2.5 rounded-xl bg-indigo-50/60 p-3 text-sm text-slate-700 ring-1 ring-indigo-100"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-indigo-600" /> {k}</li>)}</ul>
                            {product.hashtags && <p className="mt-4 text-sm font-medium text-indigo-700">{product.hashtags}</p>}
                        </section>
                    )}
                    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Resources</h2>
                            <span className="text-xs tabular-nums text-slate-400">{product.resources.length}</span>
                        </div>
                        {product.resources.length ? (
                            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {product.resources.map((r) => {
                                    const I = RES_ICON[r.kind] || Paperclip;
                                    return (
                                        <li key={r._id}>
                                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-slate-200 transition hover:ring-indigo-300 hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition group-hover:bg-indigo-100 group-hover:text-indigo-700"><I size={18} /></span>
                                                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{r.title}</span><span className="block truncate text-xs text-slate-500">{r.note || r.kind}</span></span>
                                                <ExternalLink size={15} className="shrink-0 text-slate-400" />
                                            </a>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No resources yet.</p>}
                    </section>
                </div>

                <aside className="min-w-0">
                    <div className="space-y-4 lg:sticky lg:top-24">
                        <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{quote ? 'Quote in progress' : 'Promote this product'}</p>
                            <p className="mt-2 text-sm text-slate-600">{quote ? `Quote ${quote.number} is in progress. You can send a new one once it’s finished.` : 'Set your price, sign the quote, and our team replies quickly.'}</p>
                            <div className="mt-4 hidden lg:block">{action}</div>
                            <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
                                <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Resources</dt><dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{product.resources.length}</dd></div>
                                <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Completed</dt><dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{done}</dd></div>
                            </dl>
                        </div>
                        <div className="rounded-3xl bg-white p-5 text-sm ring-1 ring-slate-200">
                            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">What happens next</p>
                            <ol className="space-y-2.5 text-slate-600">
                                {['Send a signed quote', 'Write the script once it’s approved', 'Record, publish and send the link', 'We verify views — then payment'].map((t, i) => (
                                    <li key={t} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100">{i + 1}</span><span className="pt-0.5">{t}</span></li>
                                ))}
                            </ol>
                        </div>
                    </div>
                </aside>
            </div>

            {/* Phones & tablets: the main action stays in reach, above the tab bar. */}
            <div className="sticky bottom-[76px] z-30 mt-6 lg:hidden">
                <div className="rounded-2xl bg-white/95 p-3 shadow-[0_20px_50px_-20px_rgba(30,27,75,0.45)] ring-1 ring-slate-200 backdrop-blur">{action}</div>
            </div>
        </div>
    );
}

// ── The influencer's step on a quote ────────────────────────────────────────
function ScriptForm({ q, onSaved }) {
    const s0 = q.script || {};
    const [f, setF] = useState({ title: s0.title || '', hook: s0.hook || '', body: s0.body || '', cta: s0.cta || '', notes: s0.notes || '', durationSec: s0.durationSec || '' });
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };
    const send = async () => {
        setBusy(true); setMsg('');
        try { onSaved((await influencerApi.post(`/quotes/${q._id}/script`, f)).data); }
        catch (err) { const d = err.response?.data || {}; if (d.errors) setErrors(d.errors); setMsg(d.message || 'Could not send the script.'); }
        finally { setBusy(false); }
    };
    return (
        <div className="space-y-4">
            {q.stage === 'script_changes' && q.scriptDecision?.note && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>Our team asked:</b> {q.scriptDecision.note}</div>}
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
                <div><Lbl htmlFor={`s-title-${q._id}`}>Title</Lbl><input id={`s-title-${q._id}`} value={f.title} onChange={set('title')} maxLength={140} className={inputCls} placeholder="e.g. How I learn AI in 10 minutes a day" /><Err>{errors.title}</Err></div>
                <div><Lbl htmlFor={`s-dur-${q._id}`}>Length (sec)</Lbl><input id={`s-dur-${q._id}`} type="number" min="0" value={f.durationSec} onChange={set('durationSec')} className={inputCls} placeholder="45" /></div>
            </div>
            <div><Lbl htmlFor={`s-hook-${q._id}`}>Hook — the first 3 seconds</Lbl><textarea id={`s-hook-${q._id}`} rows={2} maxLength={600} value={f.hook} onChange={set('hook')} className={inputCls} /><Err>{errors.hook}</Err></div>
            <div><Lbl htmlFor={`s-body-${q._id}`}>Script</Lbl><textarea id={`s-body-${q._id}`} rows={8} maxLength={8000} value={f.body} onChange={set('body')} className={inputCls + ' resize-y'} placeholder="Scene by scene: what you say and show…" /><Err>{errors.body}</Err></div>
            <div><Lbl htmlFor={`s-cta-${q._id}`}>Call to action</Lbl><input id={`s-cta-${q._id}`} value={f.cta} onChange={set('cta')} maxLength={400} className={inputCls} placeholder="Tap the link in bio and use code…" /><Err>{errors.cta}</Err></div>
            <div><Lbl htmlFor={`s-notes-${q._id}`}>Notes for our team <span className="font-normal text-slate-400">(optional)</span></Lbl><input id={`s-notes-${q._id}`} value={f.notes} onChange={set('notes')} maxLength={1000} className={inputCls} /></div>
            <div className="flex items-center justify-between gap-3">
                <p role={msg ? 'alert' : undefined} className="text-sm font-medium text-red-600">{msg}</p>
                <button type="button" onClick={send} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60">{busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send script for approval</button>
            </div>
        </div>
    );
}

const LINK_HINT = { instagram: 'https://www.instagram.com/reel/…', youtube: 'https://youtube.com/shorts/…', facebook: 'https://www.facebook.com/…/videos/…', linkedin: 'https://www.linkedin.com/posts/…' };

function VideoForm({ q, onSaved }) {
    const keys = platformsOf(q);
    const [links, setLinks] = useState(() => Object.fromEntries(keys.map((k) => [k, q.videos?.find((v) => v.key === k)?.url || (k === keys[0] ? q.video?.url || '' : '')])));
    const [caption, setCaption] = useState('');
    const [errors, setErrors] = useState({});
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const done = keys.filter((k) => links[k]?.trim()).length;
    const send = async () => {
        const e = Object.fromEntries(keys.filter((k) => !links[k]?.trim()).map((k) => [k, 'Paste the published link.']));
        setErrors(e); setMsg('');
        if (Object.keys(e).length) return setMsg(`Add a link for every platform (${done}/${keys.length}).`);
        setBusy(true);
        try { onSaved((await influencerApi.post(`/quotes/${q._id}/video`, { links, caption })).data); }
        catch (err) { const d = err.response?.data || {}; if (d.errors) setErrors(d.errors); setMsg(d.message || 'Could not send the links.'); }
        finally { setBusy(false); }
    };
    return (
        <div className="space-y-4">
            {q.stage === 'video_changes' && q.videoDecision?.note && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>Our team said:</b> {q.videoDecision.note}</div>}
            <ol className="grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                {['Record using your approved script', `Publish it on ${platformText(q)}`, 'Paste each published link below'].map((t, i) => (
                    <li key={t} className="flex gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200"><span className="font-mono text-xs font-semibold text-indigo-500">{String(i + 1).padStart(2, '0')}</span>{t}</li>
                ))}
            </ol>
            <fieldset className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                <legend className="sr-only">Published links</legend>
                <div className="flex items-center justify-between text-[13px] font-semibold text-slate-600"><span>Published links</span><span className={`tabular-nums ${done === keys.length ? 'text-emerald-600' : 'text-slate-400'}`}>{done}/{keys.length}</span></div>
                {keys.map((k) => (
                    <div key={k}>
                        <label htmlFor={`v-${k}-${q._id}`} className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-slate-800">
                            <span className={`h-2 w-2 rounded-full ${PLATFORM_DOT[k] || 'bg-slate-400'}`} /> {PLATFORM[k] || k}
                            {links[k]?.trim() && !errors[k] && <CheckCircle2 size={14} className="text-emerald-500" />}
                        </label>
                        <input id={`v-${k}-${q._id}`} type="url" inputMode="url" value={links[k] || ''} onChange={(e) => { const v = e.target.value; setLinks((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); }}
                            className={`${inputCls} ${errors[k] ? 'border-red-400' : ''}`} placeholder={LINK_HINT[k.split('_')[0]] || 'https://…'} aria-invalid={!!errors[k]} />
                        <Err>{errors[k]}</Err>
                    </div>
                ))}
            </fieldset>
            <div><Lbl htmlFor={`v-cap-${q._id}`}>Note <span className="font-normal text-slate-400">(optional)</span></Lbl><input id={`v-cap-${q._id}`} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2000} className={inputCls} placeholder="Anything our team should know" /></div>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p role={msg ? 'alert' : undefined} className="text-sm font-medium text-red-600">{msg}</p>
                <button type="button" onClick={send} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60">{busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send for verification</button>
            </div>
        </div>
    );
}

function Journey({ stage }) {
    const at = STEP_OF[stage] ?? 0;
    const done = stage === 'paid' ? 5 : stage === 'payment_pending' ? 4 : at;
    return (
        <ol className="flex items-center gap-1" aria-label={`Step ${at + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
                <li key={s} className="flex flex-1 flex-col gap-1.5">
                    <span className={`h-1.5 rounded-full ${i < done ? 'bg-emerald-400' : i === at && stage !== 'declined' ? 'bg-indigo-400' : 'bg-slate-200'}`} />
                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${i <= at ? 'text-slate-700' : 'text-slate-400'}`}>{s}</span>
                </li>
            ))}
        </ol>
    );
}

// ── A quote's steps, in detail (2026-11-26, the user: "show in details every step") ──
const linksOf = (q) => (q.videos?.length ? q.videos : q.video?.url ? [{ key: q.platform, url: q.video.url, submittedAt: q.video.submittedAt }] : []);
const statsFor = (q, key, i) => (q.videosData || (q.videoData ? [q.videoData] : [])).find((d) => d?.key === key) || (q.videosData || [])[i] || null;

function Note({ tone = 'slate', label, children }) {
    const c = { amber: 'border-amber-200 bg-amber-50 text-amber-900', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900', slate: 'border-slate-200 bg-white text-slate-700', red: 'border-red-200 bg-red-50 text-red-800' }[tone];
    return <div className={`rounded-xl border p-3 text-sm ${c}`}>{label && <b>{label} </b>}{children}</div>;
}
function Fact({ k, v }) {
    return <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{k}</dt><dd className="mt-0.5 truncate text-sm font-semibold text-slate-800">{v}</dd></div>;
}
function Reveal({ label, children }) {
    const [on, setOn] = useState(false);
    return (
        <div>
            <button type="button" onClick={() => setOn((x) => !x)} aria-expanded={on} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
                <Eye size={14} /> {on ? `Hide ${label}` : `View ${label}`} <ChevronDown size={14} className={`transition ${on ? 'rotate-180' : ''}`} />
            </button>
            {on && <div className="mt-3">{children}</div>}
        </div>
    );
}

function Step({ i, title, state, date, last, children }) {
    const dot = {
        done: 'bg-emerald-500 text-white ring-emerald-100',
        current: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white ring-indigo-100',
        stopped: 'bg-slate-400 text-white ring-slate-100',
        upcoming: 'bg-white text-slate-400 ring-slate-200'
    }[state];
    const tag = { done: ['Done', 'text-emerald-700 bg-emerald-50'], current: ['Now', 'text-indigo-700 bg-indigo-50'], stopped: ['Stopped', 'text-slate-600 bg-slate-100'], upcoming: ['Up next', 'text-slate-500 bg-slate-100'] }[state];
    return (
        <li className="relative flex gap-4">
            {!last && <span aria-hidden className={`absolute top-9 bottom-0 left-[15px] w-0.5 ${state === 'done' ? 'bg-emerald-200' : 'bg-slate-200'}`} />}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-4 ${dot}`}>
                {state === 'done' ? <Check size={15} strokeWidth={3} /> : state === 'stopped' ? <X size={14} strokeWidth={3} /> : i + 1}
            </span>
            <div className={`min-w-0 flex-1 ${last ? '' : 'pb-5'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className={`font-semibold ${state === 'upcoming' ? 'text-slate-400' : 'text-slate-900'}`}>{title}</h3>
                    {state === 'current' && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tag[1]}`}>{tag[0]}</span>}
                    {date && <span className="text-xs text-slate-400">{date}</span>}
                </div>
                {children && state !== 'upcoming' && <div className="mt-3 space-y-3">{children}</div>}
            </div>
        </li>
    );
}

function QuoteSteps({ q, onUpdated, onRevise }) {
    const at = STEP_OF[q.stage] ?? 0;
    const doneTo = q.stage === 'paid' ? 5 : q.stage === 'payment_pending' ? 4 : at;
    const state = (i) => (q.stage === 'declined' && i === 0 ? 'stopped' : i < doneTo ? 'done' : i === at ? 'current' : 'upcoming');
    const qd = q.quoteDecision, sd = q.scriptDecision, vd = q.videoDecision;
    const links = linksOf(q);
    const sentVideo = links.map((l) => l.submittedAt).filter(Boolean).sort().pop();
    const countFrom = q.pricing?.model !== 'fixed' && sentVideo ? new Date(new Date(sentVideo).getTime() + (q.pricing?.countAfterDays ?? 7) * 864e5) : null;
    const who = (w) => (w === 'You' || (w && w === q.from?.name) ? 'You' : 'Yaticorp team');

    return (
        <div className="space-y-6">
            <ol>
                {/* 1 · Quote */}
                <Step i={0} title="Quote" state={state(0)} date={q.signature?.signedAt ? `Signed ${when(q.signature.signedAt, true)}` : when(q.createdAt, true)}>
                    <p className="text-sm text-slate-600">{priceLine(q.pricing)} · deliver within {q.timelineDays} days</p>
                    {q.stage === 'quote_review' && <Note>Your signed quote is with our team. You’ll write the script once it’s approved.</Note>}
                    {qd?.action === 'approved' && <Note tone="emerald" label={`Approved ${when(qd.at)}.`}>{qd.note}</Note>}
                    {qd && qd.action === 'changes' && <Note tone="amber" label={`Changes asked ${when(qd.at)}:`}>{qd.note}</Note>}
                    {q.stage === 'declined' && <Note tone="red" label={`Declined ${when(qd?.at)}:`}>{qd?.note}</Note>}
                    {q.stage === 'quote_changes' && <button type="button" onClick={() => onRevise(q)} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700"><RotateCcw size={15} /> Revise & sign again</button>}
                    <Reveal label="signed quote"><QuoteDocument q={q} /></Reveal>
                </Step>

                {/* 2 · Script */}
                <Step i={1} title="Script" state={state(1)} date={q.script?.submittedAt ? `Sent ${when(q.script.submittedAt, true)}` : ''}>
                    {at < 1 && q.stage !== 'declined' && <p className="text-sm text-slate-500">Once the quote is approved, write the script here for our team to approve.</p>}
                    {q.script?.editedBy && <Note label="Note:">Our team polished your script before approving it.</Note>}
                    {sd?.action === 'approved' && at > 1 && <Note tone="emerald" label={`Approved ${when(sd.at)}.`}>{sd.note}</Note>}
                    {q.stage === 'script_review' && <Note>Your script is with our team. Once it’s approved you can record and publish.</Note>}
                    {['scripting', 'script_changes'].includes(q.stage) && <ScriptForm q={q} onSaved={onUpdated} />}
                    {q.script && !['scripting', 'script_changes'].includes(q.stage) && (
                        <Reveal label="script">
                            <div className="space-y-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200">
                                <p className="font-semibold text-slate-900">{q.script.title}</p>
                                {[['Hook', q.script.hook], ['Script', q.script.body], ['Call to action', q.script.cta], ['Your notes', q.script.notes]].filter(([, v]) => v).map(([k, v]) => <div key={k}><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{k}</p><p className="whitespace-pre-line text-slate-700">{v}</p></div>)}
                            </div>
                        </Reveal>
                    )}
                </Step>

                {/* 3 · Video */}
                <Step i={2} title="Video" state={state(2)} date={sentVideo ? `Sent ${when(sentVideo, true)}` : ''}>
                    {at < 2 && q.stage !== 'declined' && <p className="text-sm text-slate-500">Record with the approved script, publish on {platformText(q)}, then send the links here.</p>}
                    {vd?.action === 'changes' && <Note tone="amber" label={`Sent back ${when(vd.at)}:`}>{vd.note}</Note>}
                    {['recording', 'video_changes'].includes(q.stage) && <VideoForm q={q} onSaved={onUpdated} />}
                    {links.length > 0 && !['recording', 'video_changes'].includes(q.stage) && (
                        <ul className="grid gap-2 sm:grid-cols-2">
                            {links.map((l, idx) => {
                                const d = statsFor(q, l.key, idx);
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
                                        {d && ['views', 'likes', 'comments'].some((k) => typeof d[k] === 'number') && (
                                            <div className="grid grid-cols-3 border-t border-slate-100 text-center text-xs">
                                                {[['Views', d.views], ['Likes', d.likes], ['Comments', d.comments]].map(([k, v]) => <div key={k} className="py-2"><p className="font-semibold tabular-nums text-slate-900">{typeof v === 'number' ? compact(v) : '—'}</p><p className="text-slate-400">{k}</p></div>)}
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {q.stage === 'video_review' && <Note>We’re verifying your {links.length > 1 ? 'posts' : 'video'}: views, title and description.{countFrom ? <> Views are counted on <b>{when(countFrom)}</b>{(q.pricing?.countAfterDays ?? 7) ? ` (${q.pricing?.countAfterDays ?? 7} days after you sent the links)` : ''}.</> : ''} The amount shows here once it’s done.</Note>}
                </Step>

                {/* 4 · Verified */}
                <Step i={3} title="Verified" state={state(3)} date={vd?.action === 'verified' ? when(vd.at, true) : ''}>
                    {at < 3 ? <p className="text-sm text-slate-500">We check the views and quality, rate the video and work out the amount.</p> : (
                        <>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                                <b className="tabular-nums text-slate-900">{inr(q.payout?.amount)}</b>
                                {q.verifiedViews != null && <span>{q.verifiedViews.toLocaleString()} views</span>}
                                <Stars value={q.rating?.stars || 0} size={14} />
                            </div>
                            {q.rating?.note && <Note label="Our team said:">“{q.rating.note}”</Note>}
                        </>
                    )}
                </Step>

                {/* 5 · Paid */}
                <Step i={4} title="Paid" state={state(4)} date={q.stage === 'paid' && (q.payout?.paidAt || q.payout?.at) ? when(q.payout.paidAt || q.payout.at, true) : ''} last>
                    {q.stage === 'paid' ? (
                        <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-white p-4 ring-1 ring-emerald-200">
                            <div className="flex items-center justify-between gap-4">
                                <div><p className="text-xs uppercase tracking-[0.2em] text-emerald-700">Paid{q.payout?.paidAt ? ` · ${payDate(q.payout.paidAt)}` : ''}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{inr(q.payout?.amount)}</p></div>
                                <CheckCircle2 size={28} className="shrink-0 text-emerald-500" />
                            </div>
                            {(q.payout?.reference || q.payout?.note) && <p className="mt-2 text-xs text-slate-600">{q.payout.reference && <>Reference <b className="font-mono text-slate-800">{q.payout.reference}</b></>}{q.payout.reference && q.payout.note ? ' · ' : ''}{q.payout.note}</p>}
                        </div>
                    ) : q.stage === 'payment_pending' ? (
                        <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-white p-4 ring-1 ring-amber-200">
                            <div className="flex items-center justify-between gap-4">
                                <div><p className="text-xs uppercase tracking-[0.2em] text-amber-700">Payment pending</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{inr(q.payout?.amount)}</p></div>
                                <Clock3 size={26} className="shrink-0 text-amber-500" />
                            </div>
                            <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-600 ring-1 ring-amber-100">
                                Payment takes <b className="text-slate-900">15–30 days</b> after verification.{q.payout?.at && <> Expect it between <b className="text-slate-900">{payDate(payDay(q.payout.at, 15))}</b> and <b className="text-slate-900">{payDate(payDay(q.payout.at, 30))}</b>.</>} It shows as paid here once it’s sent.
                            </p>
                        </div>
                    ) : <p className="text-sm text-slate-500">The verified amount is paid to you within 15–30 days of verification.</p>}
                </Step>
            </ol>

            {q.timeline?.length > 0 && (
                <details className="group rounded-2xl bg-white ring-1 ring-slate-200">
                    <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-semibold text-slate-700">
                        <span className="flex items-center gap-2"><Clock3 size={15} className="text-slate-400" /> Full activity <span className="font-normal text-slate-400">· {q.timeline.length}</span></span>
                        <ChevronDown size={16} className="text-slate-400 transition group-open:rotate-180" />
                    </summary>
                    <ul className="space-y-3 border-t border-slate-100 p-4">
                        {[...q.timeline].reverse().map((t, idx) => (
                            <li key={idx} className="flex gap-3 text-sm">
                                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${who(t.who) === 'You' ? 'bg-indigo-500' : 'bg-emerald-500'}`} />
                                <div className="min-w-0 flex-1"><p className="text-slate-800">{t.text}</p><p className="text-xs text-slate-400">{who(t.who)} · {when(t.at, true)}</p></div>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}

function QuoteCard({ q, open, onToggle, onUpdated, onRevise }) {
    const [label, tone] = MINE[q.stage] || [q.stage, 'wait'];
    return (
        <article className={`overflow-hidden rounded-[22px] bg-white ring-1 transition ${open ? 'ring-indigo-200 shadow-[0_30px_60px_-40px_rgba(27,29,43,0.5)]' : 'ring-slate-200'}`}>
            <button type="button" onClick={onToggle} aria-expanded={open} className="w-full p-4 text-left sm:p-5 focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-indigo-300/40">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{q.productName} <span className="font-mono text-xs font-normal text-slate-400">{q.number}</span></p>
                        <p className="truncate text-sm text-slate-500">{platformText(q)}</p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${TONE[tone]}`}>{label}</span>
                        <ChevronDown size={18} className={`text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
                    </span>
                </div>
                <div className="mt-4"><Journey stage={q.stage} /></div>
            </button>
            {open && <div className="border-t border-slate-100 bg-slate-50/70 p-4 sm:p-6"><QuoteSteps q={q} onUpdated={onUpdated} onRevise={onRevise} /></div>}
        </article>
    );
}

// ── The studio ──────────────────────────────────────────────────────────────
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const QUOTE_FILTERS = [['all', 'All'], ['act', 'Your move'], ['wait', 'With our team'], ['done', 'Completed']];
const inFilter = (q, f) => { const t = MINE[q.stage]?.[1]; return f === 'all' || (f === 'done' ? t === 'done' || t === 'stop' : t === f); };

export default function InfluencerStudio({ me, CreatorCard, profile, tab = 'overview', onTab, onTodo }) {
    const setTab = onTab;
    const [products, setProducts] = useState([]);
    const [quotes, setQuotes] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sheet, setSheet] = useState(null);
    const [composer, setComposer] = useState(null);   // { product, existing? }
    const [openQ, setOpenQ] = useState(null);
    const [toast, setToast] = useState('');
    const [find, setFind] = useState('');
    const [qf, setQf] = useState('all');

    const load = useCallback(() => {
        setError('');
        return Promise.all([influencerApi.get('/products'), influencerApi.get('/quotes')])
            .then(([p, q]) => { setProducts(p.data.products); setQuotes(q.data.quotes); setSummary(q.data.summary); })
            .catch((e) => setError(e.response?.data?.message || 'Could not load your studio. Check your connection.'))
            .finally(() => setLoading(false));
    }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { setComposer(null); setSheet(null); }, [tab]);
    const onPage = !!(composer || sheet);   // the portal header tabs leave the quote page too
    useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

    // One open quote per product at a time; verified, paid or declined frees it for the next one.
    const quoteFor = useMemo(() => {
        const m = {};
        for (const q of quotes) if (!['declined', 'payment_pending', 'paid'].includes(q.stage) && !m[q.product]) m[q.product] = q;
        return m;
    }, [quotes]);
    const doneFor = useMemo(() => {
        const m = {};
        for (const q of quotes) if (['payment_pending', 'paid'].includes(q.stage)) m[q.product] = (m[q.product] || 0) + 1;
        return m;
    }, [quotes]);
    const todo = quotes.filter((q) => MINE[q.stage]?.[1] === 'act');
    const earnedRows = quotes.filter((q) => ['payment_pending', 'paid'].includes(q.stage));
    const shownProducts = useMemo(() => {
        const t = find.trim().toLowerCase();
        return t ? products.filter((p) => [p.name, p.tagline, p.category].some((x) => x?.toLowerCase().includes(t))) : products;
    }, [products, find]);
    const shownQuotes = quotes.filter((q) => inFilter(q, qf));
    useEffect(() => { onTodo?.(todo.length); }, [todo.length, onTodo]);

    const updated = (q, text) => { setQuotes((l) => (l.some((x) => x._id === q._id) ? l.map((x) => (x._id === q._id ? q : x)) : [q, ...l])); setToast(text); load(); };
    const productOf = (id) => products.find((p) => p._id === id) || { _id: id, name: quotes.find((q) => q.product === id)?.productName || 'Product', resources: [] };
    const go = (id) => { setComposer(null); setSheet(null); setTab(id); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const openQuote = (id) => { setTab('quotes'); setQf('all'); setOpenQ(id); };

    const TABS = [['overview', 'Overview', Wallet], ['products', 'Products', Package], ['quotes', 'My quotes', FileSignature], ['profile', 'Profile', UserCog]];
    const s = summary || {};
    const first = me.name?.split(' ')[0] || 'there';

    return (
        <div className="pb-24 lg:pb-0">
            {composer && <QuoteComposer me={me} product={composer.product} existing={composer.existing} backLabel={sheet ? `Back to ${sheet.name}` : undefined} onClose={() => setComposer(null)}
                onSent={(q) => { setComposer(null); setSheet(null); updated(q, composer.existing ? 'Revised quote sent.' : 'Quote signed and sent to our team.'); openQuote(q._id); }} />}
            {sheet && !composer && <ProductPage product={sheet} quote={quoteFor[sheet._id]} done={doneFor[sheet._id] || 0} onClose={() => setSheet(null)}
                onQuote={() => setComposer({ product: sheet })}
                onView={() => { const id = quoteFor[sheet._id]._id; setSheet(null); openQuote(id); }} />}
            {!onPage && tab === 'profile' && profile}

            {/* Summary: who they are, what they earned, the next move. */}
            {!onPage && tab === 'overview' && <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-7">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-4">
                        <div className="relative h-14 w-14 shrink-0">
                            <div className="h-full w-full overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200">{me.profile?.logo ? <img src={me.profile.logo} alt="" className="h-full w-full object-cover" /> : null}</div>
                            <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white" title="Approved partner"><Check size={12} strokeWidth={3} /></span>
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm text-slate-500">{greet()}, {first}</p>
                            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{me.profile?.channelName || me.name}</h1>
                        </div>
                    </div>
                    {todo.length > 0 ? (
                        <button type="button" onClick={() => openQuote(todo[0]._id)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50">
                            {MINE[todo[0].stage][0]} <ArrowRight size={16} />
                        </button>
                    ) : (
                        <button type="button" onClick={() => go('products')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/50">
                            <FileSignature size={16} /> Send a quote
                        </button>
                    )}
                </div>
                <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
                    {[
                        ['Earned', inr(s.earned || 0), 'text-slate-900', ''],
                        ['Pending', inr(s.pending || 0), 'text-amber-600', '15–30 days'],
                        ['Paid', inr(s.paid || 0), 'text-emerald-600', '']
                    ].map(([k, v, c, hint]) => (
                        <div key={k} className="min-w-0 rounded-2xl bg-slate-50 p-3 sm:p-4">
                            <dt className="truncate text-xs text-slate-500">{k}{hint && <span className="hidden text-slate-400 sm:inline"> · {hint}</span>}</dt>
                            <dd className={`mt-1 truncate text-lg font-semibold tabular-nums sm:text-2xl ${c}`}>{loading ? '—' : v}</dd>
                        </div>
                    ))}
                </dl>
            </section>}

            {error && <div role="alert" className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}<button type="button" onClick={load} className="font-semibold hover:underline">Try again</button></div>}
            {loading && <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>}

            {!onPage && !loading && tab === 'overview' && (
                <div className="mt-6 space-y-8">
                    {!me.payoutDetails?.method && (s.pending > 0 || s.earned > 0) && (
                        <button type="button" onClick={() => go('profile')} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900 transition hover:bg-amber-100">
                            <span><b>Add your UPI or bank details</b> so we can pay you.</span><ArrowRight size={16} className="shrink-0" />
                        </button>
                    )}
                    {todo.length > 0 && (
                        <section>
                            <h2 className="mb-3 text-sm font-semibold text-slate-900">Your move <span className="font-normal text-slate-400">· {todo.length}</span></h2>
                            <ul className="grid gap-2 sm:grid-cols-2">
                                {todo.map((q) => (
                                    <li key={q._id}><button type="button" onClick={() => openQuote(q._id)} className="group flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-indigo-200 transition hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40">
                                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{MINE[q.stage][0]}</span><span className="block truncate text-xs text-slate-500">{q.productName}</span></span>
                                        <ArrowRight size={16} className="shrink-0 text-indigo-400 transition group-hover:translate-x-0.5" />
                                    </button></li>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h2 className="text-sm font-semibold text-slate-900">Earnings</h2>
                            {earnedRows.length > 5 && <button type="button" onClick={() => { go('quotes'); setQf('done'); }} className="text-sm font-semibold text-indigo-600 hover:underline">See all</button>}
                        </div>
                        {earnedRows.length ? (
                            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                                {earnedRows.slice(0, 5).map((q) => (
                                    <li key={q._id}><button type="button" onClick={() => openQuote(q._id)} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50">
                                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{q.productName}</span>
                                        <span className="text-right">
                                            <span className="block font-semibold tabular-nums text-slate-900">{inr(q.payout?.amount)}</span>
                                            <span className={`block text-[11px] font-semibold ${q.stage === 'paid' ? 'text-emerald-600' : 'text-amber-600'}`}>{q.stage === 'paid' ? `Paid${q.payout?.paidAt ? ` · ${payDate(q.payout.paidAt)}` : ''}` : q.payout?.at ? `Pending · by ${payDate(payDay(q.payout.at, 30))}` : 'Pending'}</span>
                                        </span>
                                    </button></li>
                                ))}
                            </ul>
                        ) : (
                            <div className="rounded-2xl bg-white p-8 text-center ring-1 ring-slate-200">
                                <p className="font-semibold text-slate-900">No earnings yet</p>
                                <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Send a quote for a product. Once your video is verified, the amount shows here.</p>
                                <button type="button" onClick={() => go('products')} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700">Browse products <ArrowRight size={15} /></button>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {!onPage && !loading && tab === 'products' && (
                <div className="mt-8">
                    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <h2 className="text-xl font-semibold tracking-tight text-slate-900">Products</h2>
                        {products.length > 3 && (
                            <div className="relative w-full sm:w-64">
                                <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                                <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search products" aria-label="Search products" className={inputCls + ' pl-9'} />
                            </div>
                        )}
                    </div>
                    {shownProducts.length ? (
                        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {shownProducts.map((p) => {
                                const oq = quoteFor[p._id];
                                const [label, tone] = oq ? MINE[oq.stage] || [] : [];
                                return (
                                    <article key={p._id} className="group flex flex-col overflow-hidden rounded-[24px] bg-white ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-40px_rgba(27,29,43,0.6)] hover:ring-indigo-200">
                                        <button type="button" onClick={() => setSheet(p)} className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-amber-50 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-indigo-300/50" aria-label={`Open ${p.name}`}>
                                            {p.cover ? <img src={p.cover} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" /> : <span className="flex h-full items-center justify-center text-indigo-300"><Package size={34} /></span>}
                                            <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">{p.category || 'Product'}</span>
                                            {oq && <span className={`absolute top-3 right-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${TONE[tone]}`}>{label}</span>}
                                        </button>
                                        <div className="flex flex-1 flex-col p-5">
                                            <p className="truncate text-base font-semibold text-slate-900">{p.name}</p>
                                            <p className="mt-1 line-clamp-1 flex-1 text-sm text-slate-500">{p.tagline || p.description || 'Open to read the brief.'}</p>
                                            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                                                <span className="text-xs text-emerald-600">{doneFor[p._id] ? `${doneFor[p._id]} done` : ''}</span>
                                                {oq ? (
                                                    <button type="button" onClick={() => openQuote(oq._id)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">View quote <ArrowRight size={14} /></button>
                                                ) : (
                                                    <button type="button" onClick={() => setComposer({ product: p })} className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-2 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700"><FileSignature size={14} /> {doneFor[p._id] ? 'New quote' : 'Send quote'}</button>
                                                )}
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Package size={24} className="mx-auto text-slate-400" /><p className="mt-3 font-semibold text-slate-900">{find ? 'No products match your search' : 'No products open yet'}</p><p className="mt-1 text-sm text-slate-500">{find ? 'Try another word.' : 'Our team will add products to promote soon.'}</p></div>
                    )}
                </div>
            )}

            {!onPage && !loading && tab === 'quotes' && (
                <div className="mt-8">
                    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <h2 className="text-xl font-semibold tracking-tight text-slate-900">My quotes</h2>
                        <div role="tablist" aria-label="Filter quotes" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                            {QUOTE_FILTERS.map(([id, label]) => {
                                const n = quotes.filter((q) => inFilter(q, id)).length;
                                return (
                                    <button key={id} type="button" role="tab" aria-selected={qf === id} onClick={() => setQf(id)}
                                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${qf === id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                                        {label}<span className={`text-xs tabular-nums ${qf === id ? 'text-white/70' : 'text-slate-400'}`}>{n}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="space-y-3">
                        {shownQuotes.length ? shownQuotes.map((q) => (
                            <QuoteCard key={q._id} q={q} open={openQ === q._id} onToggle={() => setOpenQ(openQ === q._id ? null : q._id)}
                                onUpdated={(x) => updated(x, x.stage === 'script_review' ? 'Script sent for approval.' : 'Video sent for verification.')}
                                onRevise={(x) => setComposer({ product: productOf(x.product), existing: x })} />
                        )) : quotes.length ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Nothing in this list right now.</div>
                        ) : (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><FileSignature size={24} className="mx-auto text-slate-400" /><p className="mt-3 font-semibold text-slate-900">No quotes yet</p><p className="mt-1 text-sm text-slate-500">Open a product to send your first quote.</p><button type="button" onClick={() => go('products')} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-indigo-700 hover:to-violet-700">Browse products <ArrowRight size={15} /></button></div>
                        )}
                    </div>
                </div>
            )}

            {/* Phone & tablet: the same tabs as a bottom bar, within thumb reach. */}
            <nav aria-label="Studio" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-20px_rgba(27,29,43,0.35)] backdrop-blur lg:hidden">
                <div className="mx-auto grid max-w-md grid-cols-4">
                    {TABS.map(([id, label, I]) => {
                        const on = tab === id;
                        return (
                            <button key={id} type="button" aria-current={on ? 'page' : undefined}
                                onClick={() => go(id)}
                                className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition focus:outline-none focus-visible:bg-indigo-50 ${on ? 'text-indigo-600' : 'text-slate-500 active:text-slate-800'}`}>
                                {on && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-indigo-600" />}
                                <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition ${on ? 'bg-indigo-50' : ''}`}>
                                    <I size={19} strokeWidth={on ? 2.3 : 1.9} />
                                    {id === 'quotes' && todo.length > 0 && <span className="absolute -top-0.5 right-2 min-w-[16px] rounded-full bg-indigo-600 px-1 text-center text-[10px] leading-4 text-white ring-2 ring-white">{todo.length}</span>}
                                </span>
                                {label}
                            </button>
                        );
                    })}
                </div>
            </nav>
            {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[90] lg:bottom-6 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-xl ring-1 ring-slate-200"><CheckCircle2 size={16} className="text-emerald-500" /> {toast}</div>}
        </div>
    );
}

