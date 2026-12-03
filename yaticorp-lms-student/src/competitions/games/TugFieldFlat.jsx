/**
 * Tug of War's field drawn flat (2026-12-01): what shows where a device cannot draw the 3D stadium (TugArena3D.jsx).
 * A night pitch, a line for each team, and the rope with both teams on it, sliding towards whoever is ahead.
 */
const DEEP = ['#b91c1c', '#1d4ed8'];

/** One puller, drawn facing right (the left team mirrors it): feet dug in, leaning back on the rope. */
function Puller({ x, colour, deep, skin, flip, lean }) {
    return (
        <g transform={`translate(${x} 0) ${flip ? 'scale(-1 1)' : ''}`}>
            <g transform={`rotate(${lean} 0 196)`} style={{ transition: 'transform .45s cubic-bezier(.3,1.4,.5,1)' }}>
                {/* legs, braced */}
                <path d="M-4 150 L-20 196 M4 150 L16 196" stroke={deep} strokeWidth="11" strokeLinecap="round" fill="none" />
                <path d="M-28 196 h14 M10 196 h14" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
                {/* body */}
                <rect x="-15" y="98" width="30" height="58" rx="13" fill={colour} stroke={deep} strokeWidth="3" />
                {/* arms to the rope */}
                <path d="M6 116 L40 132" stroke={skin} strokeWidth="9" strokeLinecap="round" />
                <path d="M-2 122 L34 136" stroke={skin} strokeWidth="9" strokeLinecap="round" />
                {/* head, headband */}
                <circle cx="0" cy="80" r="18" fill={skin} stroke={deep} strokeWidth="3" />
                <path d="M-17 74 h34" stroke={colour} strokeWidth="6" strokeLinecap="round" />
                <circle cx="7" cy="82" r="2.4" fill="#1e293b" />
                <path d="M4 90 q5 2 9 -1" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" fill="none" />
            </g>
        </g>
    );
}

/** The field: sky, grass, a line for each team to drag the flag over, and the rope with both teams on it. */
export default function TugFieldFlat({ view }) {
    // −1 (Red has won) … 0 … +1 (Blue has won): the lead, against the pulls a team needs.
    const lead = Math.max(-1, Math.min(1, (view.pulls[1] - view.pulls[0]) / view.need));
    const pos = view.winner != null ? (view.winner === 0 ? -1 : 1) : lead;
    const shift = pos * 100;                                   // the flag reaches a team's line (300 / 500) from the middle (400)
    const pulling = view.phase === 'reveal' && view.solved && !view.solved.nobody ? view.solved.team : view.winner;
    const count = (k) => Math.min(4, Math.max(1, view.teams[k].members.length));
    const leanOf = (k) => (pulling === k ? -24 : pulling === 1 - k ? 4 : -12);
    const SKIN = ['#fde4cf', '#f1c8a4', '#e0a878', '#c98f5f'];
    return (
        <svg viewBox="0 0 800 250" className="block h-auto w-full select-none" role="img" data-tug-rope
            aria-label={`Rope: ${view.teams[0].name} ${view.pulls[0]}, ${view.teams[1].name} ${view.pulls[1]}`}>
            <defs>
                <linearGradient id="tug-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#050a1e" /><stop offset="1" stopColor="#1b3273" /></linearGradient>
                <linearGradient id="tug-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#279238" /><stop offset="1" stopColor="#14532d" /></linearGradient>
                <pattern id="tug-twist" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="14" height="14" fill="#e0b06a" /><rect width="7" height="14" fill="#a8742f" /></pattern>
            </defs>
            <rect width="800" height="250" fill="url(#tug-sky)" />
            
            <g fill="#fff">{[90, 250, 400, 550, 710].map((x) => <circle key={x} cx={x} cy="26" r="7" opacity=".9" />)}</g>
            <rect y="120" width="800" height="66" fill="#1e2b55" />
            <rect y="186" width="800" height="64" fill="url(#tug-grass)" />
            {/* The mud in the middle, and each team's winning line. */}
            <ellipse cx="400" cy="206" rx="50" ry="10" fill="#7c4a1e" opacity=".85" /><ellipse cx="400" cy="204" rx="36" ry="5" fill="#a16207" opacity=".6" />
            {[[300, 0], [500, 1]].map(([x, k]) => (
                <g key={k}>
                    <rect x={x - 3} y="190" width="6" height="52" rx="3" fill={view.teams[k].color} stroke="#fff" strokeWidth="1.5" />
                    <text x={x} y="247" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff" style={{ letterSpacing: 1 }}>{k === 0 ? 'RED LINE' : 'BLUE LINE'}</text>
                </g>
            ))}
            {/* Everything on the rope moves together. */}
            <g style={{ transform: `translateX(${shift}px)`, transition: 'transform .8s cubic-bezier(.3,1.3,.5,1)' }}>
                <rect x="60" y="128" width="680" height="11" rx="5.5" fill="url(#tug-twist)" stroke="#6b4416" strokeWidth="1.5" />
                {Array.from({ length: count(0) }, (_, i) => <Puller key={`r${i}`} x={270 - i * 44} colour={view.teams[0].color} deep={DEEP[0]} skin={SKIN[i % 4]} flip={false} lean={leanOf(0)} />)}
                {Array.from({ length: count(1) }, (_, i) => <Puller key={`b${i}`} x={530 + i * 44} colour={view.teams[1].color} deep={DEEP[1]} skin={SKIN[(i + 2) % 4]} flip lean={leanOf(1)} />)}
                {/* The flag on the middle of the rope. */}
                <path d="M400 134 V84" stroke="#fef3c7" strokeWidth="5" strokeLinecap="round" />
                <path d="M402 84 L440 97 L402 112 Z" fill="#facc15" stroke="#a16207" strokeWidth="2.5" strokeLinejoin="round" />
                <circle cx="400" cy="134" r="7" fill="#facc15" stroke="#a16207" strokeWidth="2.5" />
            </g>
        </svg>
    );
}

