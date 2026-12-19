import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Info, Loader2, LogOut, Music, RotateCcw, Users, Volume2, VolumeX, X } from 'lucide-react';
import usePhaseClock from './usePhaseClock';
import { tugAudio } from './tugAudio';
import { Crest, Face, Panel } from './tugParts';
import { TEAM } from './tugTeams';

/**
 * Tug of War, the match (Group Brain; server games/tugofwar.js). Redesigned 2026-12-02 (the user: "redesign tug of
 * war game play screen completely"): nothing is painted on a picture any more — the whole screen is drawn here.
 * Top to bottom: a slim bar (quit, which sum, sound, info, players); the scoreboard, Red's half and Blue's half with
 * the clock between them; what each team is doing; the floodlit field with both teams on the rope, which slides
 * towards the team ahead until the flag is over that team's line; then the sum, the answer box and a number pad.
 *
 * Both teams get the same sum at the same moment and answer on their own; the first right answer pulls the rope.
 * Each side sees the other's players, score and whether they have tried — never what they typed.
 *
 * `view` is the engine's: teams [{ name, color, pulls, members }], team (mine), pulls, need, sum, answer and solved
 * (at the reveal), teamStatus (each team's, on this sum), lockedUntil (after a wrong answer), stats (each player's),
 * phase, number, total, sudden, winner, startedAt, finishedAt.
 */
const SKIN = ['#f6d3b3', '#e8b48a', '#c98f5f', '#a8703f', '#f1c8a4'];
const HAIR = ['#2a1a12', '#4a2a14', '#111827', '#5b3416', '#1f2937'];
const FLOOR = 200;      // where the feet stand
const ROPE_Y = 146;     // the rope's height
const rot = ([x, y], deg) => { const r = (deg * Math.PI) / 180; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; };
const add = ([a, b], [c, d]) => [a + c, b + d];
const pt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * One puller (2026-12-03, the user's picture): a cartoon player leaning hard back on the rope — team shirt with their
 * initial, headband, dark trousers, trainers, front leg braced. Drawn facing right; the right-hand team is mirrored.
 * The body is placed so the hands always sit on the rope; `tilt` swings the whole player about the feet.
 */
function Puller({ x, team, n, flip, tilt, letter, you }) {
    const t = TEAM[team];
    const skin = SKIN[n % SKIN.length]; const hair = HAIR[n % HAIR.length];
    const lean = -30;                                   // the body's lean back from upright
    const hip = [-8, FLOOR - 44];
    const shoulder = add(hip, rot([0, -42], lean));
    const neck = add(hip, rot([0, -48], lean));
    const head = add(hip, rot([0, -62], lean));
    const chest = add(hip, rot([1, -31], lean));
    const hands = [26, ROPE_Y + 1];
    const elbow = [(shoulder[0] + hands[0]) / 2, (shoulder[1] + hands[1]) / 2 + 5];
    const ponytail = n % 2 === 1;
    return (
        <g style={{ transform: `rotate(${tilt}deg)`, transformOrigin: `${x}px ${FLOOR}px`, transition: 'transform .45s cubic-bezier(.3,1.4,.5,1)' }}>
            <g transform={`translate(${x} 0) ${flip ? 'scale(-1 1)' : ''}`}>
                {/* back arm, behind the body */}
                <path d={`M${pt(add(shoulder, [-3, 2]))} L${pt(add(elbow, [-2, 3]))} L${pt(add(hands, [-6, 1]))}`} stroke={skin} strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none" style={{ filter: 'brightness(.82)' }} />
                {/* legs: the back one bent under, the front one braced straight out */}
                <path d={`M${pt(hip)} L-15 ${FLOOR - 20} L-9 ${FLOOR - 3}`} stroke={t.deep} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d={`M${pt(hip)} L8 ${FLOOR - 22} L22 ${FLOOR - 3}`} stroke={t.deep} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d={`M${pt(hip)} L8 ${FLOOR - 22}`} stroke="#fff" strokeOpacity=".12" strokeWidth="4" strokeLinecap="round" />
                {/* trainers */}
                <path d={`M-17 ${FLOOR - 4} h14 a3 3 0 0 1 3 3 v1 h-17 Z`} fill="#f1f5f9" /><rect x="-18" y={FLOOR - 1} width="19" height="2.5" rx="1.2" fill="#64748b" />
                <path d={`M16 ${FLOOR - 4} h14 a3 3 0 0 1 3 3 v1 h-17 Z`} fill="#f1f5f9" /><rect x="15" y={FLOOR - 1} width="19" height="2.5" rx="1.2" fill="#64748b" />
                {/* shirt */}
                <g transform={`translate(${pt(hip)}) rotate(${lean})`}>
                    <rect x="-12" y="-46" width="24" height="50" rx="10" fill={t.hex} />
                    <rect x="-12" y="-46" width="10" height="50" rx="5" fill="#fff" opacity=".14" />
                    <rect x="-12" y="-2" width="24" height="6" rx="3" fill={t.deep} opacity=".55" />
                </g>
                {letter && (
                    <text transform={`translate(${pt(chest)}) ${flip ? 'scale(-1 1)' : ''} rotate(${flip ? -lean : lean})`} textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="900" fill="#fff" fillOpacity=".92" style={{ fontFamily: 'system-ui, sans-serif' }}>{letter}</text>
                )}
                {/* neck, head, hair, headband, face */}
                <path d={`M${pt(shoulder)} L${pt(neck)}`} stroke={skin} strokeWidth="7" strokeLinecap="round" />
                {ponytail && <path d={`M${pt(add(head, [-9, -4]))} q-14 2 -12 16`} stroke={hair} strokeWidth="7" strokeLinecap="round" fill="none" />}
                <circle cx={head[0]} cy={head[1]} r="12.5" fill={skin} />
                <path d={`M${pt(add(head, [-13, 3]))} a13 13 0 0 1 24 -9 q-12 -2 -24 9 Z`} fill={hair} />
                <path d={`M${pt(add(head, [-12.5, -2]))} L${pt(add(head, [11.5, -6]))}`} stroke={you ? '#fcd34d' : '#e0f2fe'} strokeWidth="4.5" strokeLinecap="round" />
                <path d={`M${pt(add(head, [-12, -2]))} l-7 -3 M${pt(add(head, [-12, -1]))} l-6 4`} stroke={you ? '#fcd34d' : '#e0f2fe'} strokeWidth="2.5" strokeLinecap="round" />
                <circle cx={head[0] + 6} cy={head[1] + 1} r="1.6" fill="#1e293b" />
                <path d={`M${pt(add(head, [4, 6]))} h6`} stroke="#7f1d1d" strokeWidth="1.8" strokeLinecap="round" />
                {/* front arm, over the body, hands on the rope */}
                <path d={`M${pt(shoulder)} L${pt(elbow)} L${pt(hands)}`} stroke={skin} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d={`M${pt(add(shoulder, [-1, -1]))} L${pt(add(shoulder, rot([9, 4], lean)))}`} stroke={t.hex} strokeWidth="10" strokeLinecap="round" />
                <circle cx={hands[0]} cy={hands[1]} r="4.5" fill={skin} />
            </g>
        </g>
    );
}

/** The field (2026-12-03, the user's picture): a plain night background, a floor, a flag on the halfway line, and both
 *  teams on the rope — the rope, its gold marker and the players slide towards the team ahead. */
function Field({ view, pulling, over }) {
    const lead = Math.max(-1, Math.min(1, (view.pulls[1] - view.pulls[0]) / (view.need || 1)));
    const pos = view.winner != null ? (view.winner === 0 ? -1 : 1) : lead;
    const pullers = (k) => view.teams[k].members.slice(0, 5);
    const tiltOf = (k) => { const t = pulling === k ? -9 : pulling === 1 - k ? 7 : 0; return k === 0 ? t : -t; };
    const anim = over ? 'none' : pulling === 0 ? 'tug-heave-l 1.2s ease-in-out both' : pulling === 1 ? 'tug-heave-r 1.2s ease-in-out both' : 'tug-sway 1.5s ease-in-out infinite';
    const initial = (i) => (view.seats[i]?.name || '?').trim().slice(0, 1).toUpperCase();
    return (
        <svg viewBox="0 0 800 240" className="block h-auto w-full select-none" role="img" data-tug-rope data-tug-shift={pos}
            aria-label={`Rope: ${view.teams[0].name} ${view.pulls[0]}, ${view.teams[1].name} ${view.pulls[1]}`}>
            <defs>
                <linearGradient id="tug-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#050816" /><stop offset="1" stopColor="#111a3f" /></linearGradient>
                <linearGradient id="tug-turf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14532d" /><stop offset="1" stopColor="#052e16" /></linearGradient>
                <linearGradient id="tug-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e0f2fe" stopOpacity=".22" /><stop offset="1" stopColor="#e0f2fe" stopOpacity="0" /></linearGradient>
                <radialGradient id="tug-glow-0" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor={TEAM[0].hex} stopOpacity=".45" /><stop offset="1" stopColor={TEAM[0].hex} stopOpacity="0" /></radialGradient>
                <radialGradient id="tug-glow-1" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor={TEAM[1].hex} stopOpacity=".45" /><stop offset="1" stopColor={TEAM[1].hex} stopOpacity="0" /></radialGradient>
                <linearGradient id="tug-led" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={TEAM[0].hex} /><stop offset=".45" stopColor="#7c3aed" /><stop offset=".55" stopColor="#7c3aed" /><stop offset="1" stopColor={TEAM[1].hex} /></linearGradient>
                <linearGradient id="tug-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#d97706" /></linearGradient>
                <pattern id="tug-twist" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="10" height="10" fill="#e3b778" /><rect width="4" height="10" fill="#a8742f" /></pattern>
            </defs>
            {/* A floodlit arena at night (2026-12-04, the user: "adult design"): light towers and their beams, the stands
                and the crowd in silhouette, a mown pitch with white lines. */}
            <rect width="800" height="240" fill="url(#tug-sky)" />
            <ellipse cx="400" cy={FLOOR - 60} rx="420" ry="90" fill="#4338ca" opacity=".18" />
            {Array.from({ length: 46 }, (_, i) => {
                const x = (i * 173.3) % 800; const y = 6 + ((i * 47.7) % 92);
                return <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 1.2 : 0.7} fill="#fff" opacity={i % 3 === 0 ? 0.8 : 0.45} style={i % 4 === 0 ? { animation: `tug-flash ${3 + (i % 5)}s ease-in-out ${i * 0.3}s infinite` } : undefined} />;
            })}
            {[[70, 1], [730, -1]].map(([x, d]) => (
                <g key={x}>
                    <path d={`M${x} 22 L${x + d * 330} ${FLOOR} L${x + d * 120} ${FLOOR} Z`} fill="url(#tug-beam)" />
                    <rect x={x - 1.5} y="22" width="3" height="96" fill="#1e293b" />
                    <rect x={x - 16} y="12" width="32" height="12" rx="2" fill="#1e293b" />
                    {[-11, -4, 3, 10].map((o) => <circle key={o} cx={x + o} cy="18" r="2.6" fill="#f8fafc" />)}
                </g>
            ))}
            {/* The stands */}
            <path d={`M0 ${FLOOR - 70} L800 ${FLOOR - 70} L800 ${FLOOR - 6} L0 ${FLOOR - 6} Z`} fill="#0b1230" />
            {[0, 1, 2].map((r) => (
                <g key={r}>
                    {Array.from({ length: 56 }, (_, i) => {
                        const x = 7 + i * 14.3 + (r % 2) * 7; const y = FLOOR - 58 + r * 17;
                        const fan = x < 400 ? ['#4c1d2e', '#5b1f2f', '#3f1a33'] : ['#1e2a66', '#1d3a7a', '#1b2550'];
                        return <g key={i} fill={fan[(i + r) % 3]}><circle cx={x} cy={y} r="4.2" /><rect x={x - 5} y={y + 3.5} width="10" height="9" rx="4" /></g>;
                    })}
                </g>
            ))}
            {/* Fans waving their team's flags */}
            {[60, 150, 250, 330, 470, 560, 650, 745].map((x, i) => {
                const k = x < 400 ? 0 : 1;
                return (
                    <g key={x} style={{ transformOrigin: `${x}px ${FLOOR - 48}px`, animation: `tug-wave ${1.1 + (i % 3) * 0.25}s ease-in-out ${i * 0.17}s infinite alternate` }}>
                        <rect x={x - 0.7} y={FLOOR - 78} width="1.4" height="30" fill="#cbd5e1" />
                        <path d={`M${x + 0.7} ${FLOOR - 78} q9 -3 18 1 v11 q-9 -4 -18 -1 Z`} fill={TEAM[k].hex} />
                    </g>
                );
            })}
            {[[96, 132], [238, 150], [352, 141], [470, 157], [588, 136], [702, 149]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.3" fill="#fef9c3" opacity=".8" style={{ animation: `tug-flash ${2.4 + i * 0.7}s ease-in-out ${i * 0.5}s infinite` }} />)}
            <rect y={FLOOR - 10} width="800" height="8" fill="url(#tug-led)" opacity=".85" />
            <rect y={FLOOR - 10} width="800" height="1" fill="#fff" opacity=".35" />
            {/* The pitch */}
            <rect y={FLOOR - 2} width="800" height={242 - FLOOR} fill="url(#tug-turf)" />
            {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 100} y={FLOOR - 2} width="50" height={242 - FLOOR} fill="#fff" opacity=".035" />)}
            <rect y={FLOOR + 2} width="800" height="1.5" fill="#fff" opacity=".4" />
            <rect x="398.5" y="40" width="3" height={FLOOR - 38} rx="1.5" fill="#e5c07b" />
            <path d="M401.5 41 L432 51 L401.5 61 Z" fill="url(#tug-gold)" />
            <rect x="398.5" y={FLOOR + 5} width="3" height="16" rx="1.5" fill="#fff" opacity=".7" />
            {/* Everything on the rope moves together: it rests where the lead puts it, and sways or heaves about that. */}
            <g style={{ transform: `translateX(${pos * 120}px)`, transition: 'transform 1s cubic-bezier(.25,1.25,.45,1)' }}>
                <g style={{ animation: anim }} data-tug-strip>
                    {/* Each team stands on its own red or blue mark, which moves with them as the rope does (2026-12-04, the user). */}
                    {[0, 1].map((k) => {
                        const n = Math.max(1, pullers(k).length);
                        const front = k === 0 ? 334 : 466; const back = k === 0 ? 334 - (n - 1) * 52 : 466 + (n - 1) * 52;
                        const x0 = Math.min(front, back) - 34; const w = Math.abs(front - back) + 68;
                        return (
                            <g key={k}>
                                <ellipse cx={x0 + w / 2} cy={FLOOR + 4} rx={w / 2 + 30} ry="12" fill={`url(#tug-glow-${k})`} />
                                <rect x={x0} y={FLOOR - 1} width={w} height="9" rx="4.5" fill={TEAM[k].hex} opacity=".55" />
                                <rect x={x0} y={FLOOR - 1} width={w} height="2" rx="1" fill="#fff" opacity=".45" />
                            </g>
                        );
                    })}
                    <rect x="90" y={ROPE_Y - 3.5} width="620" height="8" rx="4" fill="url(#tug-twist)" stroke="#7c4a1e" strokeWidth="1" />
                    {pullers(0).map((i, n) => <Puller key={`r${i}`} x={334 - n * 52} team={0} n={n} flip={false} tilt={tiltOf(0)} letter={initial(i)} you={view.you === i} />)}
                    {pullers(1).map((i, n) => <Puller key={`b${i}`} x={466 + n * 52} team={1} n={n + 2} flip tilt={tiltOf(1)} letter={initial(i)} you={view.you === i} />)}
                    <rect x="389" y={ROPE_Y - 13} width="22" height="28" rx="7" fill="url(#tug-gold)" stroke="#fff" strokeWidth="2" />
                    <rect x="393" y={ROPE_Y - 9} width="6" height="12" rx="3" fill="#fff" opacity=".35" />
                </g>
            </g>
        </svg>
    );
}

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

export default function TugOfWarTable({ view, onAction, busy, result = null, onAgain = null, againBusy = false, back = '/games?mode=group' }) {
    const { left, share } = usePhaseClock(view);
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
    // A keyboard's players can type at once; on a touch screen the number pad is there, so its keyboard stays down.
    useEffect(() => { if (view.phase === 'answer' && window.matchMedia?.('(pointer: fine)').matches) input.current?.focus({ preventScroll: true }); }, [sumKey, view.phase]);

    const open = view.canAnswer && !busy && lockedMs <= 0;
    // Typing only (no number pad): the box takes the keyboard again as soon as it opens — after a wrong try's lock too.
    useEffect(() => { if (open && window.matchMedia?.('(pointer: fine)').matches) input.current?.focus({ preventScroll: true }); }, [open]);
    const send = () => {
        const value = typed.trim();
        if (!open || sending.current || value === '') return;
        sending.current = true;
        const number = view.number;
        Promise.resolve(onAction({ type: 'answer', value }))
            .then((next) => {
                // Still the same sum after a try: it was wrong (a right one closes the sum for everyone).
                const v = next?.game?.view || null;
                if (v && v.number === number && v.phase === 'answer') { setWrong((n) => n + 1); setTyped(''); tugAudio.wrong(); }
            })
            .catch(() => {})
            .finally(() => { sending.current = false; });
    };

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
                    <div className={`mt-2 flex flex-wrap gap-1 ${k === 1 ? 'justify-end' : ''}`} aria-hidden>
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

    return (
        <div className="-mx-4 -mb-10 text-white sidebar:-mx-8" data-tug-of-war>
            <style>{`
                @keyframes tug-shake { 20%, 60% { transform: translateX(-6px) } 40%, 80% { transform: translateX(6px) } }
                @keyframes tug-shout { from { transform: scale(.3) rotate(-6deg); opacity: 0 } to { transform: scale(1) rotate(-3deg); opacity: 1 } }
                @keyframes tug-pop { from { transform: scale(.85); opacity: 0 } to { transform: scale(1); opacity: 1 } }
                @keyframes tug-wave { from { transform: rotate(-12deg) } to { transform: rotate(10deg) } }
                @keyframes tug-flash { 0%, 80%, 100% { opacity: 0 } 85% { opacity: .9 } }
                @keyframes tug-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-1.5px) } }
                /* The pullers: back and forth all the time; a hard heave to the side that has just pulled. */
                @keyframes tug-sway { 0%, 100% { transform: translateX(-5px) } 50% { transform: translateX(5px) } }
                @keyframes tug-heave-l { 0% { transform: translateX(0) } 14% { transform: translateX(9px) } 48% { transform: translateX(-22px) } 70% { transform: translateX(6px) } 100% { transform: translateX(0) } }
                @keyframes tug-heave-r { 0% { transform: translateX(0) } 14% { transform: translateX(-9px) } 48% { transform: translateX(22px) } 70% { transform: translateX(-6px) } 100% { transform: translateX(0) } }
                @media (prefers-reduced-motion: reduce) { [data-tug-of-war] svg * { animation: none !important } }
            `}</style>

            {/* Edge to edge, the whole screen under the Back row (2026-12-04, the user: "a small card — make it cover left, right
                and the entire part"): the field grows to fill whatever height is left. */}
            <div className="flex min-h-[calc(100dvh-13.5rem)] flex-col overflow-hidden sm:min-h-[calc(100dvh-7.5rem)] border-t border-white/10 bg-[#070b1f] sidebar:min-h-[calc(100dvh-5rem)]" data-tug-stage>
                {/* The bar: leave, which sum this is, sound, the rules, the players. */}
                <div className="flex items-center gap-2 border-b border-white/[.06] px-3 py-2.5 sm:px-4">
                    {playing ? (
                        <button type="button" onClick={() => setSheet('quit')} aria-label="Quit match" data-tug-quit className="flex h-10 items-center gap-1.5 rounded-xl bg-white/[.06] px-3 text-sm font-bold text-white/80 ring-1 ring-white/10 hover:bg-rose-500/15 hover:text-rose-200 hover:ring-rose-400/40"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Quit</span></button>
                    ) : <span className="hidden h-10 px-1 text-xs leading-10 font-bold tracking-wider text-white/45 uppercase sm:inline">{over ? 'Full time' : 'Watching'}</span>}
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
                <div className="relative grid grid-cols-2 gap-px bg-white/[.06]">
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
                <div className="flex justify-center border-t border-white/[.06] px-3 pt-3 pb-2 sm:pt-4">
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
                                <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-stretch gap-2" key={wrong} style={wrong ? { animation: 'tug-shake .35s' } : undefined}>
                                    <input ref={input} value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^0-9-]/g, '').slice(0, 7))} inputMode="numeric" autoComplete="off" disabled={!open} aria-label="Your answer"
                                        placeholder={lockedMs > 0 ? `Wait ${Math.ceil(lockedMs / 1000)}…` : view.phase === 'answer' ? 'Your answer' : '…'} data-tug-input
                                        className={`h-11 w-full min-w-0 rounded-xl bg-[#0b1129] px-3 text-center text-2xl font-black text-white tabular-nums outline-none ring-2 placeholder:text-sm placeholder:font-semibold placeholder:text-white/35 focus:ring-sky-300 disabled:opacity-60 ${lockedMs > 0 ? 'ring-rose-400/70' : 'ring-white/15'}`} />
                                    <button type="submit" disabled={!open || typed === ''} data-tug-pull
                                        className="h-11 shrink-0 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 px-4 text-sm font-black tracking-wider text-white uppercase shadow-[0_6px_16px_-6px_rgba(56,189,248,.7)] hover:brightness-110 active:translate-y-0.5 disabled:opacity-40 disabled:shadow-none">Pull</button>
                                </form>
                                <p className={`mt-1.5 min-h-4 text-[11px] font-semibold ${lockedMs > 0 ? 'text-rose-300' : 'text-white/45'}`} role="status">
                                    {lockedMs > 0 ? `Not quite — try again in ${Math.ceil(lockedMs / 1000)}…` : ''}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* The field, and the shout when the rope moves. */}
                {/* The whole field, never cropped; any height left over is the night sky above it. */}
                <div className="relative flex flex-1 flex-col justify-end bg-[#050816]">
                    <Field view={view} pulling={pullingTeam} over={over} />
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
        </div>
    );
}
