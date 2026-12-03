import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Loader2, Plus, Users, X, Zap } from 'lucide-react';
import Portal from '../../components/Portal';
import { roomsApi } from '../api';
import { Crest, Panel } from './tugParts';
import { NAVY, TEAM } from './tugTeams';

/**
 * Tug of War's way in (2026-12-01, the user's brief), opened from its card on the Games page. Three choices:
 *   Quick Match    like online Ludo: teams are made for you, players (and test players) join within seconds, and
 *                  the match starts by itself when the table of four is full
 *   Join a Room    paste a friend's room code and join
 *   Create a Room  players a team (2, 4, 6 or any 1–10), your team's name and colour — then send the code
 * Each ends in the room's lobby (TugLobby.jsx) with its code and invitation link.
 */
const SIZES = [2, 4, 6];

function Choice({ icon: Icon, title, text, tone, onClick, id, busy }) {
    return (
    <button type="button" onClick={onClick} disabled={!!busy} data-tug-mode={id}
        className="group flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:ring-white/40 disabled:opacity-60 sm:p-4"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,.03))' }}>
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg ${tone}`}>{busy === id ? <Loader2 className="h-6 w-6 animate-spin" /> : <Icon className="h-6 w-6" />}</span>
        <span className="min-w-0 flex-1">
            <span className="block text-lg leading-tight font-black text-white">{title}</span>
            <span className="mt-0.5 block text-sm text-white/65">{text}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" />
    </button>
    );
}

export default function TugOfWarMenu({ zone = 'smart', onClose }) {
    const navigate = useNavigate();
    const [mode, setMode] = useState('menu');     // menu | quick | join | create
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [perTeam, setPerTeam] = useState(2);
    const [custom, setCustom] = useState(false);
    const [team, setTeam] = useState(0);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');

    const enter = (r) => { if (r?.game?.id) navigate(`/games/play/${r.game.id}`, { state: { from: 'group' } }); };
    const run = (key, fn) => { setBusy(key); setError(''); return fn().then(enter).catch((e) => setError(e.message)).finally(() => setBusy('')); };

    const create = () => {
        const teamNames = ['', ''];
        teamNames[team] = name.trim();
        return run('create', () => roomsApi.create('tugofwar', { players: perTeam * 2, team, teamNames }, zone));
    };

    return (
        <Portal>
            <div className="gs-fade fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-3 sm:p-4 sm:backdrop-blur-sm" style={{ height: '100dvh' }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-tug-menu>
                <div role="dialog" aria-modal="true" aria-labelledby="tug-menu-title" className="relative flex max-h-full w-full max-w-xl flex-col overflow-y-auto rounded-[28px] p-4 text-white shadow-2xl ring-1 ring-white/15 sm:p-6" style={{ background: NAVY }}>
                    <div className="flex items-center gap-2">
                        {mode !== 'menu' && <button type="button" onClick={() => { setMode('menu'); setError(''); }} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><ArrowLeft className="h-5 w-5" /></button>}
                        <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-black tracking-[0.25em] text-amber-300 uppercase">Rising Brains · Math</p>
                            <h2 id="tug-menu-title" className="text-2xl leading-tight font-black italic sm:text-3xl">{mode === 'quick' ? 'Quick Match' : mode === 'join' ? 'Join a Room' : mode === 'create' ? 'Create a Room' : 'Tug of War'}</h2>
                        </div>
                        <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-5 w-5" /></button>
                    </div>

                    {mode === 'menu' && (
                        <>
                            <div className="mt-4 flex items-center justify-center gap-4">
                                <Crest team={0} className="h-16 w-16" /><span className="text-2xl font-black text-amber-300 italic">VS</span><Crest team={1} className="h-16 w-16" />
                            </div>
                            <p className="mt-2 text-center text-sm text-white/65">Two teams, one rope. Ten sums — the first right answer pulls.</p>
                            <div className="mt-4 space-y-2.5">
                                <Choice busy={busy} id="quick" icon={Zap} tone="bg-gradient-to-br from-amber-400 to-orange-600" title="Quick Match" text="Teams are made for you. Players join in seconds and the match starts by itself." onClick={() => { setError(''); setMode('quick'); }} />
                                <Choice busy={busy} id="join" icon={Users} tone="bg-gradient-to-br from-sky-400 to-blue-700" title="Join a Room" text="Paste the room code a friend sent you and join." onClick={() => { setError(''); setMode('join'); }} />
                                <Choice busy={busy} id="create" icon={Plus} tone="bg-gradient-to-br from-rose-500 to-red-700" title="Create a Room" text="Make a room, send the code to friends and play together." onClick={() => { setError(''); setMode('create'); }} />
                            </div>
                        </>
                    )}

                    {/* Quick Match: how many a team? Then the two teams, filling. */}
                    {mode === 'quick' && (
                        <div className="mt-4">
                            <p className="text-sm text-white/75">How many players in a team?</p>
                            <div className="mt-3 grid grid-cols-2 gap-2.5" data-tug-quick-sizes>
                                {[1, 2, 3, 5].map((n) => (
                                    <button key={n} type="button" disabled={!!busy} onClick={() => run(`quick-${n}`, () => roomsApi.quick('tugofwar', zone, n))} data-tug-quick={n}
                                        className="flex min-h-20 flex-col items-center justify-center rounded-2xl bg-white/[0.07] ring-1 ring-white/20 transition hover:-translate-y-0.5 hover:bg-white/15 hover:ring-amber-300 disabled:opacity-60">
                                        {busy === `quick-${n}` ? <Loader2 className="h-6 w-6 animate-spin" /> : <span className="text-2xl font-black"><span style={{ color: TEAM[0].tint }}>{n}</span><span className="mx-1.5 text-base text-white/50">vs</span><span style={{ color: TEAM[1].tint }}>{n}</span></span>}
                                        <span className="mt-0.5 text-xs font-bold text-white/60">{n * 2} players</span>
                                    </button>
                                ))}
                            </div>
                            <p className="mt-3 text-xs text-white/55">You are put in a team. Other players join in seconds and the match starts by itself when both teams are full.</p>
                        </div>
                    )}

                    {mode === 'join' && (
                        <div className="mt-4">
                            <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) run('code', () => roomsApi.join(code, undefined, 'tugofwar')); }} className="flex gap-2">
                                <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="Room code" autoFocus aria-label="Room code"
                                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-white/10 px-3 font-mono text-base tracking-[0.2em] text-white outline-none ring-1 ring-white/20 placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-white/45 focus:ring-2 focus:ring-sky-400" />
                                <button type="submit" disabled={code.length !== 6 || !!busy} className="min-h-11 rounded-xl bg-sky-500 px-5 text-sm font-black disabled:opacity-40">{busy === 'code' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Join'}</button>
                            </form>
                            <p className="mt-3 text-sm text-white/65">Ask the friend who made the room for its 6-character code, or open the invitation link they sent.</p>
                        </div>
                    )}

                    {mode === 'create' && (
                        <div className="mt-4 space-y-4">
                            <div>
                                <p className="text-xs font-black tracking-[0.18em] text-white/60 uppercase">Players per team</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {SIZES.map((n) => (
                                        <button key={n} type="button" onClick={() => { setCustom(false); setPerTeam(n); }} aria-pressed={!custom && perTeam === n}
                                            className={`min-h-11 min-w-14 rounded-xl px-4 text-base font-black ring-1 ${!custom && perTeam === n ? 'bg-amber-400 text-amber-950 ring-amber-200' : 'bg-white/10 text-white ring-white/20 hover:bg-white/20'}`}>{n}</button>
                                    ))}
                                    <button type="button" onClick={() => setCustom(true)} aria-pressed={custom}
                                        className={`min-h-11 rounded-xl px-4 text-sm font-black ring-1 ${custom ? 'bg-amber-400 text-amber-950 ring-amber-200' : 'bg-white/10 text-white ring-white/20 hover:bg-white/20'}`}>Custom</button>
                                    {custom && <input type="number" min={1} max={10} value={perTeam} onChange={(e) => setPerTeam(Math.min(10, Math.max(1, Math.floor(Number(e.target.value) || 1))))} aria-label="Players per team, 1 to 10"
                                        className="min-h-11 w-20 rounded-xl bg-white px-3 text-center text-base font-black text-slate-900 outline-none" />}
                                </div>
                                <p className="mt-1.5 text-xs text-white/55">{perTeam} vs {perTeam} — a room for {perTeam * 2} players.</p>
                            </div>
                            <div>
                                <p className="text-xs font-black tracking-[0.18em] text-white/60 uppercase">Your team</p>
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    {[0, 1].map((k) => (
                                        <button key={k} type="button" onClick={() => setTeam(k)} aria-pressed={team === k} data-tug-colour={k}
                                            className={`flex min-h-14 items-center gap-2 rounded-xl px-3 ring-2 transition ${team === k ? '' : 'opacity-55 hover:opacity-90'}`}
                                            style={{ background: `linear-gradient(180deg, ${TEAM[k].deep}, ${TEAM[k].dark})`, '--tw-ring-color': team === k ? '#fde68a' : TEAM[k].hex }}>
                                            <Crest team={k} className="h-9 w-9" /><span className="text-base font-black">{TEAM[k].label}</span>
                                        </button>
                                    ))}
                                </div>
                                <input value={name} onChange={(e) => setName(e.target.value.slice(0, 18))} placeholder={`Team name (optional) — e.g. ${team === 0 ? 'Red Lions' : 'Blue Eagles'}`} aria-label="Team name"
                                    className="mt-2 min-h-11 w-full rounded-xl bg-white/10 px-3 text-base font-bold text-white outline-none ring-1 ring-white/20 placeholder:text-sm placeholder:font-normal placeholder:text-white/45 focus:ring-2 focus:ring-sky-400" />
                            </div>
                            <button type="button" onClick={create} disabled={!!busy} data-tug-create
                                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-base font-black text-amber-950 shadow-[0_5px_0_#92400e] active:translate-y-0.5 disabled:opacity-50">
                                {busy === 'create' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}Create room & get the code
                            </button>
                        </div>
                    )}

                    {error && <Panel className="mt-4 px-4 py-2.5 text-sm font-semibold text-rose-200" role="alert">{error}</Panel>}
                </div>
            </div>
        </Portal>
    );
}
