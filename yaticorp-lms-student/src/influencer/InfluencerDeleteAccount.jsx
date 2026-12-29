/**
 * Delete my creator account, at /influencer/delete-account (2026-12-29).
 *
 * The App Store and Google Play require that every kind of account made in the app can be deleted in it;
 * students have /delete-account (pages/legal/DeleteAccount.jsx), and this is the same for influencers. Two
 * short steps: what goes and what stays (from the server, for this account), then the password. Someone who
 * signed in a moment ago is not asked for it — the way through for anyone who has forgotten theirs.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock, Minus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import influencerApi, { deleteAfterSignIn, forgetInfluencer, hasInfluencerSession, readInfluencer, readInfluencerAdminView } from './influencerSession';
import { COMPANY } from '../pages/legal/company';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const STEPS = ['What happens', 'Confirm'];

function Shell({ children }) {
    return (
        <div className="min-h-screen bg-slate-50 text-slate-800">
            <header className="border-b border-slate-200/70 bg-white">
                <div className="mx-auto flex h-16 max-w-3xl items-center gap-2.5 px-4 sm:px-6">
                    <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-7 max-w-[7.5rem] object-contain" />
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700"><Sparkles size={12} /> Creator</span>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
        </div>
    );
}

/** One line of the ledger: what goes (a red dash) or what stays (a lock). */
function Line({ kept = false, children }) {
    return (
        <li className="flex items-start gap-3 py-2.5 text-sm leading-relaxed text-slate-700">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${kept ? 'bg-slate-100 text-slate-500' : 'bg-red-50 text-red-600'}`}>
                {kept ? <Lock size={11} /> : <Minus size={12} strokeWidth={3} />}
            </span>
            <span>{children}</span>
        </li>
    );
}

export default function InfluencerDeleteAccount() {
    // Read once: after the delete the session is gone, and this page must stay to say so.
    const [signedIn] = useState(hasInfluencerSession);
    const [me] = useState(readInfluencer);
    const [adminView] = useState(readInfluencerAdminView);
    const [info, setInfo] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [step, setStep] = useState(0);
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState(null);
    const passwordRef = useRef(null);

    const load = () => {
        setLoadError('');
        influencerApi.get('/me/deletion')
            .then((r) => setInfo(r.data))
            .catch((e) => setLoadError(e.response?.data?.message || 'Could not load your account. Check your connection.'));
    };
    useEffect(() => { if (signedIn && !adminView) load(); }, [signedIn, adminView]);
    useEffect(() => { if (step === 1) passwordRef.current?.focus(); }, [step]);

    if (!signedIn) return <Navigate to="/delete-account" replace />;

    const needsPassword = info?.needsPassword !== false;
    const ready = !busy && (!needsPassword || !!password);

    const submit = async (e) => {
        e.preventDefault();
        if (!ready) return;
        setBusy(true); setError('');
        try {
            const r = await influencerApi.delete('/me', { data: needsPassword ? { password } : {} });
            forgetInfluencer();
            setDone(r.data);
        } catch (err) {
            const d = err.response?.data || {};
            // The few minutes after signing in ran out while this page was open: the password is asked for after all.
            if (d.code === 'PASSWORD_NEEDED') setInfo((x) => ({ ...x, needsPassword: true }));
            setError(d.message || 'Could not delete your account. Check your connection and try again.');
        } finally { setBusy(false); }
    };

    // Forgot the password: signing in again with Google or Apple confirms who they are instead.
    const signInAgain = () => { deleteAfterSignIn(); forgetInfluencer(); window.location.assign('/influencer/login'); };

    if (done) {
        return (
            <Shell>
                <div className="mx-auto max-w-lg text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"><CheckCircle2 size={26} /></span>
                    <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight text-slate-900">Your creator account is deleted</h1>
                    <p className="mt-3 text-[15px] text-slate-500">Your profile, sign-in and unpaid quotes are gone, and you are signed out on this device. Thank you for creating with us.</p>
                    <ul className="mt-6 space-y-2 text-left text-sm text-slate-600">
                        {done.quotes?.kept > 0 && <li className="rounded-xl bg-white p-3 ring-1 ring-slate-200">{many(done.quotes.kept, 'payment record')} {done.quotes.kept === 1 ? 'was' : 'were'} kept, as accounting and tax rules require.</li>}
                        {done.owed?.count > 0 && done.owed.payoutAdded && <li className="rounded-xl bg-white p-3 ring-1 ring-slate-200">We still owe you <b className="text-slate-900">{inr(done.owed.amount)}</b>. It will be sent to the payout details you gave.</li>}
                        {done.apple && <li className="rounded-xl bg-white p-3 ring-1 ring-slate-200">{done.appleRevoke === 'revoked'
                            ? 'YATICORPX3 was removed from the apps that use your Apple ID.'
                            : 'To remove YATICORPX3 from your Apple ID too: Settings → your name → Sign in with Apple → YATICORPX3 → Stop using.'}</li>}
                    </ul>
                    <button type="button" onClick={() => window.location.assign('/influencer')} className="mt-8 w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300">Done</button>
                </div>
            </Shell>
        );
    }

    if (adminView) {
        return (
            <Shell>
                <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">You are viewing this creator’s dashboard as an administrator. Only the creator can delete their account here; use Admin → Influencers → Creators to remove one.</p>
                <Link to="/influencer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"><ArrowLeft size={15} /> Back to the dashboard</Link>
            </Shell>
        );
    }

    const q = info?.quotes || {};
    const owed = info?.owed || {};

    return (
        <Shell>
            <Link to="/influencer" className="inline-flex items-center gap-1.5 rounded-lg py-1 text-sm font-semibold text-slate-500 transition hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"><ArrowLeft size={15} /> Back to your studio</Link>
            <p className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-red-600"><Trash2 size={13} /> Delete account</p>
            <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[32px]">Delete your creator account</h1>
            {me && <p className="mt-2 text-[15px] text-slate-500">Signed in as <span className="font-semibold text-slate-700">{me.name}</span> · {me.email}</p>}

            <ol className="mt-8 grid max-w-xs grid-cols-2 gap-1.5" aria-label="Steps">
                {STEPS.map((t, i) => (
                    <li key={t} aria-current={i === step ? 'step' : undefined}>
                        <span className={`block h-1.5 rounded-full transition-colors ${i <= step ? 'bg-red-600' : 'bg-slate-200'}`} />
                        <span className={`mt-1.5 block text-xs font-semibold ${i === step ? 'text-red-700' : 'text-slate-500'}`}>{i + 1}. {t}</span>
                    </li>
                ))}
            </ol>

            {loadError && (
                <div role="alert" className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {loadError}
                    <button type="button" onClick={load} className="inline-flex shrink-0 items-center gap-1 font-semibold hover:underline">Try again <ArrowRight size={14} /></button>
                </div>
            )}
            {!info && !loadError && <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>}

            {info && step === 0 && (
                <div className="mt-8">
                    <div className="grid gap-px overflow-hidden rounded-3xl bg-slate-200 ring-1 ring-slate-200 sm:grid-cols-2">
                        <section className="bg-white p-5 sm:p-6">
                            <h2 className="text-sm font-semibold text-slate-900">Removed for good</h2>
                            <ul className="mt-2 divide-y divide-slate-100">
                                <Line>Your account: name, email, mobile number, password and your Google or Apple sign-in</Line>
                                <Line>Your creator profile, channel logo and linked channels</Line>
                                <Line>Your UPI or bank details{owed.count > 0 && owed.payoutAdded ? ', except on the payment still owed to you' : ''}</Line>
                                <Line>Your activity history in the studio</Line>
                                <Line>{q.removed > 0 ? `${many(q.removed, 'quote')} that did not reach payment, with ${q.removed === 1 ? 'its' : 'their'} scripts and signatures` : 'Any quote that has not reached payment, with its script and signature'}</Line>
                            </ul>
                        </section>
                        <section className="bg-slate-50/70 p-5 sm:p-6">
                            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><ShieldCheck size={15} className="text-slate-500" /> Kept, because the law requires it</h2>
                            <ul className="mt-2 divide-y divide-slate-200/70">
                                <Line kept>{q.kept > 0 ? `${many(q.kept, 'quote')} we paid or still owe you for` : 'Quotes we paid you for (you have none)'}: the signed quote and its payment, as records for accounting and tax</Line>
                                <Line kept>Nothing else. These records are no longer linked to an account, and no one can sign in with your details.</Line>
                            </ul>
                        </section>
                    </div>

                    {owed.count > 0 && (
                        <div role="status" className={`mt-4 flex gap-3 rounded-2xl border p-4 text-sm ${owed.payoutAdded ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                            {owed.payoutAdded
                                ? <p><b>{inr(owed.amount)}</b> is still owed to you on {many(owed.count, 'verified video')}. We will still pay it: your payout details stay on that payment record so the money can reach you.</p>
                                : <p><b>{inr(owed.amount)}</b> is owed to you, but you have not added UPI or bank details, so it cannot be sent after you delete. <Link to="/influencer" className="font-semibold underline">Add them in Profile first.</Link></p>}
                        </div>
                    )}
                    {q.inProgress > 0 && (
                        <div role="status" className="mt-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                            <p>{many(q.inProgress, 'campaign')} in progress will be cancelled and removed. A video that has not been verified yet is not paid, so finish {q.inProgress === 1 ? 'it' : 'them'} first if you want to be paid.</p>
                        </div>
                    )}
                    {info.apple && <p className="mt-4 text-sm text-slate-500">You use Sign in with Apple here. Deleting also removes YATICORPX3 from your Apple ID where we can; the last screen says if you need to do it yourself.</p>}

                    <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
                        <Link to="/influencer" className="inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300">Keep my account</Link>
                        <button type="button" onClick={() => { setStep(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300">Continue <ArrowRight size={16} /></button>
                    </div>
                </div>
            )}

            {info && step === 1 && (
                <form onSubmit={submit} className="mt-8 max-w-md">
                    <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                        <p><b>This cannot be undone.</b> To work with us again you would apply as a new creator.</p>
                    </div>

                    {needsPassword ? (
                        <div className="mt-6">
                            <label htmlFor="inf-delete-password" className="mb-1.5 block text-[13px] font-semibold text-slate-600">Your password</label>
                            <div className="relative">
                                <input id="inf-delete-password" ref={passwordRef} type={show ? 'text' : 'password'} autoComplete="current-password" value={password}
                                    onChange={(e) => { setPassword(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby={error ? 'inf-delete-error' : undefined}
                                    className={`block w-full rounded-xl border bg-white px-4 py-3 pr-12 text-[15px] text-slate-800 shadow-sm transition focus:outline-none focus:ring-4 focus:ring-red-400/15 ${error ? 'border-red-400' : 'border-slate-200 focus:border-red-300'}`} />
                                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                            </div>
                            <p className="mt-2 text-xs text-slate-500">Forgot it? <button type="button" onClick={signInAgain} className="font-semibold text-indigo-700 hover:underline">Sign in again with Google or Apple</button> and you will come straight back here, with no password needed.</p>
                        </div>
                    ) : (
                        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-white p-4 text-sm text-slate-600 ring-1 ring-slate-200"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-600" /> You signed in a moment ago, so no password is needed.</p>
                    )}
                    {error && <p id="inf-delete-error" role="alert" className="mt-3 text-sm font-semibold text-red-600">{error}</p>}

                    <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <button type="button" onClick={() => { setStep(0); setError(''); }} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 disabled:opacity-60"><ArrowLeft size={16} /> Back</button>
                        <button type="submit" disabled={!ready} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-12px_rgba(220,38,38,0.7)] transition hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none">
                            {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} {busy ? 'Deleting…' : 'Delete my account'}
                        </button>
                    </div>
                    <p className="mt-6 text-xs text-slate-500">Something not working? Write to <a className="font-semibold text-indigo-700 hover:underline" href={`mailto:${COMPANY.privacyEmail}?subject=Delete%20my%20creator%20account`}>{COMPANY.privacyEmail}</a> from your registered email and we will delete it within 7 days.</p>
                </form>
            )}
        </Shell>
    );
}
