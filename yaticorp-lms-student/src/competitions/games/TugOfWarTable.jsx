import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Info, Loader2, LogOut, Music, RotateCcw, Users, Volume2, VolumeX, X } from 'lucide-react';
import usePhaseClock from './usePhaseClock';
import { tugAudio } from './tugAudio';
import { Crest, Face, Panel } from './tugParts';
import { TEAM } from './tugTeams';
import draw from './tug-art/draw.webp';
import './tug-art/result.css';
import './tug-art/play.css';
import stadium from './tug-art/stadium.webp';
import redVictory from './tug-art/red.webp';
import blueVictory from './tug-art/blue.webp';
import Portal from '../../components/Portal';

/**
 * Gameplay and results share the stadium and character artwork.
 * Both teams get the same sum at the same moment and answer on their own; the first right answer pulls the rope.
 * Each side sees the other's players, score and whether they have tried — never what they typed.
 *
 * `view` is the engine's: teams [{ name, color, pulls, members }], team (mine), pulls, need, sum, answer and solved
 * (at the reveal), teamStatus (each team's, on this sum), lockedUntil (after a wrong answer), stats (each player's),
 * phase, number, total, sudden, winner, startedAt, finishedAt.
 */
// Crops use the native 1448 × 1086 coordinates of the shared draw artwork.
function Slice({ art = draw, x, y, width, height, left = x }) {
    return (
        <svg x={left} y={y} width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`} preserveAspectRatio="none" overflow="hidden">
            <image href={art} width="1448" height="1086" />
        </svg>
    );
}

function LiveCast({ pulling, pos }) {
    return (
        <svg className="tug-live-cast" viewBox="0 0 1448 1086" aria-hidden>
            {[0, 1].map(k => (
                <g key={k} className="tug-lane" data-side={k}>
                    <g transform={`translate(${k ? 1086 : 362} 675) scale(.76) translate(${k ? -1086 : -362} -681)`}>
                        <g data-tug-cheer={k} data-tug-dancing={pulling === k}>
                            {pulling === k ? (
                                <Slice art={k ? blueVictory : redVictory} x={k ? 724 : 0} y={0} width={k ? 724 : 742} height={669} />
                            ) : <Slice x={724 * k} y={0} width={724} height={681} />}
                        </g>
                    </g>
                </g>
            ))}
            {/* Keep the six players inside the touchlines even at maximum lead. */}
            <g className="tug-travel" style={{ transform: `translateX(${pos * 68}px)` }}>
                <g data-tug-strip data-heave={pulling}>
                    {/* Extend the rope between the grips, under the independent flag. */}
                    <g className="tug-tension">
                        {[610, 668, 726, 784].map(x => (
                            <Slice key={x} x={618} y={814} width={60} height={46} left={x} />
                        ))}
                        <g className="tug-extension">
                            {[1, 2, 3, 4, 5].map(n => (
                                <g key={n}>
                                    <Slice x={618} y={814} width={60} height={46} left={610 - n * 58} />
                                    <Slice x={618} y={814} width={60} height={46} left={784 + n * 58} />
                                </g>
                            ))}
                        </g>
                    </g>
                    {[0, 1].map(k => (
                        <g key={k} className="tug-lane" data-side={k}>
                            <g className="tug-side" data-side={k}>
                                <Slice x={k ? 824 : 0} y={681} width={624} height={207} />
                            </g>
                            <Slice x={724 * k} y={882} width={724} height={204} />
                        </g>
                    ))}
                    <g className="tug-travel" data-tug-marker style={{ transform: `translateX(${pos * 78}px)` }}>
                        <Slice x={686} y={681} width={132} height={123} />
                        <Slice x={686} y={804} width={68} height={66} />
                    </g>
                </g>
            </g>
        </svg>
    );
}

function Field({ view, pulling, over, compact }) {
    const lead = Math.max(-1, Math.min(1, (view.pulls[1] - view.pulls[0]) / (view.need || 1)));
    const pos = view.winner != null ? (view.winner === 0 ? -1 : 1) : lead;
    if (over) {
        const artwork = view.winner === 0 ? redVictory : blueVictory;
        return (
            <div className="pointer-events-none absolute inset-0 select-none" style={{ containerType: 'size' }} role="img"
                data-tug-rope data-tug-shift={pos} data-tug-compact={compact || undefined}
                aria-label={`Rope: ${view.teams[0].name} ${view.pulls[0]}, ${view.teams[1].name} ${view.pulls[1]}`}>
                <img src={stadium} alt="" className="absolute inset-0 h-full w-full" />
                {/* The winning side pulls the flag off the stripe. Draws stay centered. */}
                <div className="tug-cast" data-winner={view.winner}>
                    {view.winner == null ? <img src={draw} alt="" /> : (
                        <>
                            <img className="tug-supporters" src={artwork} alt="" />
                            <img className="tug-celebration" src={artwork} alt="" />
                            <img className="tug-athletes" src={artwork} alt="" />
                        </>
                    )}
                </div>
            </div>
        );
    }
    return (
        <div className="tug-arena" role="img" data-tug-rope data-tug-shift={pos} data-tug-compact={compact || undefined}
            aria-label={`Rope: ${view.teams[0].name} ${view.pulls[0]}, ${view.teams[1].name} ${view.pulls[1]}`}>
            <img src={stadium} alt="" />
            <img className="tug-crowd" src={stadium} alt="" data-react={pulling} />
            <div className="tug-lights" />
            {Array.from({ length: 12 }, (_, i) => (
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `-${i * 0.53}s` }} />
            ))}
            <LiveCast pulling={pulling} pos={pos} />
        </div>
    );
}

/** Party poppers (2026-12-21, the user): pieces only, from both bottom corners of the screen when the match is won, three bursts. */
function Poppers({ team }) {
    const colours = [TEAM[team].hex, TEAM[team].tint, '#fde68a', '#fff', '#f472b6', '#34d399'];
    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[160] overflow-hidden" data-tug-poppers>
            {[0, 1].map((side) => (
                <div key={side} className={`absolute bottom-0 ${side === 0 ? 'left-0' : 'right-0'}`}>
                    {Array.from({ length: 46 }, (_, i) => (
                        <span key={i} data-tug-fx className={`absolute bottom-10 ${i % 3 === 0 ? 'h-2 w-2 rounded-full' : 'h-3 w-1.5 rounded-[2px]'} ${side === 0 ? 'left-8' : 'right-8'}`}
                            style={{ background: colours[i % colours.length], '--dx': `${(side === 0 ? 1 : -1) * (20 + ((i * 37) % 230))}px`, '--dy': `${-(160 + ((i * 53) % 430))}px`, '--r': `${(i % 2 ? 1 : -1) * (360 + i * 40)}deg`,
                                animation: `tug-popper ${1.9 + (i % 5) * 0.2}s cubic-bezier(.15,.7,.3,1) ${(i % 6) * 0.05}s 3 both` }} />
                    ))}
                </div>
            ))}
        </div>
    );
}

// The shell's own switch (index.css `sidebar`): a sidebar and a wide page, or the phone's top bar and bottom menu.
const WIDE = '(min-width: 64rem) and (min-height: 30rem)';
const useWide = () => {
    const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches);
    useEffect(() => {
        const m = window.matchMedia?.(WIDE);
        if (!m) return undefined;
        const on = () => setWide(m.matches);
        on();
        m.addEventListener('change', on);
        return () => m.removeEventListener('change', on);
    }, []);
    return wide;
};

const clockOf = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** A volume control: its icon (tap to mute) and a slider. */
function Volume({ icon: Icon, off: Off, value, onChange, label }) {
    const last = useRef(value || 0.6);
    return (
        <span className="flex items-center gap-1.5">
            <button type="button" onClick={() => { if (value > 0) { last.current = value; onChange(0); } else onChange(last.current || 0.6); }} aria-label={`${label}: ${value > 0 ? 'on' : 'off'}`} aria-pressed={value > 0}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15">{value > 0 ? <Icon className="h-5 w-5" /> : <Off className="h-5 w-5 text-white/40" />}</button>
            <input type="range" min="0" max="1" step="0.05" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={`${label} volume`} className="h-1.5 w-24 cursor-pointer accent-sky-400" />
        </span>
    );
}

export default function TugOfWarTable({ view, onAction, result = null, onAgain = null, againBusy = false, back = '/games?mode=group' }) {
    const { left, share } = usePhaseClock(view);
    // On a phone the match leaves the page and takes the whole screen (2026-12-21, the user), above the app's top bar
    // and bottom menu — through a portal, since the page is a layer below those bars. The page behind stops scrolling.
    const wide = useWide();
    useEffect(() => {
        if (wide) return undefined;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = overflow; };
    }, [wide]);
    const [wrong, setWrong] = useState(0);
    const [sheet, setSheet] = useState(null);        // info | players | quit
    const [resultClosed, setResultClosed] = useState(false);   // the result card shut with its ✕: the final stadium shows
    const sending = useRef(false);
    const input = useRef(null);
    const over = view.status !== 'active';
    const reveal = view.phase === 'reveal';
    const solved = view.solved;
    const mine = view.team;

    // The lock after a wrong answer, counted down on our clock set against the server's.
    const skew = useRef(0);
    useEffect(() => { if (view.serverNow) skew.current = view.serverNow - Date.now(); }, [view.serverNow]);
    const [lockedMs, setLockedMs] = useState(0);
    useEffect(() => {
        const until = view.lockedUntil || 0;
        const measure = () => setLockedMs(Math.max(0, until - (Date.now() + skew.current)));
        measure();
        if (!until) return undefined;
        const t = setInterval(measure, 200);
        return () => clearInterval(t);
    }, [view.lockedUntil]);

    // What is typed belongs to its sum: kept with the sum's key, so the next sum starts empty.
    const sumKey = `${view.number}:${view.phase}`;
    const [kept, setKept] = useState({ key: sumKey, value: '' });
    const typed = kept.key === sumKey ? kept.value : '';
    const setTyped = (next) => setKept((k) => { const now = k.key === sumKey ? k.value : ''; return { key: sumKey, value: typeof next === 'function' ? next(now) : next }; });
    // The answer box is never switched off while you play (2026-12-21, the user: "I gave correct answer also its not
    // taking"): it used to be disabled — and so lose the keyboard — while an answer was on its way, after a wrong try
    // and between sums, and what was typed then went nowhere. Now it keeps the keyboard all match long, on a phone too;
    // it takes the cursor again each time a sum opens.
    useEffect(() => { if (view.phase === 'answer') input.current?.focus({ preventScroll: true }); }, [sumKey, view.phase]);

    // An answer given during the two-second wait after a wrong try is held, and goes the moment the wait ends.
    const [held, setHeld] = useState(null);                  // the sum's key it was typed for
    // What the server said when it would not take an answer (too late, someone was first), under the box.
    const [refused, setRefused] = useState({ key: '', words: '' });
    const send = () => {
        const value = typed.trim();
        if (!view.canAnswer || sending.current || value === '') return;
        if (lockedMs > 0) { setHeld(sumKey); return; }
        sending.current = true;
        setHeld(null);
        const number = view.number;
        const key = sumKey;
        Promise.resolve(onAction({ type: 'answer', value }))
            .then((next) => {
                // Still the same sum after a try: it was wrong (a right one closes the sum for everyone).
                const v = next?.game?.view || null;
                if (v && v.number === number && v.phase === 'answer') { setWrong((n) => n + 1); setTyped(''); tugAudio.wrong(); }
            })
            .catch((e) => setRefused({ key, words: /next sum/i.test(e?.message || '') ? 'Just too late — this sum is already taken.' : e?.message || 'That did not go through — try again.' }))
            .finally(() => { sending.current = false; input.current?.focus({ preventScroll: true }); });
    };
    const sendRef = useRef(send);
    useEffect(() => { sendRef.current = send; });
    useEffect(() => { if (held && held === sumKey && lockedMs <= 0 && view.canAnswer) sendRef.current(); }, [held, sumKey, lockedMs, view.canAnswer]);
    const waiting = held === sumKey && lockedMs > 0;
    const note = lockedMs > 0 ? (waiting ? `Sending your answer in ${Math.ceil(lockedMs / 1000)}…` : `Not quite — try again in ${Math.ceil(lockedMs / 1000)}…`) : refused.key === sumKey ? refused.words : '';

    // The field: where the rope is, and who has just pulled.
    const pullingTeam = reveal && solved && !solved.nobody ? solved.team : view.winner;
    const secondsLeft = Math.ceil(left / 1000);
    const urgent = view.phase === 'answer' && left > 0 && left <= 4000;

    // Sound: the beat and the crowd while the match is on, and an effect for each thing that happens.
    const [music, setMusicState] = useState(tugAudio.music);
    const [sfx, setSfxState] = useState(tugAudio.sfx);
    const setMusic = (v) => { tugAudio.setMusic(v); setMusicState(v); tugAudio.start(); };
    const setSfx = (v) => { tugAudio.setSfx(v); setSfxState(v); };
    useEffect(() => {
        if (over) { tugAudio.stop(); return undefined; }
        tugAudio.start();
        // A browser that has not been tapped yet stays silent: the first tap or key starts it.
        const wake = () => tugAudio.start();
        window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);
        return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); tugAudio.stop(); };
    }, [over]);
    const heard = useRef('');
    useEffect(() => {
        const key = `${view.number}:${view.phase}:${view.status}`;
        if (heard.current === key) return;
        const first = heard.current === '';
        heard.current = key;
        if (first) return;                                    // opened mid-match: nothing to announce
        if (view.status !== 'active') tugAudio.end(view.winner != null && view.team === view.winner);
        else if (view.phase === 'answer') tugAudio.next();
        else if (view.phase === 'reveal') { if (view.solved?.nobody) tugAudio.miss(); else if (view.solved) tugAudio.pull(view.team == null || view.solved.team === view.team); }
    }, [view.number, view.phase, view.status, view.solved, view.team, view.winner]);
    useEffect(() => { if (view.phase === 'answer' && secondsLeft > 0 && secondsLeft <= 3) tugAudio.tick(); }, [view.phase, secondsLeft]);

    const members = (k) => view.teams[k].members;
    const state = (k) => view.teamStatus?.[k] || 'waiting';
    const lineOf = (k) => (over ? ['no', view.winner === k ? 'Winners!' : view.winner == null ? 'A draw' : 'Well played']
        : view.phase === 'ready' ? ['wait', 'Get ready…']
            : reveal ? (solved?.team === k ? ['ok', `${solved.name} got it — pull!`] : solved?.nobody ? ['no', 'Time up — no answer'] : ['no', 'Too slow this time'])
                : state(k) === 'tried' ? ['try', `${view.tried?.[k] || 1} wrong ${view.tried?.[k] === 1 ? 'try' : 'tries'} — still working…`]
                    : ['wait', 'Thinking…']);
    const playing = mine != null && !over && view.you != null && !view.out.includes(view.you);
    const R = 44; const C = 2 * Math.PI * R;
    const ringShare = view.phase === 'answer' || view.phase === 'ready' ? share : 0;
    const iconBtn = 'relative flex h-10 w-10 items-center justify-center rounded-xl bg-white/[.06] text-white/85 ring-1 ring-white/10 hover:bg-white/[.12] hover:text-white focus-visible:ring-2 focus-visible:ring-sky-300 outline-none';

    /** A team's half of the scoreboard (2026-12-04): dark glass, the team's colour as a bar along the top. */
    const half = (k) => {
        const list = members(k);
        const lit = pullingTeam === k;
        return (
            <div className={`relative flex min-w-0 items-center gap-2 overflow-hidden py-3 sm:gap-3 sm:py-3.5 ${k === 1 ? 'flex-row-reverse pr-3 pl-11 text-right sm:pr-5 sm:pl-16' : 'pr-11 pl-3 sm:pr-16 sm:pl-5'}`} data-tug-team={k}
                style={{ background: `linear-gradient(${k === 0 ? 90 : 270}deg, ${TEAM[k].hex}38 0%, rgba(13,20,51,.0) 85%), #0b1129`, boxShadow: lit ? `inset 0 0 0 1.5px ${TEAM[k].hex}, 0 0 30px ${TEAM[k].glow}` : 'none', transition: 'box-shadow .3s' }}>
                <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: TEAM[k].hex }} />
                <Crest team={k} className="hidden h-11 w-11 sm:block md:h-12 md:w-12" />
                <div className="min-w-0 flex-1">
                    <p className={`flex items-center gap-1.5 ${k === 1 ? 'flex-row-reverse' : ''}`}>
                        <span className="truncate text-xs font-bold tracking-[0.16em] text-white uppercase sm:text-sm">{view.teams[k].name}</span>
                        {mine === k && <span className="shrink-0 rounded bg-white/90 px-1.5 py-0.5 text-[9px] leading-none font-black tracking-wider text-slate-900 sm:text-[10px]">YOU</span>}
                    </p>
                    <div className={`mt-1.5 hidden items-center -space-x-1.5 sm:flex ${k === 1 ? 'flex-row-reverse space-x-reverse' : ''}`}>
                        {list.slice(0, 5).map((i) => <Face key={i} src={view.avatars?.[i]} name={view.seats[i].name} team={k} dim={view.out.includes(i)} className="h-7 w-7 text-[11px]" />)}
                        {list.length > 5 && <span className="flex h-7 items-center rounded-full bg-black/40 px-2 text-[11px] font-black">+{list.length - 5}</span>}
                    </div>
                    {/* A segment for every pull the team needs to win. */}
                    <div data-tug-progress className={`mt-2 flex flex-wrap gap-1 ${k === 1 ? 'justify-end' : ''}`} aria-hidden>
                        {Array.from({ length: view.need || 0 }, (_, n) => <span key={n} className="h-1 w-4 rounded-full sm:w-5" style={{ background: n < view.teams[k].pulls ? TEAM[k].hex : 'rgba(255,255,255,.12)' }} />)}
                    </div>
                </div>
                <span className="shrink-0 text-4xl leading-none font-black text-white tabular-nums sm:text-5xl" data-tug-score={k}>{view.teams[k].pulls}</span>
            </div>
        );
    };

    const roster = (k) => (
        <div key={k} className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-black tracking-wide uppercase" style={{ color: TEAM[k].tint }}><Crest team={k} className="h-7 w-7" />{view.teams[k].name}<span className="ml-auto text-xl text-white tabular-nums">{view.teams[k].pulls}</span></p>
            <ul className="mt-2 space-y-1.5">
                {view.teams[k].members.map((i) => (
                    <li key={i} className="flex items-center gap-2 rounded-xl bg-black/30 px-2 py-1.5 ring-1 ring-white/10">
                        <Face src={view.avatars?.[i]} name={view.seats[i].name} team={k} dim={view.out.includes(i)} className="h-8 w-8 text-xs" />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold">{view.seats[i].name}{view.you === i ? ' (you)' : ''}{view.out.includes(i) ? <span className="ml-1 text-[10px] font-black text-rose-300">LEFT</span> : null}</span>
                        <span className="shrink-0 text-xs font-black text-emerald-300 tabular-nums" title="Sums solved first">💪 {view.stats?.[i]?.solved ?? 0}</span>
                        <span className="shrink-0 text-xs font-bold text-rose-200 tabular-nums" title="Wrong answers">✗ {view.stats?.[i]?.mistakes ?? 0}</span>
                    </li>
                ))}
            </ul>
        </div>
    );

    const shout = over && view.winner != null ? `${view.teams[view.winner].name} wins!` : reveal && solved && !solved.nobody ? `${view.teams[solved.team].name} pulls!` : null;
    const shoutTeam = over ? view.winner : solved?.team;

    const screen = (
        <div className="text-white sidebar:-mx-8 sidebar:-mb-10" data-tug-of-war>
            <style>{`
                @keyframes tug-shake { 20%, 60% { transform: translateX(-6px) } 40%, 80% { transform: translateX(6px) } }
                @keyframes tug-shake-b { 20%, 60% { transform: translateX(-6px) } 40%, 80% { transform: translateX(6px) } }
                @keyframes tug-shout { from { transform: scale(.3) rotate(-6deg); opacity: 0 } to { transform: scale(1) rotate(-3deg); opacity: 1 } }
                @keyframes tug-pop { from { transform: scale(.85); opacity: 0 } to { transform: scale(1); opacity: 1 } }
                @keyframes tug-confetti { from { transform: translateY(-10px) rotate(0); opacity: 1 } to { transform: translateY(46vh) rotate(720deg); opacity: 0 } }
                @keyframes tug-popper { 0% { transform: translate(0, 0) rotate(0) scale(.5); opacity: 1 } 55% { transform: translate(var(--dx), var(--dy)) rotate(calc(var(--r) * .6)); opacity: 1 } 100% { transform: translate(calc(var(--dx) * 1.2), calc(var(--dy) + 45vh)) rotate(var(--r)); opacity: 0 } }
                @media (prefers-reduced-motion: reduce) { [data-tug-of-war] svg *, [data-tug-fx] { animation: none !important } }
            `}</style>

            {/* Edge to edge, the whole screen under the Back row (2026-12-04, the user: "a small card — make it cover left, right
                and the entire part"): the field grows to fill whatever height is left. */}
            {/* On a phone the match is the whole screen, over the app's top bar and bottom menu (2026-12-21, the user). */}
            <div className="fixed inset-0 z-[100] flex flex-col overflow-x-hidden overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sidebar:static sidebar:z-auto sidebar:overflow-hidden sidebar:p-0 border-t border-white/10 bg-[linear-gradient(180deg,#0a0d2b_0%,#1a1250_55%,#2a1466_100%)] sidebar:min-h-[calc(100dvh-5rem)]" data-tug-stage data-playing={!over || undefined}>
                {/* The bar: leave, which sum this is, sound, the rules, the players. */}
                <div className="flex items-center gap-2 border-b border-white/[.06] px-3 py-2.5 sm:px-4">
                    {playing ? (
                        <button type="button" onClick={() => setSheet('quit')} aria-label="Quit match" data-tug-quit className="flex h-10 items-center gap-1.5 rounded-xl bg-white/[.06] px-3 text-sm font-bold text-white/80 ring-1 ring-white/10 hover:bg-rose-500/15 hover:text-rose-200 hover:ring-rose-400/40"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Quit</span></button>
                    ) : (
                        <>
                            <Link to={back} aria-label="Back to games" data-tug-back className={`${iconBtn} sidebar:hidden`}><ArrowLeft className="h-4 w-4" /></Link>
                            <span className="hidden h-10 px-1 text-xs leading-10 font-bold tracking-wider text-white/45 uppercase sm:inline">{over ? 'Full time' : 'Watching'}</span>
                        </>
                    )}
                    <button type="button" disabled={!over} onClick={() => setResultClosed(false)} data-tug-results
                        className={`mx-auto rounded-lg px-4 py-2 text-xs font-bold tracking-[0.22em] uppercase ring-1 sm:text-sm ${over ? 'bg-amber-300 text-amber-950 ring-amber-200' : view.sudden ? 'bg-rose-500/15 text-rose-200 ring-rose-400/40' : 'bg-white/[.04] text-white/80 ring-white/10'} disabled:cursor-default`}>
                        {over ? 'See results' : view.sudden ? 'Sudden death' : `Round ${Math.max(1, Math.min(view.number, view.total))} / ${view.total}`}
                    </button>
                    <button type="button" onClick={() => setMusic(music > 0 ? 0 : 0.6)} aria-label={`Music: ${music > 0 ? 'on' : 'off'}`} aria-pressed={music > 0} className={`${iconBtn} max-sm:hidden ${music > 0 ? '' : 'opacity-45'}`}><Music className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setSfx(sfx > 0 ? 0 : 0.8)} aria-label={`Sound effects: ${sfx > 0 ? 'on' : 'off'}`} aria-pressed={sfx > 0} className={`${iconBtn} max-sm:hidden ${sfx > 0 ? '' : 'opacity-45'}`}>{sfx > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
                    <button type="button" onClick={() => setSheet('info')} aria-label="Match info" data-tug-info className={`${iconBtn} max-sm:hidden`}><Info className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setSheet('players')} aria-label="Players" data-tug-players className={`${iconBtn} max-sm:hidden`}><Users className="h-4 w-4" /></button>
                </div>

                {/* The scoreboard: the two teams, and the clock where they meet. */}
                <div className="relative grid grid-cols-2 gap-px bg-white/[.06]" data-tug-board>
                    {half(0)}{half(1)}
                    <span className="absolute top-1/2 left-1/2 z-10 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-[#070b1f] text-center shadow-[0_0_0_4px_#070b1f,0_10px_24px_rgba(0,0,0,.6)] sm:h-[5.5rem] sm:w-[5.5rem]" role="timer" aria-label={`${secondsLeft} seconds left`} data-tug-clock>
                        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
                            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="5" />
                            <circle cx="50" cy="50" r={R} fill="none" stroke={urgent ? '#fb7185' : '#e2e8f0'} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, ringShare)))} />
                        </svg>
                        <span className={`relative text-2xl leading-none font-black tabular-nums sm:text-[2rem] ${urgent ? 'animate-pulse text-rose-300' : 'text-white'}`}>{over || reveal ? 0 : secondsLeft}</span>
                        <span className="relative mt-0.5 hidden text-[8px] font-bold tracking-[0.2em] text-white/45 uppercase sm:block">{over ? 'Full time' : view.phase === 'ready' ? 'Starting' : 'Sec'}</span>
                    </span>
                </div>

                {/* What each team is doing with this sum. */}
                <div className="grid grid-cols-2 gap-px border-y border-white/[.06] bg-white/[.06] text-[11px] font-semibold sm:text-sm">
                    {[0, 1].map((k) => {
                        const [kind, words] = lineOf(k);
                        return (
                            <p key={k} className={`flex min-h-9 items-center gap-1.5 bg-[#080d24] px-3 py-1.5 ${k === 0 ? 'pr-9 sm:pr-14' : 'flex-row-reverse pl-9 text-right sm:pl-14'}`} role="status" data-tug-answer={k} data-tug-state={state(k)}>
                                {kind === 'ok' ? <Check className="h-4 w-4 shrink-0 text-emerald-300" /> : kind === 'no' ? null : <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />}
                                <span className={`min-w-0 truncate ${kind === 'ok' ? 'font-bold text-emerald-300' : kind === 'try' ? 'text-amber-200' : 'text-white/60'}`}>{words}</span>
                            </p>
                        );
                    })}
                </div>

                {/* The sum, and the answer under it, in one small card above the rope (2026-12-04, the user) — typed on the
                    player's own keyboard. */}
                <div data-tug-question className="flex justify-center border-t border-white/[.06] px-3 pt-3 pb-2 sm:pt-4">
                    <div className={`relative w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#111a42] to-[#0a1030] text-center ${over ? 'max-w-[10rem] px-3 py-2' : 'max-w-sm px-4 py-3'} ring-1 ring-white/10 shadow-[0_12px_30px_-12px_rgba(0,0,0,.7)]`} data-tug-sum>
                        {/* The sum's time, running out along the top. */}
                        {!over && view.phase === 'answer' && <span aria-hidden className={`absolute top-0 left-0 h-1 ${urgent ? 'bg-rose-400' : 'bg-sky-300'}`} style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, transition: 'width .1s linear' }} />}
                        {over ? (
                            <>
                                <p className="text-[10px] font-bold tracking-[0.3em] text-white/50 uppercase">Final score</p>
                                <p className="mt-0.5 text-2xl font-black tabular-nums"><span style={{ color: TEAM[0].tint }}>{view.pulls[0]}</span><span className="mx-1.5 text-white/30">:</span><span style={{ color: TEAM[1].tint }}>{view.pulls[1]}</span></p>
                            </>
                        ) : view.phase === 'ready' ? (
                            <>
                                <p className="text-[10px] font-bold tracking-[0.3em] text-white/50 uppercase">Get ready</p>
                                <p className="mt-0.5 text-xl font-black sm:text-2xl">{mine != null ? <>You pull for <span style={{ color: TEAM[mine].tint }}>{view.teams[mine].name}</span></> : 'Two teams, one rope'}</p>
                            </>
                        ) : (
                            <>
                                <p className="text-[10px] font-bold tracking-[0.3em] text-white/50 uppercase">{reveal ? 'The answer' : view.sudden ? 'Next pull wins' : 'Solve it first'}</p>
                                <p key={sumKey} className="mt-0.5 text-4xl leading-tight font-black tracking-wide text-white tabular-nums sm:text-[2.75rem]" style={{ animation: 'tug-pop .25s ease-out both' }}>{view.sum} = {reveal ? <span className="text-emerald-300">{view.answer}</span> : <span className="text-sky-300">?</span>}</p>
                            </>
                        )}
                        {playing && (
                            <div className="mt-2.5" data-tug-phone>
                                {/* A wrong try shakes the box; it is not made again for that, so it keeps the keyboard. */}
                                <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-stretch gap-2" style={wrong ? { animation: `${wrong % 2 ? 'tug-shake' : 'tug-shake-b'} .35s` } : undefined}>
                                    <input ref={input} value={typed} onChange={(e) => { if (view.phase === 'answer') setTyped(e.target.value.replace(/[^0-9-]/g, '').slice(0, 7)); }} inputMode="numeric" enterKeyHint="send" autoComplete="off" aria-label="Your answer"
                                        placeholder={lockedMs > 0 ? `Wait ${Math.ceil(lockedMs / 1000)}…` : view.phase === 'answer' ? 'Your answer' : '…'} data-tug-input data-tug-locked={lockedMs > 0 || undefined}
                                        className={`h-11 w-full min-w-0 rounded-xl bg-[#0b1129] px-3 text-center text-2xl font-black text-white tabular-nums outline-none ring-2 placeholder:text-sm placeholder:font-semibold placeholder:text-white/35 focus:ring-sky-300 ${view.phase === 'answer' ? '' : 'opacity-60'} ${lockedMs > 0 ? 'ring-rose-400/70' : 'ring-white/15'}`} />
                                    <button type="submit" disabled={!view.canAnswer || typed === '' || waiting} data-tug-pull
                                        className="h-11 shrink-0 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 px-4 text-sm font-black tracking-wider text-white uppercase shadow-[0_6px_16px_-6px_rgba(56,189,248,.7)] hover:brightness-110 active:translate-y-0.5 disabled:opacity-40 disabled:shadow-none">Pull</button>
                                </form>
                                <p className={`mt-1.5 min-h-4 text-[11px] font-semibold ${lockedMs > 0 && !waiting ? 'text-rose-300' : note ? 'text-amber-200' : 'text-white/45'}`} role="status" data-tug-note>{note}</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* The field, and the shout when the rope moves. */}
                {/* The stadium fills whatever height is left; on the side that has just pulled, confetti falls. */}
                <div data-tug-field className="relative min-h-[300px] flex-1 overflow-hidden bg-[#070a26]">
                    <Field view={view} pulling={pullingTeam} over={over} compact={!wide} />
                    {pullingTeam != null && (
                        <div aria-hidden className={`pointer-events-none absolute inset-y-0 w-1/2 ${pullingTeam === 0 ? 'left-0' : 'right-0'}`}>
                            {Array.from({ length: 18 }, (_, i) => (
                                <span key={`${view.number}-${i}`} data-tug-fx className="absolute top-0 h-2.5 w-1.5 rounded-[1px]"
                                    style={{ left: `${(i * 29 + 6) % 100}%`, background: [TEAM[pullingTeam].hex, '#fde68a', '#fff', TEAM[pullingTeam].tint][i % 4], animation: `tug-confetti ${1.6 + (i % 4) * 0.3}s ease-in ${(i % 7) * 0.14}s infinite` }} />
                            ))}
                        </div>
                    )}
                    {shout && shoutTeam != null && (
                        <span key={`${view.number}-${over}`} className="pointer-events-none absolute inset-x-0 top-[6%] text-center text-2xl font-black tracking-wide uppercase italic sm:text-5xl"
                            style={{ color: '#fff', WebkitTextStroke: `1.5px ${TEAM[shoutTeam].deep}`, textShadow: `0 3px 0 ${TEAM[shoutTeam].deep}, 0 0 24px ${TEAM[shoutTeam].glow}`, animation: 'tug-shout .7s cubic-bezier(.2,1.5,.4,1) both' }}>{shout}</span>
                    )}
                </div>

            </div>

            {/* Players, the match's rules, and leaving; then the result — each over the whole screen, so there is room on a phone. */}
            {sheet && !over && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center bg-[#030716]/80 p-3 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>
                    <Panel className="max-h-full w-full max-w-xl overflow-y-auto p-4 sm:p-5" role="dialog" aria-label={sheet === 'players' ? 'Players' : sheet === 'info' ? 'Match info' : 'Quit match'} data-tug-sheet={sheet}>
                        <div className="flex items-center gap-2">
                            <h2 className="flex-1 text-xl font-black">{sheet === 'players' ? 'Players' : sheet === 'info' ? 'Match Info' : 'Quit the match?'}</h2>
                            <button type="button" onClick={() => setSheet(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
                        </div>
                        {sheet === 'players' && <div className="mt-3 flex flex-col gap-4 sm:flex-row">{roster(0)}{roster(1)}</div>}
                        {sheet === 'info' && (
                            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-black/30 px-3 py-2 text-xs font-bold text-white/70" data-tug-volumes>
                                <span className="flex items-center gap-1">Music <Volume icon={Music} off={Music} value={music} onChange={setMusic} label="Music" /></span>
                                <span className="flex items-center gap-1">Effects <Volume icon={Volume2} off={VolumeX} value={sfx} onChange={setSfx} label="Sound effects" /></span>
                            </div>
                        )}
                        {sheet === 'info' && (
                            <ul className="mt-3 space-y-2 text-sm text-white/85">
                                <li>🪢 Both teams get the <b>same sum at the same moment</b> and answer on their own.</li>
                                <li>⚡ The <b>first right answer</b> pulls the rope one step to that player's team.</li>
                                <li>⏱ <b>{Math.round((view.answerMs || 12000) / 1000)} seconds</b> a sum. Nobody right in time — the rope stays and the next sum comes.</li>
                                <li>✗ A wrong answer locks you out for 2 seconds. The other team sees that you tried, never what you typed.</li>
                                <li>🏆 <b>{view.total} sums</b>. First to <b>{view.need} pulls</b> wins; level at the end — sudden death, the next pull wins.</li>
                            </ul>
                        )}
                        {sheet === 'quit' && (
                            <>
                                <p className="mt-2 text-sm text-white/80">If you leave now your team plays on without you, and the match counts as a loss for you.</p>
                                <div className="mt-4 flex gap-2">
                                    <button type="button" onClick={() => setSheet(null)} autoFocus className="min-h-11 flex-1 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/25 hover:bg-white/20">Keep playing</button>
                                    <button type="button" onClick={() => { setSheet(null); Promise.resolve(onAction({ type: 'resign' })).catch(() => {}); }} data-tug-quit-yes className="min-h-11 flex-1 rounded-xl bg-rose-600 text-sm font-black hover:bg-rose-500">Quit match</button>
                                </div>
                            </>
                        )}
                    </Panel>
                </div>
            )}

            {/* The result. */}
            {over && !resultClosed && (
                <div className="fixed inset-0 z-[150] flex items-stretch justify-center overflow-y-auto bg-[#030716]/85 backdrop-blur-sm sm:items-center sm:p-6" data-tug-result>
                    <Panel team={view.winner} className="relative flex w-full max-w-2xl flex-col justify-center p-4 text-center max-sm:min-h-full max-sm:rounded-none max-sm:border-0 sm:block sm:p-6">
                        <button type="button" onClick={() => setResultClosed(true)} aria-label="Close" data-tug-result-close className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"><X className="h-5 w-5" /></button>
                        {view.winner != null ? <Crest team={view.winner} className="mx-auto h-20 w-20 sm:h-24 sm:w-24" /> : <p className="text-5xl" aria-hidden>🤝</p>}
                        <p className="mt-1 text-[11px] font-black tracking-[0.3em] text-amber-300 uppercase">{view.winner == null ? 'Full time' : mine == null ? 'Winners' : mine === view.winner ? 'Victory' : 'Defeat'}</p>
                        <h2 className="text-3xl font-black italic sm:text-5xl">{view.winner == null ? 'A draw!' : `${view.teams[view.winner].name} wins!`}</h2>
                        <p className="mt-2 flex items-center justify-center gap-3 text-4xl font-black tabular-nums sm:text-6xl">
                            <span style={{ color: TEAM[0].tint }}>{view.pulls[0]}</span><span className="text-2xl text-white/40">:</span><span style={{ color: TEAM[1].tint }}>{view.pulls[1]}</span>
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white/70">
                            Match time {clockOf((view.finishedAt || 0) - (view.startedAt || 0))} · {view.history.length} sums played
                            {result?.xpStatus === 'paid' ? <span className="ml-2 font-black text-amber-300">+{result.xp} XP</span> : null}
                        </p>
                        <div className="mt-4 flex flex-col gap-4 text-left sm:flex-row">{roster(0)}{roster(1)}</div>
                        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                            {onAgain && (
                                <button type="button" onClick={onAgain} disabled={againBusy} data-tug-rematch className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 text-base font-black text-amber-950 shadow-[0_5px_0_#92400e] active:translate-y-0.5 disabled:opacity-50">
                                    {againBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <RotateCcw className="h-5 w-5" />}Play again
                                </button>
                            )}
                            <Link to={back} data-tug-menu-back className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white/10 px-6 text-base font-black ring-1 ring-white/30 hover:bg-white/20">Game menu</Link>
                        </div>
                    </Panel>
                </div>
            )}
            {/* For the winners, and for anyone watching: not over a defeat. */}
            {over && view.winner != null && (mine == null || mine === view.winner) && <Poppers team={view.winner} />}
        </div>
    );
    return wide ? screen : <Portal>{screen}</Portal>;
}
