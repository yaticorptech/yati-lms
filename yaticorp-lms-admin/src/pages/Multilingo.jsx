/**
 * Multilingo reporting for the super admin (asked 2026-11-28, "which language students are learning most …
 * information of multilingo"): which languages students learn and speak, how active they are, what they
 * have finished, and who is most active. Read-only; the section's lock lives in Platform Settings.
 */
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import PronunciationPanel from './linguistic/PronunciationPanel';
import { Languages, Users, TrendingUp, BookOpenCheck, Award, CalendarCheck, FileCheck2, ClipboardList, RefreshCw, Lock, Globe, MessageSquareText } from 'lucide-react';

const num = (n) => Number(n || 0).toLocaleString('en-IN');
const when = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—');

/** One headline number: what it is, the figure, one line of context, and an optional bar (as Career Path). */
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

/** A ranked list as proportional bars: which is biggest, and by how much, without a legend. */
const RankedBars = ({ icon: Icon, title, subtitle, rows, empty, tone = 'indigo', limit = 10 }) => {
    const max = Math.max(1, ...rows.map((r) => r.count));
    const bar = tone === 'emerald' ? 'bg-emerald-500' : 'bg-indigo-500';
    return (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">{Icon && <Icon size={16} className="text-slate-400" />}{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
            {rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{empty}</p> : (
                <ul className="mt-4 space-y-2.5">
                    {rows.slice(0, limit).map((r) => (
                        <li key={r.key}>
                            <div className="mb-1 flex items-baseline justify-between gap-3">
                                <span className="min-w-0 truncate text-sm font-medium text-slate-700" title={r.name}>
                                    {r.name}{r.native && r.native !== r.name && <span className="ml-1.5 text-xs text-slate-400">{r.native}</span>}
                                </span>
                                <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800">
                                    {num(r.count)}{r.note && <span className="ml-1.5 text-xs font-medium text-slate-400">{r.note}</span>}
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${bar}`} style={{ width: `${(r.count / max) * 100}%` }} /></div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

const Multilingo = () => {
    const [data, setData] = useState(null);
    const [locked, setLocked] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = React.useCallback(() => {
        Promise.all([api.get('/linguistic/admin/insights'), api.get('/admin/settings')])
            .then(([i, s]) => { setData(i.data); setLocked(s.data?.isLinguisticEnabled === false); setError(null); })
            .catch((err) => setError(err.response?.data?.message || 'Could not load Multilingo reporting.'))
            .finally(() => setLoading(false));
    }, []);
    useEffect(() => { load(); }, [load]);

    if (loading) return <div className="flex items-center justify-center py-24 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" /> Loading Multilingo…</div>;
    if (error || !data) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-800">{error || 'Nothing to show.'}</p>
                <button type="button" onClick={() => { setLoading(true); load(); }} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Try again</button>
            </div>
        );
    }

    const { students, certificates, ielts, levels, byDay } = data;
    const activeRate = students.total ? Math.round((students.active7 / students.total) * 100) : 0;
    const dayMax = Math.max(1, ...byDay.map((d) => d.count));
    const fortnight = byDay.reduce((n, d) => n + d.count, 0);
    const placed = levels.beginner + levels.intermediate + levels.advanced;
    const courseRows = data.courses.map((c) => ({ key: c.code, name: c.name, native: c.native, count: c.students, note: c.active7 ? `${num(c.active7)} this week` : '' }));
    const languageRows = data.languages.map((l) => ({ key: l.code, name: l.name, native: l.native, count: l.students }));

    return (
        <div className="space-y-6">
            {locked && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <Lock size={18} className="mt-0.5 shrink-0 text-amber-600" />
                    <div className="text-sm">
                        <p className="font-bold text-amber-800">Multilingo is locked</p>
                        <p className="mt-0.5 text-amber-700">Students cannot open the section, so the figures below will not move. Unlock it in <Link to="/settings" className="font-semibold underline hover:text-amber-900">Platform Settings</Link>.</p>
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-900">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"><Languages size={20} /></span>
                        Multilingo
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-500">Which languages students learn and speak, how active they are, and what they have earned.</p>
                </div>
                <button type="button" onClick={load} className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"><RefreshCw size={15} /> Refresh</button>
            </div>

            {/* ── Headline numbers ─────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <Stat icon={Users} label="Students in Multilingo" value={num(students.total)} sub={`${num(students.newThisMonth)} joined in the last 30 days`} />
                <Stat icon={TrendingUp} label="Active this week" value={num(students.active7)} percent={activeRate} sub={`${activeRate}% of students · ${num(students.active30)} in 30 days`} tone="emerald" />
                <Stat icon={BookOpenCheck} label="Lessons completed" value={num(data.lessonsCompleted)} sub="Across every language and level" />
                <Stat icon={Award} label="Certificates earned" value={num(certificates.total)} sub={`${num(certificates.beginner)} Beginner · ${num(certificates.advanced)} Advanced`} />
                <Stat icon={CalendarCheck} label="Daily challenges" value={num(data.dailyChallenges30)} sub="Finished in the last 30 days" />
                <Stat icon={ClipboardList} label="IELTS mock attempts" value={num(ielts.total)} sub={`${num(ielts.month)} started in the last 30 days`} />
                <Stat icon={FileCheck2} label="Writing awaiting review" value={num(data.pendingReviews)} sub={data.pendingReviews ? 'Students are waiting for feedback' : 'Nothing waiting'} tone={data.pendingReviews ? 'amber' : 'indigo'} />
                <Stat icon={Globe} label="Languages being learnt" value={num(data.courses.length)} sub={data.courses[0] ? `${data.courses[0].name} is the most learnt` : 'No student has started yet'} />
            </div>

            {/* ── Languages ───────────────────────────────────────────── */}
            <div className="grid gap-4 lg:grid-cols-2">
                <RankedBars icon={Languages} title="Languages students learn most" subtitle="Students on each language course, with how many of them were active this week." rows={courseRows} empty="No student has started a language yet." />
                <RankedBars icon={MessageSquareText} title="Languages students speak" subtitle="The language each student chose for meanings and translation." rows={languageRows} empty="No student has chosen a language yet." tone="emerald" />
            </div>

            {/* ── Activity and levels ─────────────────────────────────── */}
            <div className="grid gap-4 lg:grid-cols-3">
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><TrendingUp size={16} className="text-slate-400" /> Activity, last 14 days</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{num(fortnight)} answers, quizzes, checks and challenges in a fortnight.</p>
                    <div className="mt-5 flex h-28 items-end gap-1.5">
                        {byDay.map((d) => (
                            <div key={d.day} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end" title={`${d.day}: ${num(d.count)}`}>
                                <div className="w-full rounded-t bg-indigo-500/80 transition-colors group-hover:bg-indigo-600" style={{ height: `${Math.max(d.count ? 6 : 2, (d.count / dayMax) * 100)}%` }} />
                                <span className="mt-1 text-[9px] tabular-nums text-slate-400">{d.day.slice(8)}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Award size={16} className="text-slate-400" /> Where students are</h2>
                    <p className="mt-0.5 text-xs text-slate-500">By the level they are placed at.</p>
                    <ul className="mt-4 space-y-2.5">
                        {[['Beginner', levels.beginner, 'bg-emerald-500'], ['Intermediate', levels.intermediate, 'bg-indigo-500'], ['Advanced', levels.advanced, 'bg-violet-500'], ['Not placed yet', levels.none, 'bg-slate-300']].map(([label, n, bar]) => (
                            <li key={label}>
                                <div className="mb-1 flex items-baseline justify-between gap-3"><span className="text-sm font-medium text-slate-700">{label}</span><span className="text-sm font-bold tabular-nums text-slate-800">{num(n)}</span></div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${bar}`} style={{ width: `${students.total ? (n / students.total) * 100 : 0}%` }} /></div>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-[11px] text-slate-400">{num(placed)} of {num(students.total)} have a level.</p>
                </div>
            </div>

            {/* ── Most active students ────────────────────────────────── */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-4 sm:p-6 sm:pb-4">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Users size={16} className="text-slate-400" /> Most active students, last 30 days</h2>
                    <p className="mt-0.5 text-xs text-slate-500">By answers, quizzes, checks and challenges done.</p>
                </div>
                {data.topStudents.length === 0 ? <p className="px-6 pb-8 text-center text-sm text-slate-400">No activity in the last 30 days.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                                <tr><th className="px-4 py-2.5 sm:px-6">Student</th><th className="px-4 py-2.5">Institution</th><th className="px-4 py-2.5">Learning</th><th className="px-4 py-2.5 text-right">Activity</th><th className="px-4 py-2.5 text-right sm:px-6">Last active</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.topStudents.map((s) => (
                                    <tr key={s.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 sm:px-6"><p className="font-semibold text-slate-800">{s.name}</p>{s.card && <p className="text-xs text-slate-400">{s.card}</p>}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{s.institution || '—'}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{s.course}</td>
                                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-800">{num(s.attempts)}</td>
                                        <td className="px-4 py-2.5 text-right text-slate-500 sm:px-6">{when(s.lastAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* The voices and the pronunciation dictionary (2026-12-23). */}
            <PronunciationPanel />
        </div>
    );
};

export default Multilingo;
