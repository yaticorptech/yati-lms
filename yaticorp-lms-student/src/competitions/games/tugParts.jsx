import { TEAM } from './tugTeams';

/**
 * Tug of War's shared pieces (2026-12-01): the two teams' colours, their crests (a lion for Red, an eagle for Blue),
 * a player's face, and the angled glowing panel the whole game is built from.
 */
/** A team's shield. */
export function Crest({ team, className = 'h-14 w-14' }) {
    const t = TEAM[team];
    const id = `tug-crest-${t.key}`;
    return (
        <svg viewBox="0 0 64 72" className={`shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,.55)] ${className}`} role="img" aria-label={`${t.label} crest`}>
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={t.hex} /><stop offset="1" stopColor={t.deep} /></linearGradient>
            </defs>
            <path d="M32 2 L60 10 V36 C60 54 46 65 32 70 C18 65 4 54 4 36 V10 Z" fill={`url(#${id})`} stroke="#fde68a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M32 7 L55 13.5 V36 C55 51 43.5 60.5 32 65 Z" fill="#fff" opacity=".12" />
            <text x="32" y="46" textAnchor="middle" fontSize="30">{t.mark}</text>
        </svg>
    );
}

/** A player's picture, or their initial on their team's colour. */
export function Face({ src, name, team, className = 'h-9 w-9 text-sm', dim = false }) {
    return (
        <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-black text-white ring-2 ${dim ? 'opacity-40 grayscale' : ''} ${className}`}
            style={{ background: `linear-gradient(160deg, ${TEAM[team].hex}, ${TEAM[team].deep})`, '--tw-ring-color': TEAM[team].tint }} title={name}>
            {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : (name || '?').slice(0, 1).toUpperCase()}
        </span>
    );
}

/** The game's panel: dark glass with a team-coloured (or gold) lit edge. */
export function Panel({ team = null, className = '', children, ...rest }) {
    const edge = team == null ? 'rgba(96,165,250,.7)' : TEAM[team].hex;
    const fill = team == null ? 'linear-gradient(180deg, rgba(13,24,62,.92), rgba(6,12,36,.94))' : `linear-gradient(180deg, ${TEAM[team].deep}ee, ${TEAM[team].dark}f2)`;
    return (
        <div className={`rounded-2xl ${className}`} style={{ background: fill, border: `1.5px solid ${edge}`, boxShadow: `0 0 22px -6px ${team == null ? 'rgba(59,130,246,.7)' : TEAM[team].glow}, inset 0 1px 0 rgba(255,255,255,.14)` }} {...rest}>
            {children}
        </div>
    );
}
