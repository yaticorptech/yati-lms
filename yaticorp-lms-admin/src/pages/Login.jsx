/**
 * @description Admin login page — email + password, with optional 2FA
 */
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Navigate, Link } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import PasswordStrengthChecker from '../components/PasswordStrengthChecker';
import { isNative } from '../native/platform';
import api from '../utils/api';
import { studentAppUrl } from '../utils/studentUrl';
import { COMBINED_SITE } from '../utils/site';

// The Terms and Privacy Policy pages are the student site's (/terms, /privacy).
const STUDENT_URL = studentAppUrl('http://localhost:5174');
const Login = () => {
    const { admin, login, verify2FA } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [pwFocused, setPwFocused] = useState(false);

    const [needs2FA, setNeeds2FA] = useState(false);
    const [adminId, setAdminId] = useState(null);
    const [token, setToken] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // "Forgot password?" — organization accounts get a reset link by email.
    const [forgotOpen, setForgotOpen] = useState(false);
    const [forgotSent, setForgotSent] = useState('');

    if (admin) return <Navigate to="/" replace />;

    // Arrived from the Approve / Decline button in a parent's email: the answer
    // is already recorded. Say so, for a parent who lands here, and tell staff
    // that signing in opens the application for the final decision.
    let fromParent = false;
    try { fromParent = /[?&]application=/.test(sessionStorage.getItem('afterLogin') || ''); } catch { /* storage unavailable */ }

    // Login with credentials
    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        const res = await login(email, password);
        if (res.requires2FA) {
            setNeeds2FA(true);
            setAdminId(res.adminId);
        } else if (!res.success) {
            setError(res.error);
        }
        setLoading(false);
    };

    // The answer is the same whether or not the address has an account, so
    // the form cannot be used to find out who is registered.
    const handleForgot = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await api.post('/auth/admin/forgot-password', { email });
            setForgotSent(res.data.message);
        } catch (err) {
            setError(err.response?.data?.message || 'Could not send the reset link. Please try again.');
        }
        setLoading(false);
    };

    const toggleForgot = (open) => {
        setForgotOpen(open);
        setForgotSent('');
        setError('');
    };

    // 2FA verification
    const handle2FA = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        const res = await verify2FA(adminId, token);
        if (!res.success) setError(res.error);
        setLoading(false);
    };

    // px-4 on a phone keeps the card off the screen edge: a card, not a full-bleed panel.
    return (
        <div className={`min-h-screen bg-slate-900 flex flex-col justify-center py-10 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden ${COMBINED_SITE ? 'pt-16 sm:pt-20' : ''}`}>
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-indigo-600/20 blur-[100px]"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/20 blur-[100px]"></div>
            </div>

            {/* On the combined website this page is reached from the students' sign-in ("Staff? Admin sign in"),
                so there is a way back to it. A real link: /login is the student app, outside this one. */}
            {COMBINED_SITE && (
                <a href="/login"
                    className="group absolute left-4 top-4 z-20 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:left-6 sm:top-6">
                    <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-0.5" />
                    Back to login
                </a>
            )}

            <div className="mx-auto w-full max-w-md z-10 text-center">
                <img src="/assets/yaticorp-x3-light.svg" alt="Yaticorp X3" className="mx-auto h-8 sm:h-10 w-auto mt-2 sm:mt-6" />
                <h2 className="mt-5 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    <span className="text-indigo-400">ADMIN</span>
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                    {needs2FA ? 'Enter your two-factor code' : forgotOpen ? 'Reset your organization password' : 'Sign in to continue'}
                </p>
            </div>

            {fromParent && (
                <div data-parent-answer className="mx-auto mt-6 w-full max-w-md z-10 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-5 py-4 text-sm leading-relaxed text-emerald-100">
                    <p className="font-bold text-emerald-50">Thank you — the parent&apos;s answer has been recorded.</p>
                    <p className="mt-1">School staff: sign in to see the application and give the final approval.</p>
                </div>
            )}

            <div className="mt-6 sm:mt-8 mx-auto w-full max-w-md z-10">
                <div className="bg-slate-800/80 backdrop-blur-xl py-7 sm:py-8 px-5 shadow-2xl rounded-2xl sm:px-10 border border-slate-700">

                    {/* Forgotten password: organization accounts get an emailed link. */}
                    {!needs2FA && forgotOpen && (
                        <form className="space-y-6" onSubmit={handleForgot}>
                            {error && <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg text-sm text-center">{error}</div>}
                            {forgotSent ? (
                                <div className="bg-emerald-500/10 border border-emerald-400/40 text-emerald-200 p-3 rounded-lg text-sm text-center">{forgotSent}</div>
                            ) : (
                                <>
                                    <p className="text-sm text-slate-400">
                                        Enter the email your organization signs in with and we will send a link to choose a new password. Platform staff: ask a superadmin to reset yours.
                                    </p>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Email address</label>
                                        <input type="email" required value={email} onChange={e => setEmail(e.target.value)}
                                            className="appearance-none block w-full px-4 py-3 border border-slate-600 rounded-xl bg-slate-900/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                                            placeholder="admin@company.com" />
                                    </div>
                                    <button type="submit" disabled={loading}
                                        className="w-full py-3 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-all">
                                        {loading ? 'Sending...' : 'Send reset link'}
                                    </button>
                                </>
                            )}
                            <div className="text-center">
                                <button type="button" onClick={() => toggleForgot(false)}
                                    className="text-sm font-bold text-indigo-400 transition-colors hover:text-indigo-300">
                                    Back to sign in
                                </button>
                            </div>
                        </form>
                    )}

                    {/* Credentials */}
                    {!needs2FA && !forgotOpen && (
                        <form className="space-y-6" onSubmit={handleLogin}>
                            {error && <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg text-sm text-center">{error}</div>}
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Email address</label>
                                <input type="email" required value={email} onChange={e => setEmail(e.target.value)}
                                    className="appearance-none block w-full px-4 py-3 border border-slate-600 rounded-xl bg-slate-900/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                                    placeholder="admin@company.com" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Password</label>
                                <div className="relative">
                                    <input
                                        type={showPassword ? 'text' : 'password'} required value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        onFocus={() => setPwFocused(true)}
                                        onBlur={() => setPwFocused(false)}
                                        className="appearance-none block w-full px-4 py-3 pr-12 border border-slate-600 rounded-xl bg-slate-900/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                                        placeholder="••••••••" />
                                    <button type="button" onClick={() => setShowPassword(v => !v)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1" tabIndex={-1}>
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                                <PasswordStrengthChecker password={password} focused={pwFocused} />
                                <div className="mt-2 text-right">
                                    <button type="button" onClick={() => toggleForgot(true)}
                                        className="text-sm font-medium text-indigo-400 transition-colors hover:text-indigo-300">
                                        Forgot password?
                                    </button>
                                </div>
                            </div>
                            <button type="submit" disabled={loading}
                                className="w-full py-3 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-all">
                                {loading ? 'Signing in...' : 'Sign In'}
                            </button>

                            {/* An institution signing in for the first time has
                                nothing to sign in with yet, so the way in has to
                                be here rather than somewhere they never reach. */}
                            <div className="pt-2 text-center">
                                <p className="text-sm text-slate-400">
                                    Are you a school, college or company?
                                </p>
                                <Link to="/register-organization"
                                    className="mt-1 inline-block text-sm font-bold text-indigo-400 transition-colors hover:text-indigo-300">
                                    Register Your Organization
                                </Link>
                            </div>
                            <p className="text-center text-[11px] text-slate-500">
                                <a href={`${STUDENT_URL}/terms`} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-300 hover:underline">Terms and Conditions</a> · <a href={`${STUDENT_URL}/privacy`} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-300 hover:underline">Privacy Policy</a>
                            </p>
                        </form>
                    )}

                    {/* 2FA */}
                    {needs2FA && (
                        <form className="space-y-6" onSubmit={handle2FA}>
                            <div className="text-center mb-2">
                                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-indigo-900/50 mb-4">
                                    <svg className="h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                </div>
                                <h3 className="text-lg font-medium text-white">Two-Factor Authentication</h3>
                                <p className="text-sm text-slate-400 mt-1">Enter the 6-digit code from your authenticator app.</p>
                            </div>
                            {error && <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg text-sm text-center">{error}</div>}
                            <input type="text" required maxLength="6" value={token} onChange={e => setToken(e.target.value)}
                                className="appearance-none block w-full px-4 py-4 text-center tracking-[0.35em] sm:tracking-[0.5em] text-2xl font-mono border border-slate-600 rounded-xl bg-slate-900/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                                placeholder="000000" />
                            <button type="submit" disabled={loading}
                                className="w-full flex justify-center py-3 px-4 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-all">
                                {loading ? 'Verifying...' : 'Verify Code'}
                            </button>
                        </form>
                    )}
                    {/* Inside the app the student side is the same bundle's root. */}
                    {isNative() && (
                        <p className="mt-4 text-center text-xs text-slate-500">
                            Not staff? <a href="/index.html" className="font-bold text-indigo-600 hover:underline">Back to the student app</a>
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Login;
