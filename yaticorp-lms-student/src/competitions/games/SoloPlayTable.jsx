import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import usePhaseClock from './usePhaseClock';
import { GROUP_GAMES } from '../api';
import { GroupPlayContext } from '../../career/components/games/groupPlay.js';
import { SOLO_COMPONENTS } from '../../career/components/games/soloComponents.js';
import { soloRoom, ROOM_BAND, ROOM_DIFFICULTY } from '../../career/components/games/soloRooms.js';
import { BANDS } from '../../career/components/games/zones';
import { currentAgeBand, setAgeBand } from '../../career/components/games/levels';
import { restoreRandom, seedRandom } from '../../career/components/games/groupSeed.js';

/**
 * The table for the individual games played in rooms (2026-11-26; server games/soloplay.js): the individual game's
 * own component, exactly as the Games page opens it — its demo, its screen — at the room's levels, the same for
 * everyone. Each player plays on their own device at their own pace; a level's stars go to the room as it ends
 * (career/components/games/groupPlay.js) and the page draws how far the others are (PlayersBoard). A report names
 * its level (`stage`), so a double report cannot count twice.
 */
const noop = () => {};

/**
 * Draws the game with the room's random numbers started afresh just before it (2026-12-01): the game builds its
 * puzzle as it is first drawn, so every player's browser builds the same one. Inside the Suspense, so it is started
 * again when the game's code has loaded and the game is really drawn.
 */
function Seeded({ seed, children }) {
    if (seed != null) seedRandom(seed);
    return children;
}
const Spinner = () => <div className="flex min-h-[40vh] items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" aria-label="Loading the game" /></div>;

/** The room's clock, on its own so its ticking does not redraw the game ten times a second. */
function Seconds({ view, children }) {
    const { left } = usePhaseClock(view);
    return children(Math.ceil(left / 1000));
}

export default function SoloPlayTable({ view, onAction }) {
    const info = GROUP_GAMES[view.game] || {};
    const room = soloRoom(view.game);
    const Game = SOLO_COMPONENTS[view.solo || room?.solo];
    const dark = !!view.dark;
    const total = view.total || 1;
    const serverStage = view.me?.stage ?? 0;
    const [stage, setStage] = useState(serverStage);     // the level on screen: moves on after its verdict has shown
    const [attempt, setAttempt] = useState(0);
    const [sync, setSync] = useState({ status: 'idle', error: '' });
    const reported = useRef('');
    // Back in the room after a reload: on from the level the room has me on (adjusted while rendering).
    if (sync.status === 'idle' && serverStage > stage) setStage(serverStage);

    const report = useCallback((stars) => {
        const key = `${stage}:${attempt}`;
        if (reported.current === key) return;
        reported.current = key;
        if (!(stars > 0)) {
            setSync({ status: 'missed', error: '' });
            onAction({ type: 'miss', stage }).catch(noop);
            return;
        }
        setSync({ status: 'sending', error: '' });
        onAction({ type: 'clear', stage, stars: Math.max(1, Math.min(3, Math.round(stars))) })
            .then(() => setSync({ status: 'ok', error: '' }))
            .catch((e) => setSync({ status: 'error', error: e?.message || 'Could not save that level.' }));
    }, [stage, attempt, onAction]);
    const next = useCallback(() => { setSync({ status: 'idle', error: '' }); setAttempt(0); setStage((s) => s + 1); }, []);
    const retry = useCallback(() => { setSync({ status: 'idle', error: '' }); setAttempt((a) => a + 1); }, []);

    const section = room?.section || 'smart';
    // The games that read the age band themselves get the room's too — set before the game first draws, the
    // student's own put back on leaving.
    const band = ROOM_BAND[section];
    const [ownBand] = useState(() => { const was = currentAgeBand(); setAgeBand(BANDS[band], band); return was; });
    useEffect(() => {
        setAgeBand(BANDS[band], band);
        return () => setAgeBand(ownBand ? BANDS[ownBand] : null, ownBand);
    }, [band, ownBand]);
    // The room's seed for this puzzle (the same on a second try at it); the browser's own random numbers come back
    // when the room's game leaves the screen.
    const seed = view.seed != null ? (view.seed + stage * 7919) >>> 0 : null;
    useEffect(() => restoreRandom, []);
    const levelNo = view.levels?.[Math.min(stage, total - 1)] ?? 3 * (stage + 1);
    const group = useMemo(() => ({
        level: levelNo, levelNo, difficulty: ROOM_DIFFICULTY[section], band,
        stage, total, attempt, report, next, retry, sync
    }), [levelNo, section, band, stage, total, attempt, report, next, retry, sync]);

    // The game itself, redrawn only when its level or its report changes — not on every poll of the room.
    const board = useMemo(() => (Game ? (
        <GroupPlayContext.Provider value={group}>
            <Suspense fallback={<Spinner />}>
                {/* A level, or a try at it, is a fresh game: nothing of the last one left on screen. */}
                <Seeded seed={seed}><Game key={`${stage}:${attempt}`} onExit={noop} /></Seeded>
            </Suspense>
        </GroupPlayContext.Provider>
    ) : null), [Game, group, stage, attempt, seed]);

    const finished = view.me?.done || stage >= total;
    const active = view.status === 'active';
    const panel = dark ? 'border-[#4b46b8]/50 bg-[#10142f]/90 text-white shadow-[0_24px_60px_-20px_rgba(0,0,0,.85)]' : 'border-slate-200 bg-white text-slate-900 shadow-sm';

    return (
        <div className="mx-auto w-full max-w-5xl space-y-4" data-solo-table={view.game} data-phase={view.phase}>
            {view.phase === 'ready' && active && (
                <section className={`rounded-3xl bg-gradient-to-br ${info.tone || 'from-indigo-500 to-violet-600'} p-8 text-center text-white shadow-lg`} data-ready>
                    <p className="text-5xl">{info.emoji}</p>
                    <p className="mt-2 text-sm font-bold uppercase tracking-[0.25em] text-white/80">Get ready</p>
                    <p className="mt-1 text-6xl font-black tabular-nums"><Seconds view={view}>{(seconds) => Math.max(1, seconds)}</Seconds></p>
                    <p className="mt-2 text-sm text-white/90">{info.blurb} {total === 1 ? 'Everyone gets the same puzzle — most points, then fastest, wins.' : `${total} levels — everyone plays the same ones.`}</p>
                </section>
            )}
            {view.phase === 'play' && active && (
                <>
                    <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 ${panel}`} data-solo-bar>
                        <p className="text-xs font-black uppercase tracking-[0.18em]">{finished ? 'All done!' : total === 1 ? (info.label || 'Same puzzle for everyone') : `Level ${Math.min(stage + 1, total)} of ${total}`}</p>
                        <Seconds view={view}>{(seconds) => <p className={`text-sm font-black tabular-nums ${seconds <= 30 ? 'text-rose-400' : ''}`} aria-label="Time left">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>}</Seconds>
                    </div>
                    {finished ? (
                        <p className={`flex flex-col items-center gap-2 rounded-3xl border py-10 text-center text-lg font-black ${panel} ${dark ? '!text-emerald-300' : '!text-emerald-700'}`} data-solo-done>
                            <Check size={36} className={`rounded-full p-1.5 ${dark ? 'bg-emerald-500/20' : 'bg-emerald-100'}`} /> Finished! Waiting for the others…
                        </p>
                    ) : board || <p className={`rounded-3xl border p-6 text-center text-sm font-semibold ${panel}`}>This game cannot be shown here.</p>}
                </>
            )}
        </div>
    );
}
