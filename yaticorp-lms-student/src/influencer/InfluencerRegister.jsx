/**
 * Influencer sign-up (2026-11-24), the fourth choice on the sign-up page. Google only: the Google account gives
 * the email; the influencer then sets their name, mobile number and password. Next they set up their creator
 * profile at /influencer and send it for admin approval.
 */
import { useEffect, useState } from 'react';
import { ArrowRight, AtSign, BadgeCheck, CheckCircle2, Eye, EyeOff, Loader2, Lock, Phone, RotateCcw, User } from 'lucide-react';
import GoogleButton from './GoogleButton';
import influencerApi, { enterInfluencer, PENDING_GOOGLE } from './influencerSession';

const input = 'block w-full appearance-none rounded-xl border border-white/10 bg-black/15 px-4 py-3.5 text-slate-100 shadow-sm placeholder-slate-500 transition duration-200 focus:border-transparent focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-rose-400';
const bad = ' ring-2 ring-rose-400/70 border-transparent';

function Field({ id, label, icon: Icon, error, hint, children }) {
    return (
        <div>
            <label htmlFor={id} className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-200"><Icon size={15} className="text-slate-400" /> {label}</label>
            {children}
            {error ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-semibold text-rose-300">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-400">{hint}</p> : null}
        </div>
    );
}


const readPending = () => {
    try { return JSON.parse(sessionStorage.getItem(PENDING_GOOGLE) || 'null'); } catch { return null; }
};

export default function InfluencerRegister() {
    // The Google account, once verified: { ticket, email, name, picture }.
    const [google, setGoogle] = useState(readPending);
    const [form, setForm] = useState({ name: google?.name || '', phone: '', password: '', confirm: '' });
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);

    useEffect(() => { if (google?.name) setForm((f) => (f.name ? f : { ...f, name: google.name })); }, [google]);

    const onGoogle = (data) => {
        // Already an influencer: straight in.
        if (data.token) { enterInfluencer(data); return; }
        const g = { ticket: data.ticket, email: data.email, name: data.name, picture: data.picture };
        try { sessionStorage.setItem(PENDING_GOOGLE, JSON.stringify(g)); } catch { /* storage off */ }
        setGoogle(g);
    };
    const restart = () => {
        try { sessionStorage.removeItem(PENDING_GOOGLE); } catch { /* storage off */ }
        setGoogle(null); setErrors({}); setError('');
    };
    const set = (k) => (e) => {
        const v = k === 'phone' ? e.target.value.replace(/[^\d+\s()-]/g, '').slice(0, 18) : e.target.value;
        setForm((f) => ({ ...f, [k]: v })); setErrors((x) => ({ ...x, [k]: '' }));
    };

    const submit = async (e) => {
        e.preventDefault();
        setError('');
        const x = {};
        if (form.name.trim().length < 2) x.name = 'Please enter your full name.';
        if (form.phone.replace(/\D/g, '').length < 10) x.phone = 'Please enter a valid mobile number.';
        if (form.password.length < 8) x.password = 'At least 8 characters, with upper and lower case, a number and a symbol.';
        if (form.password !== form.confirm) x.confirm = 'The passwords do not match.';
        setErrors(x);
        if (Object.keys(x).length) return;
        setBusy(true);
        try {
            const r = await influencerApi.post('/auth/register', { ticket: google.ticket, name: form.name, phone: form.phone, password: form.password });
            enterInfluencer(r.data);
        } catch (err) {
            const d = err.response?.data || {};
            if (d.code === 'TICKET_EXPIRED') { restart(); setError(d.message); }
            else if (d.field) setErrors({ [d.field]: d.message });
            else setError(d.message || (!err.response ? 'Check your connection and try again.' : 'Your account could not be created.'));
            setBusy(false);
        }
    };

    return (
        <div className="mt-6 space-y-6">

            {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm font-medium text-red-300">{error}</div>}

            {!google && (
                <div className="space-y-4">
                    <GoogleButton onResult={onGoogle} onError={setError} />
                    <ul className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 text-sm text-slate-300">
                        {[
                            'Influencer accounts are created with Google only.',
                            'Our team reviews your application and opens your dashboard.'
                        ].map((t) => (
                            <li key={t} className="flex items-start gap-2.5"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-rose-300" /> {t}</li>
                        ))}
                    </ul>
                </div>
            )}

            {google && (
                <form onSubmit={submit} noValidate className="space-y-5">
                    {/* The verified Google account: its email is the account's, not editable. */}
                    <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] p-3">
                        {google.picture
                            ? <img src={google.picture} alt="" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/10" />
                            : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg font-bold">{(google.name || google.email)[0]?.toUpperCase()}</span>}
                        <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><BadgeCheck size={14} /> Verified with Google</p>
                            <p className="truncate text-sm font-semibold text-slate-100" title={google.email}>{google.email}</p>
                        </div>
                        <button type="button" onClick={restart} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                            <RotateCcw size={13} /> Change
                        </button>
                    </div>

                    <Field id="inf-name" label="Full name" icon={User} error={errors.name}>
                        <input id="inf-name" autoComplete="name" value={form.name} onChange={set('name')} aria-invalid={!!errors.name} className={input + (errors.name ? bad : '')} placeholder="Your full name" />
                    </Field>
                    <Field id="inf-phone" label="Mobile number" icon={Phone} error={errors.phone}>
                        <input id="inf-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} aria-invalid={!!errors.phone} className={input + (errors.phone ? bad : '')} placeholder="+91 98765 43210" />
                    </Field>
                    <Field id="inf-email" label="Email" icon={AtSign} hint="From your Google account. You can sign in with Google or this email.">
                        <input id="inf-email" value={google.email} readOnly className={`${input} cursor-not-allowed opacity-70`} />
                    </Field>
                    <Field id="inf-password" label="Password" icon={Lock} error={errors.password} hint="At least 8 characters, with upper and lower case, a number and a symbol.">
                        <div className="relative">
                            <input id="inf-password" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} aria-invalid={!!errors.password} className={input + ' pr-12' + (errors.password ? bad : '')} placeholder="Create a password" />
                            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                                {show ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </Field>
                    <Field id="inf-confirm" label="Confirm password" icon={Lock} error={errors.confirm}>
                        <input id="inf-confirm" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} aria-invalid={!!errors.confirm} className={input + (errors.confirm ? bad : '')} placeholder="Type it again" />
                    </Field>

                    <button type="submit" disabled={busy}
                        className="group flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(244,63,94,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all hover:bg-rose-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/30 disabled:opacity-60">
                        {busy && <Loader2 size={16} className="animate-spin" />}
                        {busy ? 'Creating your account…' : 'Create account & set up profile'}
                        {!busy && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                    </button>
                </form>
            )}
        </div>
    );
}
