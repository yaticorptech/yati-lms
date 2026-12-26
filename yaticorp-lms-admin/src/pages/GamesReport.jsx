/**
 * Brain-games reporting for the super admin (2026-12-22, "add a Games section in the sidebar after Jobs"): how many
 * students play, how long, the stars they earn, which games are played most and the top players. Read-only; data from
 * GET /career/admin/games-insights. Competitions keep their own page under Competition.
 * Game rules (2026-12-22, moved here from Rewards → Reward rules): individual games' XP per star and time a day, and
 * group games' XP by place and time a day. Only here now.
 */
import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { Gamepad2, Users, TrendingUp, Star, CheckCircle2, Clock, Trophy, RefreshCw, School, GraduationCap, BarChart3, Settings2, Save, Loader2, XCircle, X } from 'lucide-react';

const num = (n) => Number(n || 0).toLocaleString('en-IN');
const when = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—');
const hours = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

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

const Overview = () => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showAll, setShowAll] = useState(false);

    const load = React.useCallback(() => {
        api.get('/career/admin/games-insights')
            .then((r) => { setData(r.data); setError(null); })
            .catch((err) => setError(err.response?.data?.message || 'Could not load games reporting.'))
            .finally(() => setLoading(false));
    }, []);
    useEffect(() => { load(); }, [load]);

    if (loading) return <div className="flex items-center justify-center py-24 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" /> Loading Games…</div>;
    if (error || !data) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-800">{error || 'Nothing to show.'}</p>
                <button type="button" onClick={() => { setLoading(true); load(); }} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Try again</button>
            </div>
        );
    }

    const { totals, zones, byDay, games, top } = data;
    const activeRate = totals.players ? Math.round((totals.active7 / totals.players) * 100) : 0;
    const dayMax = Math.max(1, ...byDay.map((d) => d.minutes));
    const gameMax = Math.max(1, ...games.map((g) => g.players));
    const zoneTotal = zones.school + zones.college;
    const shownGames = showAll ? games : games.slice(0, 12);

    return (
        <div className="space-y-6">
            <div className="flex justify-end">
                <button type="button" onClick={load} className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"><RefreshCw size={15} /> Refresh</button>
            </div>

            {/* ── Headline numbers ─────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <Stat icon={Users} label="Students playing" value={num(totals.players)} sub={`${num(totals.gamesPlayed)} different games played`} />
                <Stat icon={TrendingUp} label="Active this week" value={num(totals.active7)} percent={activeRate} sub={`${activeRate}% of players · ${num(totals.active30)} in 30 days`} tone="emerald" />
                <Stat icon={Star} label="Stars earned" value={num(totals.stars)} sub={`${num(totals.levelsCleared)} levels cleared in all`} tone="amber" />
                <Stat icon={Clock} label="Play time, 14 days" value={hours(totals.minutes14)} sub={`About ${num(totals.avgMinutes)} min a day per player · ${num(totals.levels30)} levels in 30 days`} />
            </div>

            {/* ── Activity and zones ───────────────────────────────────── */}
            <div className="grid gap-4 lg:grid-cols-3">
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><TrendingUp size={16} className="text-slate-400" /> Play time, last 14 days</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Minutes played each day. Hover a bar for players and levels.</p>
                    <div className="mt-5 flex h-28 items-end gap-1.5">
                        {byDay.map((d) => (
                            <div key={d.day} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${d.day}: ${num(d.minutes)} min · ${num(d.players)} players · ${num(d.levels)} levels`}>
                                <div className="w-full rounded-t bg-indigo-500/80 transition-colors group-hover:bg-indigo-600" style={{ height: `${Math.max(d.minutes ? 6 : 2, (d.minutes / dayMax) * 100)}%` }} />
                                <span className="mt-1 text-[9px] tabular-nums text-slate-400">{d.day.slice(8)}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><School size={16} className="text-slate-400" /> Game zones</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Students who set up their games profile.</p>
                    <ul className="mt-4 space-y-3">
                        {[['School', zones.school, 'bg-emerald-500', School], ['College', zones.college, 'bg-indigo-500', GraduationCap]].map(([label, n, bar, Icon]) => (
                            <li key={label}>
                                <div className="mb-1 flex items-baseline justify-between gap-3"><span className="flex items-center gap-2 text-sm font-medium text-slate-700"><Icon size={14} className="text-slate-400" />{label}</span><span className="text-sm font-bold tabular-nums text-slate-800">{num(n)}</span></div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${bar}`} style={{ width: `${zoneTotal ? (n / zoneTotal) * 100 : 0}%` }} /></div>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            {/* ── Most played games ────────────────────────────────────── */}
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Gamepad2 size={16} className="text-slate-400" /> Most played games</h2>
                <p className="mt-0.5 text-xs text-slate-500">Students who have played each game, with the stars earned on it.</p>
                {games.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No student has played a game yet.</p> : (
                    <>
                        <ul className="mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2">
                            {shownGames.map((g) => (
                                <li key={g.id} className="min-w-0">
                                    <div className="mb-1 flex items-baseline justify-between gap-3">
                                        <span className="min-w-0 truncate text-sm font-medium text-slate-700" title={g.name}>{g.name}</span>
                                        <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800">{num(g.players)}<span className="ml-1.5 text-xs font-medium text-slate-400">{num(g.stars)} ★</span></span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(g.players / gameMax) * 100}%` }} /></div>
                                </li>
                            ))}
                        </ul>
                        {games.length > 12 && (
                            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-800">
                                {showAll ? 'Show fewer' : `Show all ${num(games.length)} games`}
                            </button>
                        )}
                    </>
                )}
            </div>

            {/* ── Top players ──────────────────────────────────────────── */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-4 sm:p-6 sm:pb-4">
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Trophy size={16} className="text-slate-400" /> Top players</h2>
                    <p className="mt-0.5 text-xs text-slate-500">By stars earned across every game.</p>
                </div>
                {top.length === 0 ? <p className="px-6 pb-8 text-center text-sm text-slate-400">No student has played a game yet.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                                <tr><th className="px-4 py-2.5 sm:px-6">#</th><th className="px-4 py-2.5">Student</th><th className="px-4 py-2.5 text-right">Stars</th><th className="px-4 py-2.5 text-right">Levels cleared</th><th className="px-4 py-2.5 text-right">Games</th><th className="px-4 py-2.5 text-right sm:px-6">Last played</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {top.map((s, i) => (
                                    <tr key={s.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 font-semibold tabular-nums text-slate-400 sm:px-6">{i + 1}</td>
                                        <td className="px-4 py-2.5"><p className="font-semibold text-slate-800">{s.name}</p>{s.card && <p className="text-xs text-slate-400">{s.card}</p>}</td>
                                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-800">{num(s.stars)}</td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600"><CheckCircle2 size={13} className="mr-1 inline text-emerald-500" />{num(s.cleared)}</td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{num(s.games)}</td>
                                        <td className="px-4 py-2.5 text-right text-slate-500 sm:px-6">{when(s.lastAt)}</td>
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

const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';
const LABEL = 'mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500';

/** A daily allowance, typed in minutes or hours. Kept in minutes, as the server has it; opens in hours when whole. */
function TimePerDay({ label, minutes, onChange }) {
    const [unit, setUnit] = useState(() => (minutes >= 60 && minutes % 60 === 0 ? 'hours' : 'minutes'));
    const shown = unit === 'hours' ? Math.round((minutes / 60) * 100) / 100 : minutes;
    return (
        <div>
            <label className={LABEL}>{label}</label>
            <div className="flex gap-2">
                <input type="number" min="0" step={unit === 'hours' ? 0.5 : 1} value={shown}
                    onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value || 0) * (unit === 'hours' ? 60 : 1))))} className={INPUT} />
                <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={`${label}: unit`}
                    className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40">
                    <option value="minutes">Minutes</option>
                    <option value="hours">Hours</option>
                </select>
            </div>
        </div>
    );
}

const RuleSection = ({ icon: Icon, title, sub, children }) => (
    <div className="p-4 sm:p-6">
        <div className="mb-4 flex items-start gap-3">
            <div className="shrink-0 rounded-lg bg-indigo-100 p-2 text-indigo-600"><Icon size={16} /></div>
            <div className="min-w-0"><h3 className="font-bold text-slate-800">{title}</h3><p className="text-xs text-slate-500">{sub}</p></div>
        </div>
        {children}
    </div>
);

/**
 * The games' rules: individual games are part of the rewards rulebook (games.*), group games' XP by place is the
 * Group Brain settings. Saved together with one Save; only what changed is sent.
 */
function GameRules() {
    const [games, setGames] = useState(null);
    const [gamesSaved, setGamesSaved] = useState('null');
    const [groupXp, setGroupXp] = useState(null);
    const [groupSaved, setGroupSaved] = useState('null');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);
    const [failed, setFailed] = useState(false);

    const load = React.useCallback(() => {
        setFailed(false);
        Promise.all([api.get('/rewards/admin/config'), api.get('/competitions/group-brain/admin/settings')])
            .then(([c, g]) => {
                setGames(c.data.games || {}); setGamesSaved(JSON.stringify(c.data.games || {}));
                setGroupXp(g.data.settings.xp); setGroupSaved(JSON.stringify(g.data.settings.xp));
            })
            .catch(() => setFailed(true));
    }, []);
    useEffect(() => { load(); }, [load]);

    if (failed) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-800">Could not load the game rules.</p>
                <button type="button" onClick={load} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Try again</button>
            </div>
        );
    }
    if (!games || !groupXp) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;

    const gamesDirty = JSON.stringify(games) !== gamesSaved;
    const groupDirty = JSON.stringify(groupXp) !== groupSaved;
    const dirty = gamesDirty || groupDirty;
    const setG = (k, v) => setGames((g) => ({ ...g, [k]: v }));
    const discard = () => { setGames(JSON.parse(gamesSaved)); setGroupXp(JSON.parse(groupSaved)); setMsg(null); };
    const save = async () => {
        setBusy(true); setMsg(null);
        try {
            if (gamesDirty) {
                const r = await api.put('/rewards/admin/config', { games });
                setGames(r.data.games); setGamesSaved(JSON.stringify(r.data.games));
            }
            if (groupDirty) {
                const g = await api.put('/competitions/group-brain/admin/settings', { xp: groupXp, reason: 'Games → Game rules' });
                setGroupXp(g.data.settings.xp); setGroupSaved(JSON.stringify(g.data.settings.xp));
            }
            setMsg({ kind: 'ok', text: 'Game rules saved. They apply to every student from the next game played.' });
        } catch (e) { setMsg({ kind: 'error', text: e.response?.data?.message || "That didn't save. Please try again." }); }
        finally { setBusy(false); }
    };

    return (
        <div className="space-y-5">
            {msg && (
                <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-medium ${msg.kind === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                    {msg.kind === 'error' ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
                    <span className="min-w-0 flex-1">{msg.text}</span>
                    <button type="button" onClick={() => setMsg(null)} className="shrink-0" aria-label="Close"><X size={14} /></button>
                </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="divide-y divide-slate-100">
            <RuleSection icon={Gamepad2} title="Individual games (Brain Boosters)" sub="XP a level pays for its best result, once per star reached; replaying at the same stars pays nothing. Play is limited per student per day.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="col-span-2 sm:col-span-1">
                        <TimePerDay label="Time a day" minutes={games.dailyMinutes ?? 15} onChange={(v) => setG('dailyMinutes', v)} />
                    </div>
                    {[['xpOneStar', '1 star'], ['xpTwoStars', '2 stars'], ['xpThreeStars', '3 stars']].map(([k, label]) => (
                        <div key={k}>
                            <label className={LABEL}>XP · {label}</label>
                            <input type="number" min="0" value={games[k] ?? 0} onChange={(e) => setG(k, Number(e.target.value))} className={INPUT} />
                        </div>
                    ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">0 stars pays 0 XP. Time a day = 0 means no limit. A level first finished at 2 stars and later at 3 pays the 2-star XP, then the difference.</p>
            </RuleSection>

            <RuleSection icon={Users} title="Group games" sub="Rooms with friends and Play online: XP by finishing place in each game played, and how long a student may play a day.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="col-span-2 sm:col-span-1">
                        <TimePerDay label="Time a day" minutes={games.groupDailyMinutes ?? 30} onChange={(v) => setG('groupDailyMinutes', v)} />
                    </div>
                    {[['first', '1st place'], ['second', '2nd place'], ['third', '3rd place'], ['fourth', '4th place']].map(([k, label]) => (
                        <div key={k}>
                            <label className={LABEL}>XP · {label}</label>
                            <input type="number" min="0" max="1000" value={groupXp[k] ?? ''} onChange={(e) => setGroupXp((x) => ({ ...x, [k]: Number(e.target.value) }))} className={INPUT} />
                        </div>
                    ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">Time a day = 0 means no limit. Places below 4th, and a player who resigns, get no XP. Winning because everyone else left pays its own fixed XP.</p>
            </RuleSection>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-6">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                    {dirty
                        ? <><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /><span className="text-amber-700">Unsaved changes</span></>
                        : <><CheckCircle2 size={13} className="text-emerald-500" /><span className="text-slate-400">All changes saved</span></>}
                </span>
                {dirty && <button type="button" onClick={discard} disabled={busy} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50">Discard</button>}
                <button type="button" onClick={save} disabled={busy || !dirty}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none">
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
                </button>
            </div>
            </div>
        </div>
    );
}

const TABS = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'rules', label: 'Game rules', icon: Settings2 }
];

const GamesReport = () => {
    const [tab, setTab] = useState('overview');
    return (
        <div className="space-y-6">
            <div className="min-w-0">
                <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-900">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"><Gamepad2 size={20} /></span>
                    Games
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">How students play the brain games, and the rules for XP and play time.</p>
            </div>
            <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
                {TABS.map((t) => (
                    <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2.5 text-[13px] font-bold transition-colors sm:px-5 ${tab === t.id ? 'border-indigo-600 bg-indigo-50/50 text-indigo-700' : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}><t.icon size={14} /> {t.label}</button>
                ))}
            </div>
            {tab === 'overview' ? <Overview /> : <GameRules />}
        </div>
    );
};

export default GamesReport;
