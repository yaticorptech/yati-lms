/**
 * /influencer/login (2026-12-10): the influencers' own page, apart from the students' sign-in and sign-up pages.
 * One page does both: sign in (Google, or email and password), or join — Google confirms the account, then the
 * account form (InfluencerRegister.jsx). Afterwards the portal at /influencer opens.
 * On Apple devices "Continue with Apple" does the same as Google's button (AppleButton.jsx, 2026-12-29).
 */
import { useContext, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, AtSign, CheckCircle2, ChevronRight, Eye, EyeOff, Loader2, Lock, Megaphone, MessageCircleQuestion, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import AuthBrandPanel from '../components/AuthBrandPanel';
import SupportDialog from '../components/SupportDialog';
import { hasTeacherSession } from '../teacher/teacherSession';
import { hasParentSession } from '../parent/parentSession';
import GoogleButton from './GoogleButton';
import AppleButton from './AppleButton';
import { useAppleOffered } from './appleSignIn';
import InfluencerRegister, { Field, input, bad } from './InfluencerRegister';
import influencerApi, { enterInfluencer, hasInfluencerSession, PENDING_GOOGLE } from './influencerSession';

const readPending = () => {
    try { return JSON.parse(sessionStorage.getItem(PENDING_GOOGLE) || 'null'); } catch { return null; }
};

export default function InfluencerLogin() {
    const { user } = useContext(AuthContext);
    // A Google account or Apple ID that is not an influencer yet: { provider, ticket, email, name, picture }.
    // Kept for the tab, so a reload stays on the account form.
    const [google, setGoogle] = useState(readPending);
    const apple = useAppleOffered();
    const viaApple = google?.provider === 'apple';
    const either = apple ? 'Apple or Google' : 'Google';
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showContact, setShowContact] = useState(false);

    // Someone is signed in on this device already: their own home.
    if (hasInfluencerSession()) return <Navigate to="/influencer" replace />;
    if (user) return <Navigate to="/" replace />;
    if (hasTeacherSession()) return <Navigate to="/teacher" replace />;
    if (hasParentSession()) return <Navigate to="/parent" replace />;

    const onGoogle = (data) => {
        // Already an influencer: straight in.
        if (data.token) { enterInfluencer(data); return; }
        const g = { provider: data.provider === 'apple' ? 'apple' : 'google', ticket: data.ticket, email: data.email, name: data.name, picture: data.picture, privateEmail: !!data.privateEmail };
        try { sessionStorage.setItem(PENDING_GOOGLE, JSON.stringify(g)); } catch { /* storage off */ }
        setError(''); setErrors({});
        setGoogle(g);
    };
    // Back to the first step: another Google account or Apple ID, or the sign-in expired (its message is shown).
    const restart = (message = '') => {
        try { sessionStorage.removeItem(PENDING_GOOGLE); } catch { /* storage off */ }
        setGoogle(null); setError(message);
    };

    const signIn = async (e) => {
        e.preventDefault();
        setError('');
        const x = {};
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) x.email = 'Enter the email of your influencer account.';
        if (!password) x.password = 'Enter your password.';
        setErrors(x);
        if (Object.keys(x).length) { document.getElementById(x.email ? 'inf-login-email' : 'inf-login-password')?.focus(); return; }
        setBusy(true);
        try {
            enterInfluencer((await influencerApi.post('/auth/login', { email: email.trim(), password })).data);
        } catch (err) {
            setError(err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : 'Sign-in failed. Please try again.'));
            setBusy(false);
        }
    };

    return (
        <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#171a2b] p-4 text-slate-100 sm:p-6 lg:p-10">
            {/* The sign-in page's backdrop: a fine grid and two soft glows. */}
            <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-[0.35] [background-image:linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
            <span aria-hidden className="pointer-events-none absolute -top-48 left-1/4 -z-10 h-[32rem] w-[40rem] rounded-full bg-rose-600/15 blur-[140px]" />
            <span aria-hidden className="pointer-events-none absolute -right-40 -bottom-56 -z-10 h-[30rem] w-[30rem] rounded-full bg-violet-600/15 blur-[140px]" />
            {showContact && <SupportDialog onClose={() => setShowContact(false)} page="login" tone="dark" />}

            <div className="lg-rise grid w-full max-w-[30rem] overflow-hidden rounded-[28px] bg-[#232740] shadow-[0_40px_90px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.08] lg:max-w-[62rem] lg:grid-cols-[1fr_1.05fr]">
                <AuthBrandPanel eyebrow="For creators" title="Bring your audience to better learning."
                    text={`Join as an influencer partner with your ${either} account, link your channels, and get approved by our team.`}
                    points={[[Megaphone, `Sign in or join in seconds with ${either}`], [Users, 'Showcase every channel you run'], [ShieldCheck, 'Reviewed and approved by our team']]} />

                <section className="relative px-6 py-8 sm:px-10 sm:py-10 lg:px-12">
                    <div className="mx-auto flex h-full max-w-md flex-col justify-center">
                        <div className="lg-rise flex flex-col items-center text-center" style={{ animationDelay: '0.1s' }}>
                            <img src="/assets/YATICORP.png" alt="YATICORPX3" className="mb-5 h-8 w-auto object-contain lg:hidden" />
                            <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-rose-300">Influencer partners</p>
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/30">{google ? <UserPlus size={20} /> : <Megaphone size={20} />}</span>
                            <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">{google ? 'Finish your account' : 'Influencer sign in'}</h2>
                            <p className="mt-1.5 text-sm text-slate-400">
                                {google
                                    ? `Your ${viaApple ? 'Apple ID' : 'Google account'} is confirmed. Add your name, mobile number and a password.`
                                    : apple ? 'Sign in with Apple, Google or your email. New here? Continue with Apple or Google to join.' : 'Sign in with Google or your email. New here? Continue with Google to join.'}
                            </p>
                        </div>

                        {google
                            ? <InfluencerRegister key={google.ticket} google={google} onRestart={restart} />
                            : (
                                <div className="lg-rise mt-6 space-y-5" style={{ animationDelay: '0.2s' }}>
                                    {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm font-medium text-red-300">{error}</div>}

                                    {apple
                                        ? (
                                            <div className="space-y-3">
                                                <AppleButton onResult={onGoogle} onError={setError} disabled={busy} />
                                                <GoogleButton onResult={onGoogle} onError={setError} disabled={busy} />
                                            </div>
                                        )
                                        : <GoogleButton onResult={onGoogle} onError={setError} disabled={busy} />}

                                    <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                        <span className="h-px flex-1 bg-white/[0.08]" /> or with your email <span className="h-px flex-1 bg-white/[0.08]" />
                                    </div>

                                    <form onSubmit={signIn} noValidate className="space-y-5">
                                        <Field id="inf-login-email" label="Email" icon={AtSign} error={errors.email}>
                                            <input id="inf-login-email" type="email" inputMode="email" autoComplete="username" value={email}
                                                onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: '' })); }}
                                                aria-invalid={!!errors.email} aria-describedby={errors.email ? 'inf-login-email-error' : undefined}
                                                className={input + (errors.email ? bad : '')} placeholder="you@example.com" />
                                        </Field>
                                        <Field id="inf-login-password" label="Password" icon={Lock} error={errors.password} hint={`Forgot it? Continue with ${either} — no password needed.`}>
                                            <div className="relative">
                                                <input id="inf-login-password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password}
                                                    onChange={(e) => { setPassword(e.target.value); setErrors((x) => ({ ...x, password: '' })); }}
                                                    aria-invalid={!!errors.password} aria-describedby={errors.password ? 'inf-login-password-error' : undefined}
                                                    className={input + ' pr-12' + (errors.password ? bad : '')} placeholder="Enter your password" />
                                                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
                                                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                                                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                                                </button>
                                            </div>
                                        </Field>
                                        <button type="submit" disabled={busy}
                                            className="group flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(244,63,94,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all hover:bg-rose-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/30 disabled:opacity-60">
                                            {busy && <Loader2 size={16} className="animate-spin" />}
                                            {busy ? 'Signing in…' : 'Sign in'}
                                            {!busy && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                                        </button>
                                    </form>

                                    <ul className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 text-sm text-slate-300">
                                        {[
                                            apple ? 'New influencer accounts are created with Apple or Google.' : 'New influencer accounts are created with Google only.',
                                            'Our team reviews your application and opens your dashboard.'
                                        ].map((t) => (
                                            <li key={t} className="flex items-start gap-2.5"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-rose-300" /> {t}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                        <button type="button" onClick={() => setShowContact(true)}
                            className="lg-rise mt-5 flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm text-slate-300 transition-colors hover:border-rose-300/40 hover:bg-rose-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400" style={{ animationDelay: '0.3s' }}>
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/15 text-rose-300"><MessageCircleQuestion size={16} /></span>
                            <span className="flex-1">Having trouble? <span className="font-bold text-rose-300">Contact Admin</span></span>
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2a2f45] ring-1 ring-white/10"><ChevronRight size={15} className="text-slate-400" /></span>
                        </button>

                        <p className="mt-5 text-center text-[11px] text-slate-500">
                            <Link to="/terms" className="hover:text-rose-200 hover:underline">Terms and Conditions</Link> · <Link to="/privacy" className="hover:text-rose-200 hover:underline">Privacy Policy</Link>
                        </p>
                    </div>
                </section>
            </div>
        </div>
    );
}
