/**
 * Where an AI Passport sticker's QR lands when a phone camera reads it —
 * <app>/passport/<ID> — and /passport to scan or type one. It only says what
 * that passport is; nothing is linked here (2026-12-30, the user: "everyone
 * links from the dashboard popup"):
 *  - Not linked yet: "not activated", with the way in: create an account or
 *    sign in, then scan the sticker from the popup on the dashboard. The ID is
 *    kept (passportPending), so that popup opens with it already filled in.
 *    A student who is signed in already goes straight to that popup.
 *  - Linked: whose passport it is, by first name.
 * Server: GET /api/auth/passport/:code.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookMarked, ScanLine, X, Loader2, AlertCircle, ArrowRight, UserPlus, LogIn, BadgeCheck, Ban } from 'lucide-react';
import api from '../utils/api';
import { AuthContext } from '../context/AuthContext';
import { cleanPassport, setPendingPassport } from '../components/rewards/passportPending';

const SCANNER_ID = 'passport-landing-scanner';
/** "AIP0042" → "AIP 0042", as it is printed under the QR. */
const printed = (code) => String(code || '').replace(/^([A-Z]+)(\d{1,7})$/, '$1 $2');

/** The camera, reading one QR, then off. */
function Camera({ onRead, onFail }) {
    const readRef = useRef(onRead); readRef.current = onRead;
    const failRef = useRef(onFail); failRef.current = onFail;
    useEffect(() => {
        let cancelled = false;
        let inst = null;
        import('html5-qrcode').then(({ Html5Qrcode }) => {
            if (cancelled) return undefined;
            inst = new Html5Qrcode(SCANNER_ID);
            return inst.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => {
                if (cancelled) return;
                cancelled = true;
                readRef.current(text.trim());
            }, () => {});
        }).catch(() => { if (!cancelled) failRef.current(); });
        return () => {
            cancelled = true;
            if (inst) { try { Promise.resolve(inst.stop()).then(() => { try { inst.clear(); } catch { /* clear */ } }).catch(() => {}); } catch { /* not running */ } }
        };
    }, []);
    return <div id={SCANNER_ID} className="overflow-hidden rounded-2xl bg-black ring-1 ring-white/10" />;
}

const primary = 'flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 hover:brightness-110 disabled:opacity-50';
const secondary = 'flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-3 text-sm font-bold text-slate-200 hover:bg-white/10';

/** The passport's ID, as on its sticker, over a line saying what state it is in. */
function PassportBadge({ code, tone, icon: Icon, label }) {
    const tones = { wait: 'bg-amber-400/15 text-amber-200 ring-amber-400/10', ok: 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/10', off: 'bg-rose-500/15 text-rose-300 ring-rose-500/10' };
    return (
        <div className="text-center">
            <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ring-8 ${tones[tone]}`}><Icon size={28} aria-hidden /></span>
            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">AI Passport</p>
            <p className="mt-1 font-mono text-2xl font-black tracking-wider text-white">{printed(code)}</p>
            <p className="mt-2 text-sm font-semibold text-slate-300">{label}</p>
        </div>
    );
}

export default function PassportLanding() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    const code = cleanPassport(useParams().code);
    // What the server said about one ID: { of, state: 'free' | 'linked' | 'withdrawn' | 'unknown', passportCode, firstName }.
    const [answer, setAnswer] = useState(null);
    const info = answer?.of === code ? answer : null; // an answer about another ID is not this page's
    const [error, setError] = useState('');
    const [typed, setTyped] = useState('');
    const [scanning, setScanning] = useState(false);

    useEffect(() => {
        if (!code) return undefined;
        let alive = true;
        api.get(`/auth/passport/${encodeURIComponent(code)}`)
            .then((r) => { if (alive) setAnswer({ ...r.data, of: code }); })
            .catch((err) => {
                if (!alive) return;
                if (err.response?.status === 404) setAnswer({ of: code, state: 'unknown', passportCode: code });
                else setError(err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : 'This AI Passport could not be checked. Please try again.'));
            });
        return () => { alive = false; };
    }, [code]);

    // A free passport is kept for the dashboard popup. Signed in already: straight to that popup.
    const free = info?.state === 'free';
    useEffect(() => {
        if (!free) return;
        setPendingPassport(info.passportCode);
        if (!user) return;
        navigate('/', { replace: true });
        setTimeout(() => window.dispatchEvent(new Event('yati:passport-pending')), 0);
    }, [free, info, user, navigate]);

    const open = (raw) => {
        // The QR is a link ending in the ID, or the ID alone.
        const id = cleanPassport(String(raw || '').split(/[?#/=&]/).filter(Boolean).pop() || raw);
        if (!id) { setError('That QR could not be read. Try again.'); return; }
        setScanning(false); setError('');
        navigate(`/passport/${id}`);
    };

    return (
        <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#171a2b] p-4 text-slate-100">
            <span aria-hidden className="pointer-events-none absolute -top-40 right-1/4 -z-10 h-[28rem] w-[34rem] rounded-full bg-violet-600/25 blur-[130px]" />
            <span aria-hidden className="pointer-events-none absolute -bottom-48 -left-32 -z-10 h-[26rem] w-[26rem] rounded-full bg-amber-500/15 blur-[130px]" />
            <main className="w-full max-w-sm rounded-[28px] bg-[#232740] p-6 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.08] sm:p-7">
                <img src="/assets/YATICORP.png" alt="YATICORPX3" className="mx-auto mb-6 h-7 w-auto object-contain" />

                {!code ? (
                    /* ── No ID yet: scan the sticker, or type what is under it ── */
                    <>
                        <div className="text-center">
                            <h1 className="text-2xl font-black tracking-tight text-white">Check an AI Passport</h1>
                            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">Scan the QR on the last page of the AI Passport book.</p>
                        </div>
                        <div className="mt-5">
                            {scanning ? (
                                <div>
                                    <Camera onRead={open} onFail={() => { setScanning(false); setError('The camera is not available. Type the ID under the QR instead.'); }} />
                                    <button type="button" onClick={() => setScanning(false)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white"><X size={13} aria-hidden /> Stop camera — type instead</button>
                                </div>
                            ) : (
                                <form onSubmit={(e) => { e.preventDefault(); open(typed); }} className="space-y-3">
                                    <label htmlFor="passport-id" className="flex items-center gap-1.5 text-sm font-semibold text-slate-200"><BookMarked size={15} className="text-slate-400" /> AI Passport ID</label>
                                    <input id="passport-id" autoComplete="off" value={typed} maxLength={64} onChange={(e) => { setTyped(e.target.value.toUpperCase()); setError(''); }}
                                        placeholder="The ID under the QR" className="block w-full rounded-xl border border-white/10 bg-black/15 px-4 py-3.5 font-mono tracking-widest text-slate-100 placeholder-slate-500 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                    <button type="submit" disabled={!typed.trim()} className={primary}>Check <ArrowRight size={16} aria-hidden /></button>
                                    <button type="button" onClick={() => { setError(''); setScanning(true); }} className={secondary}><ScanLine size={15} aria-hidden /> Scan passport QR</button>
                                </form>
                            )}
                        </div>
                    </>
                ) : !info && !error ? (
                    <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" /> Checking this passport…</p>
                ) : info?.state === 'linked' ? (
                    /* ── Linked: whose it is ── */
                    <>
                        <PassportBadge code={info.passportCode} tone="ok" icon={BadgeCheck} label={info.firstName ? `This is ${info.firstName}’s passport` : 'This passport is linked to a student card'} />
                        <p className="mt-3 text-center text-xs leading-relaxed text-slate-400">It is linked for good and cannot be moved to another student.</p>
                        <Link to={user ? '/' : '/login'} className={`${secondary} mt-6`}>{user ? 'Open my dashboard' : 'Sign in'} <ArrowRight size={15} aria-hidden /></Link>
                    </>
                ) : info?.state === 'free' ? (
                    /* ── Not linked: how to activate it ── */
                    <>
                        <PassportBadge code={info.passportCode} tone="wait" icon={BookMarked} label="Not activated yet" />
                        <ol className="mt-5 space-y-2.5 rounded-2xl bg-black/20 p-4 text-sm text-slate-200 ring-1 ring-white/10">
                            {['Create your account, or sign in.', 'A popup on your dashboard asks for your passport.', 'Scan this QR there to link it and get your bonus.'].map((t, i) => (
                                <li key={t} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-black text-white">{i + 1}</span><span className="leading-snug">{t}</span></li>
                            ))}
                        </ol>
                        <Link to={`/signup?passport=${info.passportCode}`} className={`${primary} mt-5`}><UserPlus size={16} aria-hidden /> Create my account</Link>
                        <Link to="/login" className={`${secondary} mt-2.5`}><LogIn size={15} aria-hidden /> I have an account — sign in</Link>
                    </>
                ) : info ? (
                    /* ── Withdrawn, or an ID the server does not know ── */
                    <>
                        <PassportBadge code={info.passportCode} tone="off" icon={info.state === 'withdrawn' ? Ban : AlertCircle}
                            label={info.state === 'withdrawn' ? 'This passport has been withdrawn' : 'This passport was not recognised'} />
                        <p className="mt-3 text-center text-xs leading-relaxed text-slate-400">{info.state === 'withdrawn' ? 'Contact support for a new one.' : 'Check the ID printed under the QR and try again.'}</p>
                        <Link to="/passport" className={`${secondary} mt-6`}><ScanLine size={15} aria-hidden /> Check another passport</Link>
                    </>
                ) : null}

                {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm font-medium text-red-300"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</p>}
                {error && code && <button type="button" onClick={() => window.location.reload()} className={`${secondary} mt-3`}>Try again</button>}
                <p className="mt-6 text-center text-xs text-slate-500">One passport links to one student, for good. The bonus is paid once.</p>
            </main>
        </div>
    );
}
