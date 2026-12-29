import { useRef, useState } from 'react';
import { Delete, Zap } from 'lucide-react';
import RoundFrame from './RoundTable';
import useWrongBuzz from './useWrongBuzz';

/**
 * Sequence & Reaction (Group Brain).
 *
 * A sequence round: while the server says "show", the items light one at a
 * time, `stepMs` apart, timed from the show's start on the server's clock;
 * then the player taps them back in order — the answer goes as soon as the
 * last one is tapped.
 *
 * A reaction round: "Wait…" until the show's end, which every browser knows,
 * then "Go!". A tap before Go is a false start; the server times the tap
 * from Go.
 */
const COLOURS = { red: '#ef4444', blue: '#3b82f6', green: '#22c55e', yellow: '#facc15', purple: '#a855f7', orange: '#f97316' };

const Item = ({ set, value, big }) => (set === 'colours'
    ? <span className={`block rounded-2xl shadow-inner ${big ? 'h-24 w-24 sm:h-28 sm:w-28' : 'h-full w-full'}`} style={{ background: COLOURS[value] }} aria-label={value} />
    : <span className={`font-black ${big ? 'text-6xl sm:text-7xl' : 'text-2xl'}`}>{value}</span>);

/**
 * The pad: the choices in fixed places, the same while the sequence plays and
 * while it is tapped back, so a player follows where each one lights up
 * (`lit`) and taps the same places. While the sequence plays (`watching`) the others stay dim the whole time, so
 * only the one being shown changes (2026-12-01, the user: "only one colour should blink" — they used to dim and
 * come back with every step, so the whole pad blinked). When tapping back, a tap lights its own tile only.
 */
const Pad = ({ r, lit = null, onTap, disabled, watching = false }) => (
    // Plain coloured squares (2026-11-17, the user): no white frame or outline; square on every screen, phones too.
    <div className={`mx-auto grid w-full gap-2.5 sm:gap-3 ${r.items.length <= 4 ? 'max-w-[16rem] grid-cols-2 sm:max-w-xs' : 'max-w-[20rem] grid-cols-3 sm:max-w-sm'}`} data-pad>
        {r.items.map((item, i) => {
            const colour = r.set === 'colours' ? COLOURS[item] : null;
            return (
                <button key={item} type="button" onClick={onTap ? () => onTap(i) : undefined} disabled={disabled || !onTap} data-item={i} data-lit={lit === i || undefined} aria-label={item}
                    className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl text-slate-900 outline-none transition-all duration-150 disabled:cursor-default ${colour ? '' : 'bg-slate-100'} ${lit === i ? 'z-10 scale-110 brightness-125 shadow-[0_0_34px_rgba(255,255,255,0.35)]' : watching ? '' : 'shadow-[0_8px_18px_-10px_rgba(0,0,0,.7)] hover:-translate-y-0.5 active:scale-95'}`}
                    // While the sequence plays, the dimming is set here: the tile being shown is always at full strength.
                    style={{ ...(colour ? { background: colour } : {}), ...(watching ? { opacity: lit === i ? 1 : 0.3 } : {}) }}>
                    {!colour && <Item set={r.set} value={item} />}
                </button>
            );
        })}
    </div>
);

export default function SequenceTable({ view, onAction, busy }) {
    const r = view.round;
// Starts afresh each round: kept with the round it belongs to.
    const roundKey = `${view.number}:${view.phase}`;
    const [kept, setKept] = useState({ key: roundKey, value: [] });
    const taps = kept.key === roundKey ? kept.value : [];
    const setTaps = (next) => setKept((k) => ({ key: roundKey, value: typeof next === 'function' ? next(k.key === roundKey ? k.value : []) : next }));
    const mine = view.you != null ? view.answers[view.you] : null;
    const sending = useRef(false);
    const [flash, setFlash] = useState(null);       // the place just tapped, lit for a moment
    // A wrong answer buzzes (2026-11-06): a false start at once (it is told to this player straight away), a
    // sequence with a slip at the reveal, its wrong places red and the right sequence green.
    useWrongBuzz(view.status === 'active' && mine && (mine.falseStart || (view.phase === 'reveal' && view.results?.[view.you]?.correct === false)) ? view.number : null);

    const tap = (i) => {
        if (!view.canAnswer || busy || sending.current || mine) return;
        const next = [...taps, i];
        setTaps(next);
        if (next.length === r.length) {
            sending.current = true;
            onAction({ type: 'answer', sequence: next }).catch(() => setTaps([])).finally(() => { sending.current = false; });
        }
    };
    const react = () => {
        if (!view.canAnswer || busy || mine) return;
        onAction({ type: 'answer' }).catch(() => {});
    };

    return (
        <RoundFrame view={view} title={r?.kind === 'reaction' ? 'Reaction' : ''} intro="watch, then tap it back"
            detail={(res) => (res.detail?.falseStart ? 'false start' : res.detail?.ms != null ? `${res.detail.ms} ms` : res.detail?.missed ? 'no tap' : res.detail ? `${res.detail.right} of ${res.detail.of}` : '')}>
            {(clock) => {
                if (!r) return null;
                if (r.kind === 'reaction') {
                    const go = view.phase !== 'show' || clock.left <= 0;
                    const falseStart = mine?.falseStart;
                    return (
                        <button type="button" onClick={react} disabled={!view.canAnswer || !!mine || view.phase === 'reveal'} data-reaction={go ? 'go' : 'wait'}
                            className={`flex h-56 w-full flex-col items-center justify-center rounded-3xl text-white shadow-lg transition-colors select-none disabled:cursor-default ${falseStart ? 'bg-slate-500' : view.phase === 'reveal' ? 'bg-slate-400' : go ? 'bg-emerald-500' : 'bg-rose-600'}`}>
                            <Zap size={36} aria-hidden="true" />
                            <span className="mt-2 text-4xl font-black">{falseStart ? 'Too soon!' : mine ? 'Tapped!' : view.phase === 'reveal' ? 'Done' : go ? 'GO! Tap!' : 'Wait…'}</span>
                            <span className="mt-1 text-sm text-white/85">{go ? '' : 'Tap the moment it turns green — not before.'}</span>
                        </button>
                    );
                }
                if (view.phase === 'show') {
                    const total = Math.max(1, view.phaseEndsAt - view.phaseStartedAt);
                    const step = Math.floor((total - clock.left) / r.stepMs);
                    // Lit for most of its step, then dark for a moment, so the same place twice reads as two.
                    const into = (total - clock.left) % r.stepMs;
                    const current = r.sequence && step < r.length && into < r.stepMs * 0.75 ? r.sequence[step] : null;
                    return (
                        <div className="space-y-4 py-2" data-showing={step}>
                            <p className={`text-center text-sm font-bold ${view.dark ? 'text-rose-300' : 'text-rose-700'}`} aria-live="polite">{step < r.length ? 'Watch carefully…' : 'Now tap it back in the same order!'}</p>
                            <Pad r={r} lit={current} watching />
                        </div>
                    );
                }
                const shown = mine?.sequence || taps;
                return (
                    <div className="space-y-4">
                        <div className={`flex min-h-14 flex-wrap items-center justify-center gap-2 rounded-2xl p-2 ring-1 ${view.dark ? 'bg-white/[.06] ring-white/10' : 'bg-slate-50 ring-slate-200'}`} aria-label="Your sequence">
                            {/* Only what has been tapped (2026-12-21, the user): no numbered places counting the sequence out —
                                the game is for every age, and how long it is is part of what to remember. The reveal shows all of it. */}
                            {Array.from({ length: view.phase === 'reveal' ? r.length : shown.length }, (_, k) => {
                                const v = shown[k];
                                const right = view.phase === 'reveal' && r.sequence ? r.sequence[k] === v : null;
                                return (
                                    // Each slot fills with the colour tapped: a plain square, no white frame (2026-11-17).
                                    <span key={k} className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl text-slate-900 sm:h-11 sm:w-11 ${v != null && r.set === 'colours' ? '' : view.dark ? 'bg-white/10' : 'bg-slate-200'} ${right === false ? 'gs-wrong' : ''}`}
                                        style={v != null && r.set === 'colours' ? { background: COLOURS[r.items[v]] } : undefined}>
                                        {v == null ? null : r.set === 'colours' ? null : <Item set={r.set} value={r.items[v]} />}
                                    </span>
                                );
                            })}
                        </div>
                        {view.phase === 'reveal' && r.sequence && (
                            <div className="flex flex-wrap items-center justify-center gap-2" aria-label="The sequence">
                                <span className={`text-xs font-bold uppercase tracking-wide ${view.dark ? 'text-[#a5a9da]' : 'text-slate-500'}`}>It was</span>
                                {r.sequence.map((v, k) => <span key={k} className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-emerald-50 text-slate-900 ring-2 ring-emerald-500"><Item set={r.set} value={r.items[v]} /></span>)}
                            </div>
                        )}
                        {view.phase === 'answer' && !mine && view.you != null && (
                            <>
                                <Pad r={r} lit={flash} onTap={(i) => { tap(i); setFlash(i); setTimeout(() => setFlash(null), 180); }} disabled={!view.canAnswer || busy} />
                                <div className="flex justify-center">
                                    <button type="button" onClick={() => setTaps((t) => t.slice(0, -1))} disabled={!taps.length} className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ring-1 disabled:opacity-40 ${view.dark ? 'text-white/80 ring-white/20 hover:bg-white/10' : 'text-slate-600 ring-slate-200 hover:bg-slate-50'}`}><Delete size={15} aria-hidden="true" /> Undo</button>
                                </div>
                            </>
                        )}
                        {view.phase === 'answer' && mine && <p className={`text-center text-sm font-semibold ${view.dark ? 'text-[#c7c9e4]' : 'text-slate-600'}`}>Sent. Waiting for the others…</p>}
                    </div>
                );
            }}
        </RoundFrame>
    );
}
