/**
 * IELTS mock-test reporting for the super admin (2026-12-22, "after Multilingo add an IELTS section"): how many
 * students sit the mock tests, the bands they reach overall and per section, each test, the best students and the
 * latest attempts. Read-only; data from GET /linguistic/admin/ielts.
 */
import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { GraduationCap, Users, ClipboardList, CheckCircle2, Trophy, BarChart3, Headphones, BookOpen, PenLine, Mic, RefreshCw, Clock } from 'lucide-react';

const num = (n) => Number(n || 0).toLocaleString('en-IN');
const band = (b) => (typeof b === 'number' ? b.toFixed(1) : '—');
const when = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

const SECTION = {
    listening: { label: 'Listening', icon: Headphones },
    reading: { label: 'Reading', icon: BookOpen },
    writing: { label: 'Writing', icon: PenLine },
    speaking: { label: 'Speaking', icon: Mic }
};

const Stat = ({ icon: Icon, label, value, sub, percent, tone = 'indigo' }) => {
    const tones = {
        indigo: { chip: 'bg-indigo-50 text-indigo-600', bar: 'bg-indigo-500' },
        emerald: { chip: 'bg-emerald-50 text-emerald-600', bar: 'bg-emerald-500' },
        amber: { chip: 'bg-amber-50 text-amber-600', bar: 'bg-amber-500' }
    };
    const t = tones[tone] || tones.indigo;
    return (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-2 sm:items-center sm:gap-3">
                <p className="text-xs font-semibold leading-snug text-slate-500 sm:text-sm">{label}</p>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8 ${t.chip}`}><Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" /></span>
            </div>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">{value}</p>
            {percent !== undefined && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 sm:mt-3">
                    <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
                </div>
            )}
            {sub && <p className="mt-1.5 text-[11px] leading-snug text-slate-500 sm:mt-2 sm:text-xs">{sub}</p>}
        </div>
    );
};

const Card = ({ icon: Icon, title, subtitle, children, className = '' }) => (
    <div className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 ${className}`}>
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">{Icon && <Icon size={16} className="text-slate-400" />}{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        {children}
    </div>
);

const Ielts = () => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = React.useCallback(() => {
        api.get('/linguistic/admin/ielts')
            .then((r) => { setData(r.data); setError(null); })
            .catch((err) => setError(err.response?.data?.message || 'Could not load IELTS reporting.'))
            .finally(() => setLoading(false));
    }, []);
    useEffect(() => { load(); }, [load]);

    if (loading) return <div className="flex items-center justify-center py-24 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" /> Loading IELTS…</div>;
    if (error || !data) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-800">{error || 'Nothing to show.'}</p>
                <button type="button" onClick={() => { setLoading(true); load(); }} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Try again</button>
            </div>
        );
    }

    const { totals, sections, spread, tests, top, recent } = data;
    const finishRate = totals.attempts ? Math.round((totals.finished / totals.attempts) * 100) : 0;
    const spreadMax = Math.max(1, ...spread.map((s) => s.count));
    const testMax = Math.max(1, ...tests.map((t) => t.attempts));

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-900">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"><GraduationCap size={20} /></span>
                        IELTS
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-500">Who sits the IELTS mock tests, the bands they reach, and how each test is going.</p>
                </div>
                <button type="button" onClick={load} className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"><RefreshCw size={15} /> Refresh</button>
            </div>

            {/* ── Headline numbers ─────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <Stat icon={ClipboardList} label="Mock tests started" value={num(totals.attempts)} sub={`${num(totals.month)} in the last 30 days`} />
                <Stat icon={CheckCircle2} label="Mock tests finished" value={num(totals.finished)} percent={finishRate} sub={`${finishRate}% of attempts · ${num(totals.finishedMonth)} in 30 days`} tone="emerald" />
                <Stat icon={Users} label="Students taking IELTS" value={num(totals.students)} sub={`${num(totals.finishers)} finished at least one test`} />
                <Stat icon={Trophy} label="Average overall band" value={band(totals.average)} sub={totals.best !== null ? `Best band so far: ${band(totals.best)}` : 'No finished test yet'} tone="amber" />
            </div>

            {/* ── Sections and band spread ─────────────────────────────── */}
            <div className="grid gap-4 lg:grid-cols-2">
                <Card icon={BarChart3} title="Average band by section" subtitle="Across every section a student has submitted, out of 9.">
                    <ul className="mt-4 space-y-3">
                        {sections.map((s) => {
                            const { label, icon: Icon } = SECTION[s.key] || { label: s.key, icon: BarChart3 };
                            return (
                                <li key={s.key}>
                                    <div className="mb-1 flex items-baseline justify-between gap-3">
                                        <span className="flex items-center gap-2 text-sm font-medium text-slate-700"><Icon size={14} className="text-slate-400" />{label}</span>
                                        <span className="text-sm font-bold tabular-nums text-slate-800">{band(s.average)}<span className="ml-1.5 text-xs font-medium text-slate-400">{num(s.submitted)} submitted</span></span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${((s.average || 0) / 9) * 100}%` }} /></div>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
                <Card icon={Trophy} title="Overall bands reached" subtitle="Finished mock tests, grouped by overall band.">
                    {totals.finished === 0 ? <p className="py-6 text-center text-sm text-slate-400">No student has finished a mock test yet.</p> : (
                        <ul className="mt-4 space-y-3">
                            {spread.map((s) => (
                                <li key={s.key}>
                                    <div className="mb-1 flex items-baseline justify-between gap-3"><span className="text-sm font-medium text-slate-700">Band {s.label}</span><span className="text-sm font-bold tabular-nums text-slate-800">{num(s.count)}</span></div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(s.count / spreadMax) * 100}%` }} /></div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>

            {/* ── Each mock test ───────────────────────────────────────── */}
            <Card icon={ClipboardList} title="Mock tests" subtitle="Attempts on each test, how many were finished, and their average overall band.">
                <ul className="mt-4 space-y-3">
                    {tests.map((t) => (
                        <li key={t.id}>
                            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
                                <span className="min-w-0 truncate text-sm font-medium text-slate-700">{t.title}</span>
                                <span className="text-xs text-slate-500"><b className="text-sm tabular-nums text-slate-800">{num(t.attempts)}</b> started · {num(t.finished)} finished · avg band <b className="tabular-nums text-slate-800">{band(t.average)}</b></span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(t.attempts / testMax) * 100}%` }} /></div>
                        </li>
                    ))}
                </ul>
            </Card>

            {/* ── Best students ────────────────────────────────────────── */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-4 sm:p-6 sm:pb-4">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Trophy size={16} className="text-slate-400" /> Top students</h2>
                    <p className="mt-0.5 text-xs text-slate-500">By their best overall band on a finished mock test.</p>
                </div>
                {top.length === 0 ? <p className="px-6 pb-8 text-center text-sm text-slate-400">No student has finished a mock test yet.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                                <tr><th className="px-4 py-2.5 sm:px-6">#</th><th className="px-4 py-2.5">Student</th><th className="px-4 py-2.5">Best on</th><th className="px-4 py-2.5 text-right">Attempts</th><th className="px-4 py-2.5 text-right">Best band</th><th className="px-4 py-2.5 text-right sm:px-6">Finished</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {top.map((s, i) => (
                                    <tr key={s.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 font-semibold tabular-nums text-slate-400 sm:px-6">{i + 1}</td>
                                        <td className="px-4 py-2.5"><p className="font-semibold text-slate-800">{s.name}</p>{s.card && <p className="text-xs text-slate-400">{s.card}</p>}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{s.test}</td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{num(s.attempts)}</td>
                                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-800">{band(s.overall)}</td>
                                        <td className="px-4 py-2.5 text-right text-slate-500 sm:px-6">{when(s.at)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ── Latest attempts ──────────────────────────────────────── */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-4 sm:p-6 sm:pb-4">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Clock size={16} className="text-slate-400" /> Latest attempts</h2>
                    <p className="mt-0.5 text-xs text-slate-500">The newest mock tests started, with the band for each section submitted so far.</p>
                </div>
                {recent.length === 0 ? <p className="px-6 pb-8 text-center text-sm text-slate-400">No student has started a mock test yet.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="px-4 py-2.5 sm:px-6">Student</th><th className="px-4 py-2.5">Test</th>
                                    {Object.values(SECTION).map((s) => <th key={s.label} className="px-3 py-2.5 text-center">{s.label.slice(0, 1)}<span className="hidden xl:inline">{s.label.slice(1)}</span></th>)}
                                    <th className="px-4 py-2.5 text-right">Overall</th><th className="px-4 py-2.5 text-right sm:px-6">Started</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {recent.map((a) => (
                                    <tr key={a.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 sm:px-6"><p className="font-semibold text-slate-800">{a.name}</p>{a.card && <p className="text-xs text-slate-400">{a.card}</p>}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{a.test}</td>
                                        {Object.keys(SECTION).map((k) => <td key={k} className="px-3 py-2.5 text-center tabular-nums text-slate-600">{band(a.bands[k])}</td>)}
                                        <td className="px-4 py-2.5 text-right">
                                            {a.overall !== null
                                                ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold tabular-nums text-emerald-700">{band(a.overall)}</span>
                                                : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">In progress</span>}
                                        </td>
                                        <td className="px-4 py-2.5 text-right text-slate-500 sm:px-6">{when(a.startedAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Ielts;
