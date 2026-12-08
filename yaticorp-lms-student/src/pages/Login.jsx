/**
 * @author Preethesh Kulal
 * @description Student login page with card number, password and forgot password support
 */
import ProfileImage from '../components/ProfileImage';
import React, { useState, useContext, useEffect, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import DeviceLimitDialog from '../components/DeviceLimitDialog';
import DemoDashboardChooser from '../components/DemoDashboardChooser';
import { Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { startCardCamera, cameraTrouble } from '../utils/cardCamera';
import SupportDialog from '../components/SupportDialog';
import AuthBrandPanel from '../components/AuthBrandPanel';
import { isNative } from '../native/platform';
import useBackClose from '../native/useBackClose';
import { SESSION_ENDED_KEY } from '../utils/sessionExpiry';
import teacherApi, { enterTeacher, hasTeacherSession, TEACHER_SESSION_ENDED } from '../teacher/teacherSession';
import parentApi, { enterParent, hasParentSession } from '../parent/parentSession';
import influencerApi, { enterInfluencer, hasInfluencerSession, PENDING_GOOGLE } from '../influencer/influencerSession';
import GoogleButton from '../influencer/GoogleButton';
import { Mail, KeyRound, MessageCircleQuestion, X, CheckCircle2, Send, Eye, EyeOff, ScanLine, Keyboard, Loader2, CameraOff, QrCode, Lock, ArrowRight, ChevronRight, PlayCircle, CreditCard, Info, ShieldCheck, RefreshCw } from 'lucide-react';

// --- Forgot Password Modal ---
// Three steps: the card (scanned, or its number typed), then whose account it
// is — the name and a partly hidden email, from the server — to confirm, and
// only then the link is sent. There is no Student / Teacher choice any more
// (2026-10-30): a card is looked up as a student's, then as a teacher's, and
// the link is sent from whichever side it belongs to.
const FORGOT_SCANNER_ID = 'forgot-card-scanner';
const SIDES = {
    student: { client: api, base: '/auth/student/forgot-password' },
    teacher: { client: teacherApi, base: '/auth/forgot-password' }
};
const ForgotPasswordModal = ({ onClose }) => {
    // Whose account the card or email turned out to be.
    const [side, setSide] = useState('student');
    const { client, base } = SIDES[side];
    const [step, setStep] = useState('card');          // 'card' | 'confirm' | 'sent'
    const [mode, setMode] = useState('scan');          // 'scan' | 'manual' | 'email'
    const [scanning, setScanning] = useState(false);
    const [cardNumber, setCardNumber] = useState('');
    // A teacher with no AI card is found by the email they gave at set-up (for the reset link only; they sign in by mobile number).
    const [email, setEmail] = useState('');
    const byEmail = mode === 'email';
    const who = () => (byEmail ? { email: email.trim() } : { cardNumber });
    const [account, setAccount] = useState(null);      // { name, email }
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const scannerRef = useRef(null);
    // Android's back button closes this, rather than leaving the page.
    useBackClose(onClose);

    const stopScanner = () => {
        const inst = scannerRef.current;
        scannerRef.current = null;
        if (!inst) return;
        try { Promise.resolve(inst.stop()).then(() => { try { inst.clear(); } catch { /* already clear */ } }).catch(() => {}); } catch { /* was not running */ }
    };

    // The card's account, to confirm.
    const lookUp = async (number) => {
        setLoading(true);
        setError('');
        try {
            let res;
            let found = 'teacher';
            if (byEmail) res = await SIDES.teacher.client.post(`${SIDES.teacher.base}/preview`, { email: email.trim() });
            else {
                // A student's card, or else a teacher's.
                try { res = await SIDES.student.client.post(`${SIDES.student.base}/preview`, { cardNumber: number }); found = 'student'; }
                catch (err) {
                    if (err.response?.status !== 404) throw err;
                    try { res = await SIDES.teacher.client.post(`${SIDES.teacher.base}/preview`, { cardNumber: number }); }
                    catch (e2) { if (e2.response?.status === 404) throw err; throw e2; }
                }
            }
            setSide(found);
            setCardNumber(number);
            setAccount(res.data);
            setStep('confirm');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not look up that card. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // A scanned code: the server turns it into the card number, then the account.
    const resolveScan = async (code) => {
        stopScanner();
        setScanning(false);
        setLoading(true);
        setError('');
        try {
            // A student's card answers here; a teacher's is read by the teacher side.
            const res = await api.post('/auth/card-scan', { code })
                .catch((err) => { if (err.response?.data?.code === 'TEACHER_CARD') return teacherApi.post('/auth/card-scan', { code }); throw err; });
            await lookUp(String(res.data.cardNumber));
        } catch (err) {
            setLoading(false);
            setError(err.response?.data?.message || 'That card could not be read. Try again, or type the number.');
        }
    };

    useEffect(() => {
        if (!scanning) { stopScanner(); return undefined; }
        let cancelled = false;
        import('html5-qrcode').then(({ Html5Qrcode }) => {
            if (cancelled) return undefined;
            const inst = new Html5Qrcode(FORGOT_SCANNER_ID);
            scannerRef.current = inst;
            return startCardCamera(inst, Html5Qrcode, 200, (text) => { if (!cancelled) resolveScan(text); });
        }).catch((err) => {
            if (cancelled) return;
            scannerRef.current = null;
            setScanning(false);
            // What stopped the camera, and what to do (2026-11-21): not one line for every reason.
            setError(cameraTrouble(err));
            setMode('manual');
        });
        return () => { cancelled = true; stopScanner(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scanning]);
    useEffect(() => () => stopScanner(), []);

    const send = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await client.post(base, who());
            setMessage(res.data.message);
            setStep('sent');
        } catch (err) {
            setError(err.response?.data?.message || 'Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const startOver = () => { setAccount(null); setCardNumber(''); setError(''); setStep('card'); };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div role="dialog" aria-modal="true" aria-labelledby="forgot-password-title" className="bg-[#2a2f45] rounded-2xl shadow-2xl ring-1 ring-white/10 w-full max-w-sm overflow-hidden">
                <div className="flex justify-between items-center p-6 border-b border-white/5 bg-white/[0.04]">
                    <div className="flex items-center space-x-3">
                        <div className="p-2 bg-indigo-500/20 rounded-lg"><KeyRound size={18} className="text-indigo-300" /></div>
                        <h2 id="forgot-password-title" className="text-lg font-bold text-slate-100">Forgot Password</h2>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-200 transition-colors"><X size={20} /></button>
                </div>
                <div className="p-6">
                    {step === 'sent' ? (
                        <div className="text-center">
                            <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Mail size={24} className="text-emerald-400" />
                            </div>
                            <p className="text-slate-100 font-bold">Check your email</p>
                            <p className="mt-1 text-slate-300 text-sm">We sent a reset link to <span className="font-semibold text-slate-100">{account?.email}</span>. It works for 1 hour.</p>
                            {message && <p className="sr-only">{message}</p>}
                            <button onClick={onClose} className="mt-5 px-6 py-2.5 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors text-sm">Close</button>
                        </div>
                    ) : step === 'confirm' ? (
                        <div className="space-y-4">
                            <p className="text-sm text-slate-400">Is this your account? The reset link will go to this email.</p>
                            <div className="flex items-center gap-3 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-indigo-50 to-violet-50 p-4">
                                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-black text-white shadow-md ring-2 ring-white">
                                    <ProfileImage src={account?.photo} alt="" className="h-full w-full object-cover" fallback={(account?.name || '?').trim()[0]?.toUpperCase()} />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate font-bold text-white">{account?.name}</p>
                                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-slate-300"><Mail size={13} className="shrink-0 text-indigo-300" /> {account?.email}</p>
                                    <p className="mt-0.5 font-mono text-xs tracking-wider text-slate-400">{cardNumber}</p>
                                </div>
                            </div>
                            {error && <div role="alert" className="bg-red-500/10 border border-red-400/30 text-red-300 p-3 rounded-lg text-sm">{error}</div>}
                            <div className="flex justify-end gap-3">
                                <button type="button" onClick={startOver} disabled={loading} className="px-4 py-2 text-slate-300 font-medium hover:bg-white/10 rounded-lg transition-colors text-sm">Not me</button>
                                <button type="button" onClick={send} disabled={loading} className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors text-sm disabled:opacity-50">
                                    {loading ? <><Loader2 size={15} className="animate-spin" /> Sending…</> : <><Send size={15} /> Yes, send link</>}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <p className="text-sm text-slate-400">Scan your card or type its number. We'll show you the account before sending a reset link to its email.</p>

                            <div role="tablist" className="grid grid-cols-3 gap-1 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] p-1">
                                {[['scan', 'Scan Card', ScanLine], ['manual', 'Type Instead', Keyboard], ['email', 'Email', Mail]].map(([id, label, Icon]) => (
                                    <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => { setError(''); setScanning(false); setMode(id); }}
                                        className={`inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-bold transition-all sm:text-sm ${mode === id ? 'bg-white/10 text-white shadow-sm ring-1 ring-white/15' : 'text-slate-400 hover:text-white'}`}>
                                        <Icon size={15} className="shrink-0" /> <span className="truncate">{label}</span>
                                    </button>
                                ))}
                            </div>

                            {error && <div role="alert" className="bg-red-500/10 border border-red-400/30 text-red-300 p-3 rounded-lg text-sm">{error}</div>}

                            {byEmail ? (
                                <form onSubmit={(e) => { e.preventDefault(); lookUp(''); }} className="space-y-4">
                                    <div>
                                        <label htmlFor="forgot-email" className="block text-sm font-semibold text-slate-200 mb-1">Email</label>
                                        <input id="forgot-email" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)}
                                            className="w-full px-4 py-3 border border-white/15 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-100"
                                            placeholder="The email on your account" />
                                        <p className="mt-1 text-xs text-slate-400">For a teacher without a card: the email you gave when you set up your account. The reset link goes there.</p>
                                    </div>
                                    <div className="flex justify-end space-x-3">
                                        <button type="button" onClick={onClose} className="px-4 py-2 text-slate-300 font-medium hover:bg-white/10 rounded-lg transition-colors text-sm">Cancel</button>
                                        <button type="submit" disabled={loading} className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors text-sm disabled:opacity-50">
                                            {loading ? <><Loader2 size={15} className="animate-spin" /> Checking…</> : <>Continue <ArrowRight size={15} /></>}
                                        </button>
                                    </div>
                                </form>
                            ) : mode === 'scan' ? (
                                <div className="rounded-2xl border-2 border-dashed border-indigo-400/30 bg-gradient-to-br from-indigo-500/[0.08] via-white/[0.02] to-violet-500/[0.08] p-5 text-center">
                                    {/* html5-qrcode needs this element present before it starts. */}
                                    <div id={FORGOT_SCANNER_ID} className={`overflow-hidden rounded-xl bg-slate-900 ${scanning ? 'block' : 'hidden'}`} />
                                    {!scanning ? (
                                        <>
                                            <button type="button" onClick={() => { setError(''); setScanning(true); }} disabled={loading} aria-label="Scan your card"
                                                className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-200 shadow-lg shadow-black/40 ring-1 ring-indigo-400/30 transition-transform hover:scale-105 disabled:opacity-60">
                                                {loading ? <Loader2 size={34} className="animate-spin" /> : <ScanLine size={38} strokeWidth={1.8} />}
                                            </button>
                                            <p className="mt-3 font-bold text-white">{loading ? 'Finding your account…' : 'Scan your card'}</p>
                                            <p className="mt-0.5 text-xs text-slate-400">Hold the QR code on your card up to the camera</p>
                                        </>
                                    ) : (
                                        <button type="button" onClick={() => setScanning(false)}
                                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#2a2f45] py-2 text-xs font-bold text-slate-300 hover:bg-white/5">
                                            <X size={13} /> Stop the camera
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <form onSubmit={(e) => { e.preventDefault(); lookUp(cardNumber); }} className="space-y-4">
                                    <div>
                                        <label htmlFor="forgot-card-number" className="block text-sm font-semibold text-slate-200 mb-1">Card Number</label>
                                        <input id="forgot-card-number" required maxLength={12} inputMode="numeric" pattern="[0-9]*" autoComplete="username" value={cardNumber} onChange={e => setCardNumber(e.target.value.replace(/\D/g, ''))}
                                            className="w-full px-4 py-3 border border-white/15 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono tracking-wider text-slate-100"
                                            placeholder="12-Digit Card Number" />
                                    </div>
                                    <div className="flex justify-end space-x-3">
                                        <button type="button" onClick={onClose} className="px-4 py-2 text-slate-300 font-medium hover:bg-white/10 rounded-lg transition-colors text-sm">Cancel</button>
                                        <button type="submit" disabled={loading} className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors text-sm disabled:opacity-50">
                                            {loading ? <><Loader2 size={15} className="animate-spin" /> Checking…</> : <>Continue <ArrowRight size={15} /></>}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

// A twinkling star. Module-level so the page's re-renders (every keystroke
// in the password box) do not remount it and restart its animation.
// --- Main Login Page ---
const Login = () => {
    const { user, login, replaceDevice, enterApp } = useContext(AuthContext);
    const navigate = useNavigate();
    // A 3rd device: the popup to swap it in (components/DeviceLimitDialog).
    const [deviceConflict, setDeviceConflict] = useState(null);
    // A demo card's scan: its session and switch pass, held while the presenter picks a dashboard (components/DemoDashboardChooser).
    const [demoSession, setDemoSession] = useState(null);
    // Where the student was heading when they were asked to sign in (a link
    // to a lesson, a page left when the session ended). Only a path in this
    // app is taken; anything else means the dashboard.
    // Signing in always opens the Dashboard, never the page the student was
    // on when signed out (that used to bring them back to Career Path).
    const next = '/';
    const swapped = Boolean(useLocation().state?.authSwapFrom);
    const [cardNumber, setCardNumber] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showForgot, setShowForgot] = useState(false);
    const [showContact, setShowContact] = useState(false);
    const errorRef = useRef(null);
    const scanButtonRef = useRef(null);
    // Sent here because the server no longer accepted the saved login
    // (utils/sessionExpiry): said once, so it is not a mystery why they are
    // signing in again. Read on the first render; cleared below.
    const [sessionEnded] = useState(() => { try { return ['device', 'replaced'].includes(sessionStorage.getItem(SESSION_ENDED_KEY)) ? sessionStorage.getItem(SESSION_ENDED_KEY) : sessionStorage.getItem(SESSION_ENDED_KEY) === '1' || sessionStorage.getItem(TEACHER_SESSION_ENDED) === '1'; } catch { return false; } });
    useEffect(() => { try { sessionStorage.removeItem(SESSION_ENDED_KEY); sessionStorage.removeItem(TEACHER_SESSION_ENDED); } catch { /* storage off */ } }, []);

    /* One box for everyone (2026-10-30): the card number or the mobile
       number, and the password. The server says whose account it is — a
       student's, or a teacher's (then the teacher sign-in finishes it) — and
       the person lands on their own dashboard. No Student / Teacher choice. */
    /* Signing in by card.
       The number is printed on the card and twelve digits long, which is a
       tedious thing to copy correctly on a phone. The camera reads the card's
       QR instead and the server turns it into the number, so the student only
       has their password left to type. Typing the number by hand is still
       there for a broken camera or a worn card. A teacher with no AI card
       types the mobile number their organization added them with, in the
       same box — nobody signs in by email (2026-10-31). */
    const [scanning, setScanning] = useState(false);
    const [scanError, setScanError] = useState('');
    const [scannedCard, setScannedCard] = useState(false);
    // Whose card the scan read, from the server.
    const [scannedName, setScannedName] = useState('');
    // A typed number, checked when the student moves on to the password:
    // 'checking' | 'error' (with cardCheckError) | '' — found is scannedCard.
    const [cardCheck, setCardCheck] = useState('');
    const [cardCheckError, setCardCheckError] = useState('');
    const checkedNumberRef = useRef('');
    // One box takes a card or a mobile number (2026-10-30), so only a plain
    // 12-digit entry is checked as a card; a number that is not a card (a
    // mobile, a teacher's card) is simply left for the sign-in to decide.
    const checkTypedCard = async () => {
        const number = cardNumber.trim();
        if (scanning || !number || scannedCard || checkedNumberRef.current === number) return;
        checkedNumberRef.current = number;
        if (!/^\d{12}$/.test(number)) return;
        setCardCheck('checking'); setCardCheckError('');
        try {
            const res = await api.post('/auth/card-scan', { code: number, typed: true });
            if (checkedNumberRef.current !== number) return;
            setScannedName(res.data?.name || '');
            setScannedCard(true);
            setCardCheck('');
        } catch (err) {
            if (checkedNumberRef.current !== number) return;
            // The server's own words under the box (2026-11-16: they were dropped, so the hint never showed). Not for a
            // teacher's card, or a "91" + mobile number that is no card: those are for the sign-in itself to decide.
            const code = err.response?.data?.code;
            const maybePhone = /^91[6-9]\d{9}$/.test(number) && err.response?.status === 404 && !code;
            const msg = err.response?.data?.message;
            // A parent's card (2026-11-19): found, and its holder's name shown, as a student's is.
            if (code === 'PARENT_CARD') { setScannedName(err.response.data.name || ''); setScannedCard(true); setCardCheck(''); return; }
            if (msg && code !== 'TEACHER_CARD' && !maybePhone && err.response?.status < 500) { setCardCheckError(msg); setCardCheck('error'); }
            else setCardCheck('');
        }
    };
    const [showHow, setShowHow] = useState(false);
    const scannerRef = useRef(null);
    const passwordRef = useRef(null);
    const SCANNER_ID = 'login-card-scanner';

    const stopScanner = () => {
        const inst = scannerRef.current;
        scannerRef.current = null;
        // stop() and clear() throw synchronously when the camera is not
        // running (start still pending, or already stopped) — guard both.
        if (!inst) return;
        try {
            Promise.resolve(inst.stop()).then(() => { try { inst.clear(); } catch { /* already clear */ } }).catch(() => {});
        } catch { /* was not running */ }
    };

    // Hand the scanned code to the server, which answers with the card number.
    const resolveScan = async (decodedText) => {
        stopScanner();
        setScanning(false);
        setScanError('');
        setLoading(true);
        try {
            // A student's card answers here; a teacher's is read by the teacher side.
            let res;
            try { res = await api.post('/auth/card-scan', { code: decodedText }); }
            catch (err) {
                // A parent's card: its number, to sign in with (2026-11-19).
                if (err.response?.data?.code === 'PARENT_CARD') res = { data: { cardNumber: err.response.data.cardNumber, name: err.response.data.name } };
                else if (err.response?.data?.code !== 'TEACHER_CARD') throw err;
                else res = await teacherApi.post('/auth/card-scan', { code: decodedText });
            }
            // A demo (presentation) card signs in by its scan alone, and opens any dashboard: the presenter picks.
            if (res.data?.token && res.data?.demo) { setDemoSession(res.data); return; }
            // A developer card signs in by its scan alone: straight to the dashboard.
            if (res.data?.token && res.data?.role !== 'teacher') { enterApp(res.data, next); return; }
            // A developer teacher card signs in by its scan alone too.
            if (res.data?.token) { enterTeacher(res.data); return; }
            setCardNumber(res.data.cardNumber);
            setScannedName(res.data.name || '');
            setScannedCard(true);
            setError('');
            setTimeout(() => passwordRef.current?.focus(), 60);
        } catch (err) {
            setScanError(
                err.response?.data?.message
                    || (!err.response
                        ? 'Could not reach the server to check that card. Make sure the server is running and you are online, then try again or type the number.'
                        : 'That card could not be read. Try again, or type the number.')
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!scanning) { stopScanner(); return undefined; }
        let cancelled = false;
        // The scanner library is fetched when the camera is first asked for,
        // not with the page: most sign-ins never open it.
        import('html5-qrcode').then(({ Html5Qrcode }) => {
            if (cancelled) return undefined;
            const inst = new Html5Qrcode(SCANNER_ID);
            scannerRef.current = inst;
            // The back camera on a phone, the laptop's own where there is none (utils/cardCamera.js).
            return startCardCamera(inst, Html5Qrcode, 220, (decodedText) => { if (!cancelled) resolveScan(decodedText); });
        }).catch((err) => {
            if (cancelled) return;
            scannerRef.current = null;
            setScanning(false);
            // What stopped the camera, and what to do (2026-11-21): not one line for every reason.
            setScanError(cameraTrouble(err));
        });
        return () => { cancelled = true; stopScanner(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scanning]);

    useEffect(() => () => stopScanner(), []);

    // Android's back button closes the "How it works" sheet, rather than leaving the page.
    useBackClose(() => setShowHow(false), showHow);

    // A new error is brought into view (role="alert" also reads it out).
    useEffect(() => {
        if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' });
    }, [error]);

    if (user) return <Navigate to={next} replace />;
    // A teacher is signed in on this device: their dashboard.
    if (hasTeacherSession()) return <Navigate to="/teacher" replace />;
    if (hasParentSession()) return <Navigate to="/parent" replace />;
    if (hasInfluencerSession()) return <Navigate to="/influencer" replace />;

    const failed = (message) => { setError(message); setLoading(false); passwordRef.current?.focus(); };
    const parentSignIn = async (body) => {
        try { enterParent((await parentApi.post('/auth/login', body)).data); }
        catch (err) { failed(err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : 'Sign-in failed')); }
    };
    // An influencer (2026-11-24): their email and password, or Google below.
    const influencerSignIn = async (body) => {
        try { enterInfluencer((await influencerApi.post('/auth/login', body)).data); }
        catch (err) { failed(err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : 'Sign-in failed')); }
    };
    // Google: signed in, or a new Google account — finish registering on the sign-up page.
    const onGoogle = (data) => {
        if (data.token) { enterInfluencer(data); return; }
        try { sessionStorage.setItem(PENDING_GOOGLE, JSON.stringify({ ticket: data.ticket, email: data.email, name: data.name, picture: data.picture })); } catch { /* storage off */ }
        navigate('/signup?as=influencer');
    };
    const teacherSignIn = async (body) => {
        try { enterTeacher((await teacherApi.post('/auth/login', body)).data); }
        catch (err) { failed(err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : 'Sign-in failed')); }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        // In scan mode there is no number box for the browser to insist on,
        // so an empty card went to the server and came back as "Invalid card
        // number or password" — about a password the student had typed right.
        const typed = cardNumber.trim();
        if (!typed) {
            setError('Enter your card number or mobile number, or scan your card.');
            document.getElementById('login-card-number')?.focus();
            return;
        }
        setLoading(true);
        // An email: only influencers sign in with one.
        if (typed.includes('@')) { await influencerSignIn({ email: typed, password }); return; }
        const res = await login(typed, password, next);
        // On success the page is already on its way to the dashboard: the
        // button keeps saying so until it gets there.
        if (res.success) return;
        // A teacher's card or number: the teacher sign-in finishes it, and they land on their dashboard.
        if (res.code === 'TEACHER_CARD' || res.code === 'TEACHER_ACCOUNT') { await teacherSignIn({ login: typed, password }); return; }
        // A parent's card or number (2026-11-19): the parent sign-in finishes it, and they land on their dashboard.
        if (res.code === 'PARENT_CARD' || res.code === 'PARENT_ACCOUNT') { await parentSignIn({ login: typed, password }); return; }
        if (res.code === 'DEVICE_LIMIT' && res.device) { setDeviceConflict(res.device); setLoading(false); return; }
        failed(res.error);
    };

    return (
        <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#171a2b] p-4 text-slate-100 sm:p-6 lg:p-10">
            {/* Quiet backdrop: a fine grid and two soft glows behind the card. */}
            <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-[0.35] [background-image:linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
            <span aria-hidden className="pointer-events-none absolute -top-48 left-1/4 -z-10 h-[32rem] w-[40rem] rounded-full bg-indigo-600/20 blur-[140px]" />
            <span aria-hidden className="pointer-events-none absolute -right-40 -bottom-56 -z-10 h-[30rem] w-[30rem] rounded-full bg-violet-600/15 blur-[140px]" />
            {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}
            {showContact && <SupportDialog onClose={() => setShowContact(false)} page="login" tone="dark" />}
            {demoSession && <DemoDashboardChooser token={demoSession.demoSwitch} session={demoSession} name={demoSession.name} onClose={() => setDemoSession(null)} />}
            {deviceConflict && (
                <DeviceLimitDialog conflict={deviceConflict} onClose={() => setDeviceConflict(null)}
                    onReplace={(removeId) => replaceDevice(deviceConflict.ticket, removeId, next)} />
            )}
            {showHow && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={() => setShowHow(false)}>
                    <div role="dialog" aria-modal="true" aria-labelledby="how-title" onClick={(e) => e.stopPropagation()} className="lg-rise w-full max-w-md overflow-hidden rounded-3xl bg-[#2a2f45] shadow-2xl ring-1 ring-white/10">
                        <div className="flex items-center justify-between border-b border-white/5 bg-white/[0.04] px-5 py-4">
                            <h3 id="how-title" className="flex items-center gap-2 font-bold text-slate-100"><QrCode size={17} className="text-indigo-300" /> Signing in with your card</h3>
                            <button type="button" onClick={() => setShowHow(false)} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><X size={16} /></button>
                        </div>
                        <ol className="space-y-4 p-5">
                            {[
                                ['Tap the scan area', 'Your browser will ask to use the camera. Allow it.'],
                                ['Hold up your card', 'Point the QR code on the card at the camera. It reads in a second.'],
                                ['Enter your password', 'The card number fills itself in, so the password is all you type.']
                            ].map(([t, d], i) => (
                                <li key={t} className="flex gap-3">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-black text-white">{i + 1}</span>
                                    <div><p className="font-bold text-slate-100">{t}</p><p className="text-sm text-slate-400">{d}</p></div>
                                </li>
                            ))}
                        </ol>
                        <div className="border-t border-white/5 px-5 py-4 text-right">
                            <button type="button" onClick={() => setShowHow(false)} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">Got it</button>
                        </div>
                    </div>
                </div>
            )}

            <div className={`${swapped ? 'auth-swap-in auth-swap-login' : 'lg-rise'} grid w-full max-w-[28rem] overflow-hidden rounded-[28px] bg-[#232740] shadow-[0_40px_90px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.08] lg:max-w-[60rem] lg:grid-cols-[1.05fr_1fr]`}>

                {/* ── Left: brand panel (desktop) ─────────────────────── */}
                <AuthBrandPanel cards={['x3']} eyebrow="Student & teacher portal" title="Your card is the key to every lesson."
                    text="Scan the QR on your card or type its number, and pick up exactly where you left off."
                    points={[[ScanLine, 'Sign in with a quick card scan'], [ShieldCheck, 'Protected on up to two devices'], [RefreshCw, 'Progress kept in sync everywhere']]} />

                {/* ── Right: the sign-in form ─────────────────────────── */}
                <section className="relative px-6 py-9 sm:px-10 sm:py-11 lg:px-12 lg:py-12">
                    <div className="mx-auto flex h-full max-w-sm flex-col justify-center">
                        <div className="lg-rise" style={{ animationDelay: '0.1s' }}>
                            <img src="/assets/YATICORP.png" alt="YATICORPX3" className="mb-8 h-7 w-auto object-contain lg:hidden" />
                            <h2 className="text-[26px] font-semibold tracking-tight text-white">Welcome back</h2>
                            <p className="mt-1.5 text-sm text-slate-400">Sign in with your card number, mobile number or influencer email.</p>
                        </div>

                        <form className="lg-rise mt-6 space-y-5" onSubmit={handleLogin} style={{ animationDelay: '0.2s' }}>
                            {sessionEnded && !error && (
                                <p role="status" className="flex items-start gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 p-3 text-sm font-medium text-indigo-200">
                                    <Info size={16} className="mt-0.5 shrink-0" /> {sessionEnded === 'device' ? 'This device was removed from your account (you can use only 2 devices). Sign in to choose your devices.' : sessionEnded === 'replaced' ? 'Your account was signed in on another device, so you were signed out here. Only one sign-in at a time is allowed.' : 'Your session has ended — please sign in again.'}
                                </p>
                            )}
                            {error && (
                                <div ref={errorRef} role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm font-medium text-red-300">
                                    {error}
                                </div>
                            )}

                            {/* One standard form: the card number, with the scanner inside the field
                                (asked 2026-10-29) — no separate Scan / Type step. A teacher without a card
                                types their mobile number in the same box. */}
                                <div>
                                    <label htmlFor="login-card-number" className="mb-2 block text-sm font-semibold text-slate-200">Card, mobile number or email</label>
                                    <div className="relative">
                                        <CreditCard size={17} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-500" />
                                        <input id="login-card-number" type="text" maxLength="80" inputMode={cardNumber.includes('@') || /[A-Za-z]/.test(cardNumber) ? 'email' : 'tel'} autoComplete="username" value={cardNumber}
                                            onChange={e => { setCardNumber(e.target.value.replace(/[^0-9A-Za-z+()\s@._-]/g, '')); setScannedCard(false); setScannedName(''); setCardCheck(''); setCardCheckError(''); checkedNumberRef.current = ''; }}
                                            onBlur={checkTypedCard} aria-invalid={cardCheck === 'error'} aria-describedby={cardCheck === 'error' ? 'login-card-check' : undefined}
                                            className={`block w-full appearance-none rounded-xl border bg-[#1a1d30] py-3.5 pr-14 pl-11 font-mono tracking-[0.12em] text-slate-100 shadow-sm placeholder:font-sans placeholder:tracking-normal placeholder-slate-500 transition duration-200 focus:border-indigo-400/60 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 ${scannedCard ? 'border-emerald-400/40' : cardCheck === 'error' ? 'border-red-400/50' : 'border-white/10'}`}
                                            placeholder="Card number, mobile or email" />
                                        {/* Scan, inside the field: the camera opens below and fills the number in. */}
                                        <button ref={scanButtonRef} type="button" disabled={loading}
                                            onClick={() => { setScanError(''); setError(''); setScanning((on) => !on); }}
                                            aria-label={scanning ? 'Stop scanning' : 'Scan your card'} aria-pressed={scanning} title={scanning ? 'Stop scanning' : 'Scan your card'}
                                            className={`absolute top-1/2 right-1.5 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-60 ${scanning ? 'bg-indigo-500 text-white' : 'bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-400/30 hover:bg-indigo-500/25'}`}>
                                            {loading && !cardNumber ? <Loader2 size={18} className="animate-spin" /> : scanning ? <X size={18} /> : <ScanLine size={19} />}
                                        </button>
                                    </div>
                                    {scannedCard && <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><CheckCircle2 size={13} className="shrink-0" /> {scannedName ? <span className="truncate">Card of <span className="text-emerald-200">{scannedName}</span></span> : 'Card found'}</p>}
                                    {!scannedCard && cardCheck === 'checking' && <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-400"><Loader2 size={13} className="shrink-0 animate-spin" /> Checking card…</p>}
                                    {!scannedCard && cardCheck === 'error' && <p id="login-card-check" role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-red-300"><Info size={13} className="shrink-0" /> {cardCheckError}</p>}
                                    {/* html5-qrcode needs this element present before it starts. */}
                                    <div className={scanning ? 'mt-3' : 'hidden'}>
                                        <div id={SCANNER_ID} className="overflow-hidden rounded-xl bg-black ring-1 ring-white/10" />
                                        <div className="mt-2 flex items-center justify-between gap-3 text-xs">
                                            <span className="text-slate-400">Hold the QR code on your card up to the camera.</span>
                                            <button type="button" onClick={() => setShowHow(true)} className="inline-flex shrink-0 items-center gap-1 font-semibold text-indigo-300 hover:text-indigo-100"><PlayCircle size={13} /> How it works</button>
                                        </div>
                                    </div>
                                </div>

                            {scanError && (
                                <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200">
                                    <CameraOff size={14} className="mt-0.5 shrink-0" />
                                    <span>{scanError}</span>
                                </p>
                            )}

                            <div>
                                <div className="flex items-center justify-between">
                                    <label htmlFor="login-password" className="text-sm font-semibold text-slate-200">Password</label>
                                    <button type="button" onClick={() => setShowForgot(true)} className="text-xs font-semibold text-indigo-300 transition-colors hover:text-indigo-100 hover:underline">
                                        Forgot password?
                                    </button>
                                </div>
                                <div className="relative mt-2">
                                    <Lock size={17} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-500" />
                                    <input
                                        ref={passwordRef}
                                        id="login-password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        autoComplete="current-password"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        className="block w-full appearance-none rounded-xl border border-white/10 bg-[#1a1d30] py-3.5 pr-12 pl-11 text-slate-100 shadow-sm placeholder-slate-500 transition duration-200 focus:border-indigo-400/60 focus:outline-none focus:ring-4 focus:ring-indigo-500/20"
                                        placeholder="Enter your password"
                                    />
                                    <button type="button" onClick={() => setShowPassword(v => !v)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button type="submit" disabled={loading}
                                className="group relative flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(99,102,241,0.8),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 hover:bg-indigo-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:opacity-60">
                                {loading && <Loader2 size={16} className="animate-spin" />}
                                {loading ? 'Authenticating…' : 'Access Platform'}
                                {!loading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                            </button>
                        </form>

                        {/* Influencers (2026-11-24): Google sign-in. */}
                        <div className="lg-rise mt-6" style={{ animationDelay: '0.25s' }}>
                            <div className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                <span className="h-px flex-1 bg-white/[0.08]" /> Influencer <span className="h-px flex-1 bg-white/[0.08]" />
                            </div>
                            <GoogleButton onResult={onGoogle} onError={(m) => m && setError(m)} />
                            <p className="mt-2 text-center text-xs text-slate-500">Forgot your password? Continue with Google — no password needed.</p>
                        </div>

                        <p className="lg-rise mt-6 text-center text-sm text-slate-400" style={{ animationDelay: '0.3s' }}>
                            Don&apos;t have an account? <Link to={next === '/' ? '/signup' : `/signup?next=${encodeURIComponent(next)}`} state={{ authSwapFrom: 'login' }} className="font-semibold text-indigo-300 hover:text-indigo-200 hover:underline">Sign up here</Link>
                        </p>

                        <div className="lg-rise mt-8 flex items-center gap-3 border-t border-white/[0.07] pt-5" style={{ animationDelay: '0.35s' }}>
                            <button type="button" onClick={() => setShowContact(true)}
                                className="group flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm text-slate-400 transition-colors hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-indigo-300 ring-1 ring-white/10"><MessageCircleQuestion size={15} /></span>
                                <span className="flex-1">Having trouble? <span className="font-semibold text-slate-200 group-hover:text-white">Contact Admin</span></span>
                                <ChevronRight size={15} className="text-slate-500 transition-transform group-hover:translate-x-0.5" />
                            </button>
                        </div>
                        <p className="mt-4 text-center text-[11px] text-slate-500">
                            <Link to="/terms" className="hover:text-indigo-200 hover:underline">Terms and Conditions</Link> · <Link to="/privacy" className="hover:text-indigo-200 hover:underline">Privacy Policy</Link>
                        </p>
                        {/* Inside the app the admin console travels in the same bundle, under
                            /admin/. On the website it is its own site, so no link here. */}
                        {isNative() && (
                            <p className="mt-3 text-center text-xs text-slate-400">
                                Staff? <a href="/admin/index.html" className="font-bold text-indigo-300 hover:underline">Admin sign in</a>
                            </p>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Login;
