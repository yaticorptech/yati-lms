/**
 * Digital Wellbeing — the student's own screen (2026-12-18). Here the student turns on sharing their phone use with a
 * linked parent, and can pause or stop it any time. Android app only (the web and iOS cannot read phone-wide usage);
 * for students under 18. Data only — the parent sees it, never controls the phone. The parent view lives in src/parent.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Lock, Moon, Pause, Play, Shield, ShieldCheck, Smartphone, X } from 'lucide-react';
import { wellbeingSupported, status as readStatus, enable, pause, resume, stop, syncNow } from '../native/wellbeing';

const SHARED = [
    'Total screen time and time per app',
    'How many times you unlock your phone',
    'Late-night use (after 11 pm)'
];
const NOT_SHARED = [
    'Your messages, chats, calls or contacts',
    'Your photos, files or what’s on your screen',
    'Your location'
];

function Shell({ children }) {
    return (
        <div className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
            <Link to="/" className="mb-4 inline-flex items-center gap-1.5 rounded-xl px-1 py-1.5 text-sm font-bold text-slate-600 transition hover:text-teal-700"><ArrowLeft size={18} /> Back</Link>
            {children}
        </div>
    );
}

function Hero({ children }) {
    return (
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-600 to-emerald-600 p-6 text-white shadow-lg shadow-teal-700/20">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur"><Smartphone size={14} /> Digital Wellbeing</span>
            {children}
        </section>
    );
}

export default function StudentWellbeing() {
    const supported = wellbeingSupported();
    const [st, setSt] = useState(null);         // server status { sharing, under18, age, lastSyncAt, device }
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState('');       // 'enable' | 'pause' | 'resume' | 'stop' | 'sync'
    const [error, setError] = useState('');
    const [dob, setDob] = useState('');

    const load = useCallback(() => {
        if (!supported) { setLoading(false); return; }
        readStatus().then((s) => setSt(s)).catch(() => setSt(null)).finally(() => setLoading(false));
    }, [supported]);
    useEffect(() => { load(); }, [load]);
    // Coming back from the Usage-access settings screen: refresh.
    useEffect(() => {
        const onResume = () => load();
        window.addEventListener('app:resume', onResume);
        return () => window.removeEventListener('app:resume', onResume);
    }, [load]);

    const needsDob = st && st.age == null;
    const run = async (name, fn) => {
        setBusy(name); setError('');
        try { const s = await fn(); if (s) setSt(s); else load(); }
        catch (e) {
            const code = e?.code || e?.response?.data?.code;
            setError(
                code === 'NO_PERMISSION' ? 'Usage access was not granted. Turn it on for YATICORPX3 to continue.'
                : code === 'OVER_18' ? 'Digital Wellbeing sharing is for students under 18.'
                : code === 'DOB_REQUIRED' ? 'Please enter your date of birth.'
                : code === 'ANDROID_ONLY' ? 'This works only in the YATICORPX3 Android app.'
                : e?.response?.data?.message || 'Something went wrong. Please try again.'
            );
        } finally { setBusy(''); }
    };

    if (loading) return <Shell><div className="flex items-center justify-center gap-2 py-24 text-slate-500"><Loader2 className="animate-spin" size={20} /> Loading…</div></Shell>;

    // Not the Android app: honest explainer.
    if (!supported) {
        return (
            <Shell>
                <Hero><h1 className="mt-3 text-2xl font-extrabold">Share screen time with a parent</h1>
                    <p className="mt-1.5 text-sm text-teal-50/95">This needs the YATICORPX3 Android app on your phone.</p></Hero>
                <div className="mt-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                    <p className="text-sm text-slate-600">A website can’t read your phone’s screen time, so this feature lives in the Android app. Install or open YATICORPX3 on your Android phone, then come back to this screen to turn it on.</p>
                </div>
            </Shell>
        );
    }

    // 18 or older: not eligible.
    if (st && st.under18 === false) {
        return (
            <Shell>
                <Hero><h1 className="mt-3 text-2xl font-extrabold">Digital Wellbeing</h1></Hero>
                <div className="mt-5 rounded-3xl border border-slate-100 bg-white p-5 text-center shadow-sm">
                    <Shield size={28} className="mx-auto text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">This feature is for students under 18.</p>
                    <p className="mt-1 text-xs text-slate-500">Sharing your phone use with a parent is not available on your account.</p>
                </div>
            </Shell>
        );
    }

    const sharing = st?.sharing || 'off';
    const on = sharing === 'active';
    const paused = sharing === 'paused';

    return (
        <Shell>
            <Hero>
                <h1 className="mt-3 text-2xl font-extrabold">{on ? 'Sharing is on' : paused ? 'Sharing is paused' : 'Share screen time with a parent'}</h1>
                <p className="mt-1.5 text-sm text-teal-50/95">
                    {on ? 'A daily summary of your phone use goes to your parent’s dashboard. You’re in control — pause or stop any time.'
                        : paused ? 'No new data is being shared. Your parent sees that it’s paused.'
                            : 'Choose to let a parent see how you use your phone. Nothing is shared until you turn it on.'}
                </p>
            </Hero>

            {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"><X size={16} className="mt-0.5 shrink-0" />{error}</p>}

            {/* Status + controls */}
            <div className="mt-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${on ? 'bg-teal-50 text-teal-700' : paused ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                        {on ? <ShieldCheck size={22} /> : paused ? <Pause size={20} /> : <Shield size={22} />}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-slate-900">{on ? 'Sharing with your parent' : paused ? 'Paused' : 'Not sharing'}</p>
                        <p className="text-xs text-slate-500">
                            {on && st?.lastSyncAt ? `Last sent ${new Date(st.lastSyncAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
                                : on ? 'Waiting for the first summary…' : paused ? 'Your parent sees the last data and that it’s paused.' : 'Turn it on below.'}
                            {st?.device ? ` · ${st.device}` : ''}
                        </p>
                    </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                    {!on && !paused && (
                        <button type="button" disabled={busy === 'enable'} onClick={() => run('enable', () => enable({ dateOfBirth: needsDob ? dob : undefined }))}
                            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-60">
                            {busy === 'enable' ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} Turn on sharing
                        </button>
                    )}
                    {on && (
                        <>
                            <button type="button" disabled={busy === 'sync'} onClick={() => run('sync', syncNow)} className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60">{busy === 'sync' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Sync now</button>
                            <button type="button" disabled={busy === 'pause'} onClick={() => run('pause', pause)} className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-700 transition hover:bg-amber-100 disabled:opacity-60">{busy === 'pause' ? <Loader2 size={16} className="animate-spin" /> : <Pause size={16} />} Pause</button>
                            <button type="button" disabled={busy === 'stop'} onClick={() => run('stop', stop)} className="inline-flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:opacity-60">{busy === 'stop' ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />} Stop</button>
                        </>
                    )}
                    {paused && (
                        <>
                            <button type="button" disabled={busy === 'resume'} onClick={() => run('resume', resume)} className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-60">{busy === 'resume' ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Resume</button>
                            <button type="button" disabled={busy === 'stop'} onClick={() => run('stop', stop)} className="inline-flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:opacity-60">{busy === 'stop' ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />} Stop</button>
                        </>
                    )}
                </div>

                {/* Date of birth, only when we don't already know the student's age and they're turning it on. */}
                {!on && !paused && needsDob && (
                    <label className="mt-4 block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Your date of birth</span>
                        <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)}
                            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100" />
                        <span className="mt-1 block text-xs text-slate-500">Needed to confirm you’re under 18. Only you and your parent see your wellbeing.</span>
                    </label>
                )}
            </div>

            {/* What is and isn't shared */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><ShieldCheck size={16} className="text-teal-600" /> Your parent will see</h2>
                    <ul className="mt-3 space-y-2">{SHARED.map((s) => <li key={s} className="flex items-start gap-2 text-sm text-slate-700"><Check size={16} className="mt-0.5 shrink-0 text-teal-600" />{s}</li>)}</ul>
                </div>
                <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><Lock size={16} className="text-slate-500" /> Never shared</h2>
                    <ul className="mt-3 space-y-2">{NOT_SHARED.map((s) => <li key={s} className="flex items-start gap-2 text-sm text-slate-600"><X size={16} className="mt-0.5 shrink-0 text-slate-400" />{s}</li>)}</ul>
                </div>
            </div>

            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
                <Moon size={15} className="mt-0.5 shrink-0 text-slate-400" />
                While sharing is on, a notice stays in your phone’s status bar. You can pause or stop here any time, or by turning off Usage access in your phone’s Settings. Your parent only views this data — they can’t lock apps or set limits from it.
            </p>
        </Shell>
    );
}
