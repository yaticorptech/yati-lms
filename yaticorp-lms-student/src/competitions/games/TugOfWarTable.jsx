import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Delete, Info, Loader2, LogOut, Music, RotateCcw, Users, Volume2, VolumeX, X } from 'lucide-react';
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
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const SKIN = ['#fde4cf', '#f1c8a4', '#e0a878', '#c98f5f', '#a8703f'];
const HAIR = ['#1f2937', '#422006', '#111827', '#78350f', '#0f172a'];
// The crowd: rows of heads in the stand, Red's fans on the left, Blue's on the right, a few neutrals among them.
const CROWD = Array.from({ length: 6 }, (_, row) => Array.from({ length: 58 }, (_, n) => {
    const x = 8 + n * 13.6 + (row % 2) * 6.8;
    const pick = (n * 7 + row * 13) % 9;
    const fill = pick < 2 ? '#e2e8f0' : pick === 2 ? '#fbbf24' : x < 400 ? (pick % 2 ? '#f87171' : '#b91c1c') : (pick % 2 ? '#60a5fa' : '#1d4ed8');
    return { x, y: 62 + row * 14, fill, key: `${row}-${n}`, bob: (n + row) % 3 };
})).flat();

/** One puller, drawn facing right (the right-hand team mirrors it): feet dug in, leaning back on the rope. */
function Puller({ x, team, n, flip, lean }) {
    const t = TEAM[team];
    return (
        <g transform={`translate(${x} 0) ${flip ? 'scale(-1 1)' : ''}`}>
            <g style={{ transform: `rotate(${lean}deg)`, transformBox: 'fill-box', transformOrigin: '50% 100%', transition: 'transform .45s cubic-bezier(.3,1.4,.5,1)' }}>
                <ellipse cx="-2" cy="232" rx="26" ry="4" fill="#000" opacity=".28" />
                <path d="M-4 184 L-20 228 M4 184 L16 228" stroke="#1e293b" strokeWidth="11" strokeLinecap="round" fill="none" />
                <path d="M-29 229 h15 M9 229 h15" stroke="#f8fafc" strokeWidth="7" strokeLinecap="round" />
                <rect x="-15" y="132" width="30" height="58" rx="13" fill={t.hex} stroke={t.deep} strokeWidth="3" />
                <path d="M-15 172 h30" stroke={t.deep} strokeWidth="3" opacity=".6" />
                <path d="M6 150 L40 164" stroke={SKIN[n % 5]} strokeWidth="9" strokeLinecap="round" />
                <path d="M-2 156 L34 168" stroke={SKIN[n % 5]} strokeWidth="9" strokeLinecap="round" />
                <circle cx="0" cy="114" r="18" fill={SKIN[n % 5]} stroke={t.deep} strokeWidth="3" />
                <path d="M-17 110 a17 17 0 0 1 32 -8 q-14 -4 -32 8 Z" fill={HAIR[n % 5]} />
                <circle cx="8" cy="116" r="2.4" fill="#1e293b" />
                <path d="M5 124 q5 2 9 -1" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" fill="none" />
            </g>
        </g>
    );
}

/** The field: a floodlit pitch, the crowd, a line for each team, and the rope with both teams on it. */
function Field({ view, pulling, over }) {
    const lead = Math.max(-1, Math.min(1, (view.pulls[1] - view.pulls[0]) / (view.need || 1)));
    const pos = view.winner != null ? (view.winner === 0 ? -1 : 1) : lead;
    const count = (k) => Math.min(5, Math.max(1, view.teams[k].members.length));
    const leanOf = (k) => (pulling === k ? -24 : pulling === 1 - k ? 5 : -12);
    const anim = over ? 'none' : pulling === 0 ? 'tug-heave-l 1.2s ease-in-out both' : pulling === 1 ? 'tug-heave-r 1.2s ease-in-out both' : 'tug-sway 1.5s ease-in-out infinite';
    return (
        <svg viewBox="0 0 800 280" className="block h-auto w-full select-none" role="img" data-tug-rope data-tug-shift={pos}
            aria-label={`Rope: ${view.teams[0].name} ${view.pulls[0]}, ${view.teams[1].name} ${view.pulls[1]}`}>
            <defs>
                <linearGradient id="tug-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#020617" /><stop offset="1" stopColor="#1e1b4b" /></linearGradient>
                <linearGradient id="tug-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".42" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
                <radialGradient id="tug-spot" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
                <pattern id="tug-twist" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="14" height="14" fill="#e0b06a" /><rect width="7" height="14" fill="#a8742f" /></pattern>
            </defs>
            <rect width="800" height="280" fill="url(#tug-sky)" />
            {/* Floodlights and their beams. */}
            {[110, 310, 490, 690].map((x) => (
                <g key={x}>
                    <path d={`M${x - 16} 20 L${x + 16} 20 L${x + 120} 200 L${x - 120} 200 Z`} fill="url(#tug-beam)" opacity=".5" />
                    <rect x={x - 22} y="10" width="44" height="12" rx="4" fill="#0f172a" stroke="#475569" />
                    {[-14, 0, 14].map((d) => <circle key={d} cx={x + d} cy="16" r="4" fill="#fef9c3" />)}
                </g>
            ))}
            {/* The stand and its crowd. */}
            <path d="M0 52 H800 V150 H0 Z" fill="#0f172a" />
            {CROWD.map((c) => <circle key={c.key} cx={c.x} cy={c.y} r="4.6" fill={c.fill} style={over ? undefined : { animation: `tug-bob ${1 + c.bob * 0.25}s ease-in-out ${c.bob * 0.2}s infinite` }} />)}
            <rect y="52" width="800" height="98" fill="#020617" opacity=".35" />
            {/* The boards along the pitch: each team's half in its colour. */}
            <rect y="148" width="400" height="18" fill={TEAM[0].deep} /><rect x="400" y="148" width="400" height="18" fill={TEAM[1].deep} />
            <g fontSize="10" fontWeight="900" fill="#fff" opacity=".85" textAnchor="middle" style={{ letterSpacing: 3 }}>
                <text x="200" y="161">{view.teams[0].name.toUpperCase().slice(0, 22)}</text><text x="600" y="161">{view.teams[1].name.toUpperCase().slice(0, 22)}</text>
            </g>
            {/* The pitch, mown in stripes. */}
            {Array.from({ length: 10 }, (_, n) => <rect key={n} x={n * 80} y="166" width="80" height="114" fill={n % 2 ? '#15803d' : '#16a34a'} />)}
            <rect y="166" width="800" height="114" fill="#052e16" opacity=".28" />
            <ellipse cx="400" cy="226" rx="330" ry="52" fill="url(#tug-spot)" />
            <rect x="398" y="166" width="4" height="114" fill="#fff" opacity=".55" />
            {/* Each team's winning line: drag the flag over it. */}
            {[[280, 0], [520, 1]].map(([x, k]) => (
                <g key={k}>
                    <rect x={x - 10} y="170" width="20" height="106" fill={TEAM[k].hex} opacity=".25" />
                    <rect x={x - 3} y="170" width="6" height="106" rx="3" fill={TEAM[k].hex} stroke="#fff" strokeWidth="1.2" />
                    <text x={x + (k === 0 ? -16 : 16)} y="274" textAnchor={k === 0 ? 'end' : 'start'} fontSize="10" fontWeight="900" fill="#fff" opacity=".8" style={{ letterSpacing: 1 }}>{k === 0 ? 'RED LINE' : 'BLUE LINE'}</text>
                </g>
            ))}
            {/* Everything on the rope moves together: it rests where the lead puts it, and sways or heaves about that. */}
            <g style={{ transform: `translateX(${pos * 120}px)`, transition: 'transform 1s cubic-bezier(.25,1.25,.45,1)' }}>
                <g style={{ animation: anim }} data-tug-strip>
                    <rect x="40" y="161" width="720" height="11" rx="5.5" fill="url(#tug-twist)" stroke="#6b4416" strokeWidth="1.5" />
                    {Array.from({ length: count(0) }, (_, i) => <Puller key={`r${i}`} x={318 - i * 46} team={0} n={i} flip={false} lean={leanOf(0)} />)}
                    {Array.from({ length: count(1) }, (_, i) => <Puller key={`b${i}`} x={482 + i * 46} team={1} n={i + 2} flip lean={leanOf(1)} />)}
                    <path d="M400 166 V112" stroke="#fef3c7" strokeWidth="5" strokeLinecap="round" />
                    <path d="M402 112 L442 126 L402 142 Z" fill="#facc15" stroke="#a16207" strokeWidth="2.5" strokeLinejoin="round" />
                    <circle cx="400" cy="166.5" r="8" fill="#facc15" stroke="#a16207" strokeWidth="2.5" />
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
    const press = (k) => { if (open) setTyped((t) => (t.length >= 7 ? t : t + k)); };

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
    const iconBtn = 'relative flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-amber-300 outline-none';

    /** A team's half of the scoreboard: crest, name, players, the pulls it still needs, and its score. */
    const half = (k) => {
        const list = members(k);
        const lit = pullingTeam === k;
        return (
            <div className={`relative flex min-w-0 items-center gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-4 sm:py-3 ${k === 1 ? 'flex-row-reverse text-right' : ''}`} data-tug-team={k}
                style={{ background: `linear-gradient(${k === 0 ? 100 : 260}deg, ${TEAM[k].hex} 0%, ${TEAM[k].deep} 75%)`, boxShadow: lit ? `inset 0 0 0 3px #fde68a, 0 0 28px ${TEAM[k].glow}` : 'inset 0 1px 0 rgba(255,255,255,.25)', transition: 'box-shadow .3s' }}>
                <Crest team={k} className="hidden h-12 w-12 sm:block md:h-14 md:w-14" />
                <div className="min-w-0 flex-1">
                    <p className={`flex items-center gap-1.5 ${k === 1 ? 'flex-row-reverse' : ''}`}>
                        <span className="truncate text-xs font-black tracking-wide uppercase sm:text-base">{view.teams[k].name}</span>
                        {mine === k && <span className="shrink-0 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] leading-none font-black text-amber-950 sm:text-[10px]">YOU</span>}
                    </p>
                    <div className={`mt-1.5 hidden items-center -space-x-1.5 sm:flex ${k === 1 ? 'flex-row-reverse space-x-reverse' : ''}`}>
                        {list.slice(0, 5).map((i) => <Face key={i} src={view.avatars?.[i]} name={view.seats[i].name} team={k} dim={view.out.includes(i)} className="h-7 w-7 text-[11px]" />)}
                        {list.length > 5 && <span className="flex h-7 items-center rounded-full bg-black/40 px-2 text-[11px] font-black">+{list.length - 5}</span>}
                    </div>
                    {/* A light for every pull the team needs to win. */}
                    <div className={`mt-1.5 flex flex-wrap gap-1 ${k === 1 ? 'justify-end' : ''}`} aria-hidden>
                        {Array.from({ length: view.need || 0 }, (_, n) => <span key={n} className="h-1.5 w-3 rounded-full sm:w-4" style={{ background: n < view.teams[k].pulls ? '#fde68a' : 'rgba(0,0,0,.35)' }} />)}
                    </div>
                </div>
                <span className="shrink-0 text-4xl leading-none font-black tabular-nums drop-shadow-[0_3px_0_rgba(0,0,0,.35)] sm:text-6xl" data-tug-score={k}>{view.teams[k].pulls}</span>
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
        <div className="mx-auto w-full max-w-5xl text-white" data-tug-of-war>
            <style>{`
                @keyframes tug-shake { 20%, 60% { transform: translateX(-6px) } 40%, 80% { transform: translateX(6px) } }
                @keyframes tug-shout { from { transform: scale(.3) rotate(-6deg); opacity: 0 } to { transform: scale(1) rotate(-3deg); opacity: 1 } }
                @keyframes tug-pop { from { transform: scale(.85); opacity: 0 } to { transform: scale(1); opacity: 1 } }
                @keyframes tug-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-1.5px) } }
                /* The pullers: back and forth all the time; a hard heave to the side that has just pulled. */
                @keyframes tug-sway { 0%, 100% { transform: translateX(-5px) } 50% { transform: translateX(5px) } }
                @keyframes tug-heave-l { 0% { transform: translateX(0) } 14% { transform: translateX(9px) } 48% { transform: translateX(-22px) } 70% { transform: translateX(6px) } 100% { transform: translateX(0) } }
                @keyframes tug-heave-r { 0% { transform: translateX(0) } 14% { transform: translateX(-9px) } 48% { transform: translateX(22px) } 70% { transform: translateX(-6px) } 100% { transform: translateX(0) } }
                @media (prefers-reduced-motion: reduce) { [data-tug-of-war] svg * { animation: none !important } }
            `}</style>

            <div className="overflow-hidden rounded-3xl bg-[#070b1f] shadow-[0_40px_90px_-30px_rgba(0,0,0,.9)] ring-1 ring-white/10" data-tug-stage>
                {/* The bar: leave, which sum this is, sound, the rules, the players. */}
                <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
                    {playing ? (
                        <button type="button" onClick={() => setSheet('quit')} aria-label="Quit match" data-tug-quit className="flex h-10 items-center gap-1.5 rounded-full bg-rose-500/15 px-3 text-sm font-black text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/25"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Quit</span></button>
                    ) : <span className="h-10 px-1 text-xs leading-10 font-bold text-white/50">{over ? 'Full time' : 'Watching'}</span>}
                    <button type="button" disabled={!over} onClick={() => setResultClosed(false)} data-tug-results
                        className={`mx-auto rounded-full px-4 py-2 text-xs font-black tracking-[0.18em] uppercase ring-1 sm:text-sm ${over ? 'bg-amber-300 text-amber-950 ring-amber-200' : view.sudden ? 'bg-rose-500/20 text-rose-100 ring-rose-400/50' : 'bg-white/5 text-white/85 ring-white/15'} disabled:cursor-default`}>
                        {over ? 'See results' : view.sudden ? 'Sudden death' : `Sum ${Math.max(1, Math.min(view.number, view.total))} / ${view.total}`}
                    </button>
                    <button type="button" onClick={() => setMusic(music > 0 ? 0 : 0.6)} aria-label={`Music: ${music > 0 ? 'on' : 'off'}`} aria-pressed={music > 0} className={`${iconBtn} ${music > 0 ? '' : 'opacity-45'}`}><Music className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setSfx(sfx > 0 ? 0 : 0.8)} aria-label={`Sound effects: ${sfx > 0 ? 'on' : 'off'}`} aria-pressed={sfx > 0} className={`${iconBtn} ${sfx > 0 ? '' : 'opacity-45'}`}>{sfx > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
                    <button type="button" onClick={() => setSheet('info')} aria-label="Match info" data-tug-info className={iconBtn}><Info className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setSheet('players')} aria-label="Players" data-tug-players className={iconBtn}><Users className="h-4 w-4" /></button>
                </div>

                {/* The scoreboard: Red's half, Blue's half, and the clock where they meet. */}
                <div className="relative grid grid-cols-2">
                    {half(0)}{half(1)}
                    <span className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-[#070b1f] text-center shadow-[0_0_0_4px_#070b1f,0_8px_20px_rgba(0,0,0,.6)] sm:h-24 sm:w-24" role="timer" aria-label={`${secondsLeft} seconds left`} data-tug-clock>
                        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
                            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="6" />
                            <circle cx="50" cy="50" r={R} fill="none" stroke={urgent ? '#fb7185' : '#fbbf24'} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, ringShare)))} />
                        </svg>
                        <span className={`relative text-2xl leading-none font-black tabular-nums sm:text-4xl ${urgent ? 'animate-pulse text-rose-300' : ''}`}>{over || reveal ? 0 : secondsLeft}</span>
                        <span className="relative hidden text-[9px] font-bold text-white/60 uppercase sm:block">{over ? 'Full time' : view.phase === 'ready' ? 'Starting' : 'Seconds'}</span>
                    </span>
                </div>

                {/* What each team is doing with this sum. */}
                <div className="grid grid-cols-2 gap-px bg-white/10 text-[11px] font-bold sm:text-sm">
                    {[0, 1].map((k) => {
                        const [kind, words] = lineOf(k);
                        return (
                            <p key={k} className={`flex min-h-9 items-center gap-1.5 bg-[#0b1230] px-3 py-1.5 ${k === 0 ? 'pr-9 sm:pr-14' : 'flex-row-reverse pl-9 text-right sm:pl-14'}`} role="status" data-tug-answer={k} data-tug-state={state(k)}>
                                {kind === 'ok' ? <Check className="h-4 w-4 shrink-0 text-emerald-300" /> : kind === 'no' ? null : <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-white/25 border-t-white" />}
                                <span className={`min-w-0 truncate ${kind === 'ok' ? 'font-black text-emerald-300' : kind === 'try' ? 'text-amber-200' : 'text-white/75'}`}>{words}</span>
                            </p>
                        );
                    })}
                </div>

                {/* The field, and the shout when the rope moves. */}
                <div className="relative">
                    <Field view={view} pulling={pullingTeam} over={over} />
                    {shout && shoutTeam != null && (
                        <span key={`${view.number}-${over}`} className="pointer-events-none absolute inset-x-0 top-[6%] text-center text-2xl font-black tracking-wide uppercase italic sm:text-5xl"
                            style={{ color: '#fff', WebkitTextStroke: `1.5px ${TEAM[shoutTeam].deep}`, textShadow: `0 3px 0 ${TEAM[shoutTeam].deep}, 0 0 24px ${TEAM[shoutTeam].glow}`, animation: 'tug-shout .7s cubic-bezier(.2,1.5,.4,1) both' }}>{shout}</span>
                    )}
                </div>

                {/* The sum, and where to answer it. */}
                <div className={`grid gap-3 p-3 sm:p-4 ${playing ? 'md:grid-cols-[1.15fr_1fr]' : ''}`}>
                    <div className="relative flex min-h-28 flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#16205a] to-[#0b1230] px-3 py-4 text-center ring-1 ring-white/15" data-tug-sum>
                        {/* The sum's time, running out along the top. */}
                        {!over && view.phase === 'answer' && <span aria-hidden className={`absolute top-0 left-0 h-1.5 ${urgent ? 'bg-rose-400' : 'bg-amber-300'}`} style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, transition: 'width .1s linear' }} />}
                        {over ? (
                            <>
                                <p className="text-[11px] font-black tracking-[0.3em] text-amber-300 uppercase">Final score</p>
                                <p className="mt-1 text-5xl font-black tabular-nums"><span style={{ color: TEAM[0].tint }}>{view.pulls[0]}</span><span className="mx-2 text-white/40">:</span><span style={{ color: TEAM[1].tint }}>{view.pulls[1]}</span></p>
                            </>
                        ) : view.phase === 'ready' ? (
                            <>
                                <p className="text-[11px] font-black tracking-[0.3em] text-amber-300 uppercase">Get ready</p>
                                <p className="mt-1 text-2xl font-black sm:text-3xl">{mine != null ? <>You pull for <span style={{ color: TEAM[mine].tint }}>{view.teams[mine].name}</span></> : 'Two teams, one rope'}</p>
                            </>
                        ) : (
                            <>
                                <p className="text-[11px] font-black tracking-[0.3em] text-amber-300 uppercase">{reveal ? 'The answer' : view.sudden ? 'Next pull wins' : 'Solve it first'}</p>
                                <p key={sumKey} className="mt-1 text-5xl leading-tight font-black tracking-wide tabular-nums sm:text-6xl" style={{ animation: 'tug-pop .25s ease-out both' }}>{view.sum} = {reveal ? <span className="text-emerald-300">{view.answer}</span> : <span className="text-amber-400">?</span>}</p>
                            </>
                        )}
                    </div>

                    {playing && (
                        <div data-tug-phone>
                            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-stretch gap-2" key={wrong} style={wrong ? { animation: 'tug-shake .35s' } : undefined}>
                                <input ref={input} value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^0-9-]/g, '').slice(0, 7))} inputMode="numeric" autoComplete="off" disabled={!open} aria-label="Your answer"
                                    placeholder={lockedMs > 0 ? `Wait ${Math.ceil(lockedMs / 1000)}…` : view.phase === 'answer' ? 'Your answer' : '…'} data-tug-input
                                    className={`min-h-14 w-full min-w-0 rounded-2xl bg-white px-3 text-center text-3xl font-black text-slate-900 tabular-nums outline-none ring-2 placeholder:text-base placeholder:font-semibold focus:ring-4 disabled:opacity-60 ${lockedMs > 0 ? 'ring-rose-400' : 'ring-amber-300'}`} />
                                <button type="submit" disabled={!open || typed === ''} data-tug-pull
                                    className="min-h-14 shrink-0 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 text-xl font-black text-amber-950 shadow-[0_5px_0_#92400e] active:translate-y-0.5 active:shadow-[0_2px_0_#92400e] disabled:opacity-50">PULL!</button>
                            </form>
                            <p className={`mt-1.5 min-h-4 text-center text-xs font-bold ${lockedMs > 0 ? 'text-rose-200' : 'text-white/50'}`} role="status">{lockedMs > 0 ? `Not quite — try again in ${Math.ceil(lockedMs / 1000)}…` : view.phase === 'answer' ? 'First right answer pulls the rope' : ''}</p>
                            <div className="mt-1.5 grid grid-cols-6 gap-1.5" data-tug-pad>
                                {KEYS.map((key) => <button key={key} type="button" onClick={() => press(key)} disabled={!open} className="min-h-11 rounded-xl bg-white/10 text-xl font-black ring-1 ring-white/10 hover:bg-white/20 active:bg-white/30 disabled:opacity-40">{key}</button>)}
                                <button type="button" onClick={() => setTyped((t) => t.slice(0, -1))} disabled={!open} aria-label="Delete" className="col-span-2 flex min-h-11 items-center justify-center rounded-xl bg-white/5 ring-1 ring-white/10 hover:bg-white/15 active:bg-white/25 disabled:opacity-40"><Delete className="h-5 w-5" /></button>
                            </div>
                        </div>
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
                <div className="fixed inset-0 z-[150] flex items-start justify-center overflow-y-auto bg-[#030716]/85 p-3 backdrop-blur-sm sm:items-center sm:p-6" data-tug-result>
                    <Panel team={view.winner} className="relative w-full max-w-2xl p-4 text-center sm:p-6">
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
