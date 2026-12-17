import { useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Shuffle, Crosshair, Star } from 'lucide-react';
import GameShell from './GameShell';
import useGameProgress, { starsForFixed, starsOn } from './levels';
import useRecordStars from './useRecordStars';
import { sfx } from './gameSfx';
import { SECTION_BANDS } from './catalog';
import WheelScene from './WheelScene';
import { boardCells, cellsOf, chapterOf, completeWords, judge, shownCells, wheelLevel } from '../../data/bands/wordWheel';

/**
 * 🧭 Word Wheel Trek (2026-12-11, Master Minds · Vocabulary). Swipe across the letters on the wheel to spell a word;
 * if it is on the board it fills its squares. Other real words from the wheel go in the bonus jar. Every 10 levels
 * the trek moves on to a new scene. Shuffle turns the wheel; Hint opens a square; Pick opens the square you tap.
 * Levels: data/bands/wordWheel.js (made ahead by scripts/word-wheel/build.mjs).
 */
export default function WordWheelTrek({ onExit }) {
  const progress = useGameProgress('word-wheel-trek', { bands: SECTION_BANDS.master });
  return <Round key={`${progress.level}-${progress.attempt}`} progress={progress} onExit={onExit} />;
}

const S = 260; // the wheel's drawing size
const HINTS = 3;
const PICKS = 1;
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not on this device */ } };

function Round({ progress, onExit }) {
  const lv = useMemo(() => wheelLevel(progress.level), [progress.level]);
  const scene = chapterOf(progress.level);
  const cells = useMemo(() => boardCells(lv), [lv]);
  const [started, setStarted] = useState(false);
  const [order, setOrder] = useState(() => lv.letters.map((_, i) => i)); // wheel position → letter index
  const [path, setPath] = useState([]); // wheel positions, in the order swiped
  const [pointer, setPointer] = useState(null);
  const [found, setFound] = useState([]);
  const [bonusFound, setBonusFound] = useState([]);
  const [hinted, setHinted] = useState([]);
  const [hintsLeft, setHintsLeft] = useState(HINTS);
  const [picksLeft, setPicksLeft] = useState(PICKS);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState(null); // { text, tone }
  const [shake, setShake] = useState(false);
  const [fresh, setFresh] = useState(new Map()); // squares that just filled → their place in the word, for the pop
  const wheel = useRef(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const shown = shownCells(lv, found, hinted);
  const done = completeWords(lv, shown);
  const over = started && done.length === lv.words.length;
  const hintsUsed = HINTS - hintsLeft + (PICKS - picksLeft);
  // Scored like the other games (2026-12-11, the user): the words found by swiping, out of the board's words, on the
  // shared rule (starsForFixed) — all of them 3 stars, half of them clears the level. Words finished by hints do not count.
  const mine = found.length;
  const pass = Math.ceil(lv.words.length / 2);
  const stars = over ? starsForFixed(mine, pass, lv.words.length) : 0;
  useRecordStars(progress, over, stars, { correct: mine, wrong: lv.words.length - mine, hints: hintsUsed, score: mine + bonusFound.length });

  const n = lv.letters.length;
  const R = S / 2 - (n >= 7 ? 46 : 50);
  const dot = n >= 7 ? 52 : 58;
  const spot = (pos) => { const a = -Math.PI / 2 + (2 * Math.PI * pos) / n; return [S / 2 + R * Math.cos(a), S / 2 + R * Math.sin(a)]; };
  const word = path.map((p) => lv.letters[order[p]]).join('');

  const flash = (text, tone) => { setNote({ text, tone }); later(() => setNote((cur) => (cur?.text === text ? null : cur)), 1300); };
  // The letters land one after another, in the order they were drawn (2026-12-11, the user), not all at once.
  const pop = (keys) => { setFresh(new Map(keys.map((k, i) => [k, i]))); later(() => setFresh(new Map()), 700 + keys.length * 110); };

  const submit = (w) => {
    const verdict = judge(lv, w, done, bonusFound);
    if (verdict === 'grid') {
      sfx.right?.(); buzz(18);
      const target = lv.words.find((x) => x.word === w);
      const keys = [...w].map((_, i) => `${target.dir === 'd' ? target.r + i : target.r},${target.dir === 'a' ? target.c + i : target.c}`);
      setFound((f) => [...f, w]); pop(keys);
    } else if (verdict === 'bonus') {
      sfx.right?.(); buzz(10);
      setBonusFound((b) => [...b, w]); flash(`Bonus word: ${w.toUpperCase()} ⭐`, 'bonus');
    } else if (verdict === 'again') {
      flash('Found that one already', 'plain');
    } else if (w.length >= 3) {
      sfx.wrong?.(); buzz([8, 40, 8]);
      setShake(true); later(() => setShake(false), 380);
    }
  };

  // The swipe: press on a letter, slide over the others, let go to try the word. Sliding back over the letter before
  // the last one takes the last one off.
  const hit = (e) => {
    const r = wheel.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) * S) / r.width; const y = ((e.clientY - r.top) * S) / r.height;
    for (let p = 0; p < n; p += 1) { const [cx, cy] = spot(p); if (Math.hypot(x - cx, y - cy) < dot * 0.55) return { pos: p, x, y }; }
    return { pos: null, x, y };
  };
  const down = (e) => {
    if (over || picking) return;
    const h = hit(e);
    if (h.pos === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setPath([h.pos]); setPointer([h.x, h.y]); buzz(6);
  };
  const move = (e) => {
    if (!path.length) return;
    const h = hit(e);
    setPointer([h.x, h.y]);
    if (h.pos === null) return;
    if (path.length > 1 && h.pos === path[path.length - 2]) { setPath((p) => p.slice(0, -1)); return; }
    if (!path.includes(h.pos)) { setPath((p) => [...p, h.pos]); buzz(6); }
  };
  const up = () => { if (!path.length) return; const w = word; setPath([]); setPointer(null); submit(w); };

  const shuffle = () => {
    if (over) return;
    setOrder((o) => { let next = o; for (let t = 0; t < 6 && next.join() === o.join(); t += 1) next = [...o].sort(() => Math.random() - 0.5); return next; });
  };
  // A hint opens the next closed square of the shortest word not yet finished: it moves that word along.
  const hint = () => {
    if (over || !hintsLeft) return;
    const next = lv.words.filter((w) => !done.includes(w.word)).sort((x, y) => x.word.length - y.word.length)[0];
    const k = next && cellsOf(next).find((key) => !shown.has(key));
    if (!k) return;
    setHinted((h) => [...h, k]); setHintsLeft((x) => x - 1); pop([k]);
  };
  const pickCell = (k) => {
    if (!picking || shown.has(k)) return;
    setHinted((h) => [...h, k]); setPicksLeft((x) => x - 1); setPicking(false); pop([k]);
  };

  const objective = 'Swipe across the letters on the wheel to spell a word, then let go. Words on the board fill their squares; other real words go in the bonus jar ⭐. Fill the whole board. Stuck? Shuffle the wheel, use a Hint to open a square, or Pick the square you want. Every word found yourself is 3 stars; half of them clears the level.';

  return (
    <GameShell
      title="Word Wheel Trek"
      blurb="Swipe the letters, fill the crossword."
      tone="bg-gradient-to-br from-emerald-600 to-sky-700"
      score={`${done.length}/${lv.words.length}`}
      scoreLabel="Words"
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      intro={!started ? { gameId: progress.gameId, level: progress.level, objective, stars: starsOn(progress.gameId, progress.level), onStart: () => setStarted(true) } : null}
      result={over ? {
        passed: stars > 0, stars,
        headline: stars === 3 ? `Every word found! Level ${progress.level} cleared ✨` : stars > 0 ? `Level ${progress.level} cleared!` : 'The hints did most of it — try the board again',
        detail: `${mine} of ${lv.words.length} words found yourself · ${bonusFound.length} bonus word${bonusFound.length === 1 ? '' : 's'}`,
        atEnd: progress.atEnd, onNext: progress.advance, onRetry: progress.retry
      } : null}
    >
      {started && !over && (
        <div className="ww-scene relative mx-auto flex w-full max-w-md select-none flex-col items-center overflow-hidden rounded-3xl px-3 pt-3 pb-4 shadow-xl min-h-[35rem] max-sm:flex-1"
          style={{ background: scene.sky[1] }}>
          <WheelScene scene={scene} />

          <div className="relative z-10 flex w-full items-center justify-between">
            <span className="rounded-full bg-white/85 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-800 shadow-sm backdrop-blur">📍 {scene.name}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1 text-xs font-black text-amber-700 shadow-sm" aria-label={`${bonusFound.length} bonus words`}>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" /> Bonus {bonusFound.length}
            </span>
          </div>

          {/* The board */}
          <div className={`relative z-10 mt-3 grid w-full gap-1 ${picking ? 'cursor-crosshair' : ''}`}
            style={{ gridTemplateColumns: `repeat(${lv.cols}, minmax(0, 1fr))`, maxWidth: `${lv.cols * 42}px` }}
            role="grid" aria-label={`Crossword: ${done.length} of ${lv.words.length} words found`}>
            {Array.from({ length: lv.rows * lv.cols }, (_, i) => {
              const k = `${Math.floor(i / lv.cols)},${i % lv.cols}`;
              const ch = cells.get(k);
              if (!ch) return <span key={k} aria-hidden className="aspect-square" />;
              const on = shown.has(k);
              return (
                <button key={k} type="button" onClick={() => pickCell(k)} disabled={!picking || on} aria-label={on ? ch.toUpperCase() : 'Empty square'}
                  className={`flex aspect-square items-center justify-center rounded-md text-[clamp(0.9rem,4.6vw,1.35rem)] font-black uppercase shadow-sm transition ${on ? 'text-white' : picking ? 'bg-white ring-2 ring-amber-400' : 'bg-white/90 ring-1 ring-black/5'} ${fresh.has(k) ? 'ww-pop' : ''}`}
                  style={on ? { background: scene.accent, animationDelay: fresh.has(k) ? `${fresh.get(k) * 110}ms` : undefined } : undefined}>
                  {on ? ch : ''}
                </button>
              );
            })}
          </div>

          {/* What is being spelled, or what just happened */}
          <div className="relative z-10 mt-3 flex h-9 items-center justify-center" aria-live="polite">
            {word ? (
              <span className={`rounded-full px-4 py-1 text-lg font-black uppercase tracking-[0.2em] text-white shadow ${shake ? 'ww-shake' : ''}`} style={{ background: scene.accent }}>{word}</span>
            ) : note ? (
              <span className={`rounded-full px-3 py-1 text-sm font-bold shadow ${note.tone === 'bonus' ? 'bg-amber-300 text-amber-950' : 'bg-white/85 text-slate-700'}`}>{note.text}</span>
            ) : picking ? (
              <span className="rounded-full bg-white/85 px-3 py-1 text-sm font-bold text-slate-700 shadow">Tap the square to open</span>
            ) : shake ? <span className="ww-shake rounded-full bg-white/85 px-3 py-1 text-sm font-bold text-rose-600 shadow">Not a word here</span> : null}
          </div>

          {/* The wheel, with Hint and Pick at its sides and Shuffle in its middle */}
          <div className="relative z-10 mt-auto flex w-full items-end justify-center gap-2 pt-1">
            <button type="button" onClick={hint} disabled={!hintsLeft} aria-label={`Hint: open a square (${hintsLeft} left)`}
              className="relative mb-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-amber-600 shadow-lg ring-1 ring-black/5 disabled:opacity-40">
              <Lightbulb className="h-6 w-6" />
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-black text-white">{hintsLeft}</span>
            </button>

            <div ref={wheel} className="relative aspect-square w-full max-w-[260px] touch-none rounded-full bg-white/85 shadow-xl ring-1 ring-black/5"
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              <svg viewBox={`0 0 ${S} ${S}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                {path.length > 0 && (
                  <polyline fill="none" stroke={scene.accent} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0.85"
                    points={[...path.map((p) => spot(p)), ...(pointer ? [pointer] : [])].map((p) => p.join(',')).join(' ')} />
                )}
              </svg>
              {order.map((li, pos) => {
                const [x, y] = spot(pos);
                const on = path.includes(pos);
                return (
                  <span key={pos} className={`absolute flex items-center justify-center rounded-full text-[1.7rem] font-black uppercase transition-transform duration-100 ${on ? 'scale-110 text-white' : 'text-slate-800'}`}
                    style={{ left: `${(x / S) * 100}%`, top: `${(y / S) * 100}%`, width: `${(dot / S) * 100}%`, height: `${(dot / S) * 100}%`, transform: `translate(-50%, -50%)${on ? ' scale(1.08)' : ''}`, background: on ? scene.accent : 'transparent' }}>
                    {lv.letters[li]}
                  </span>
                );
              })}
              <button type="button" onClick={shuffle} onPointerDown={(e) => e.stopPropagation()} aria-label="Shuffle the letters"
                className="absolute left-1/2 top-1/2 inline-flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
                <Shuffle className="h-5 w-5" />
              </button>
            </div>

            <button type="button" onClick={() => setPicking((v) => !v)} disabled={!picksLeft} aria-pressed={picking} aria-label={`Pick a square to open (${picksLeft} left)`}
              className={`relative mb-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-lg ring-1 ring-black/5 disabled:opacity-40 ${picking ? 'bg-amber-400 text-amber-950' : 'bg-white text-sky-700'}`}>
              <Crosshair className="h-6 w-6" />
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1 text-[11px] font-black text-white">{picksLeft}</span>
            </button>
          </div>
        </div>
      )}
    </GameShell>
  );
}
