import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import GameShell from './GameShell';
import useGameProgress, { starsForFixed, starsOn } from './levels';
import useRecordStars from './useRecordStars';
import { sfx } from './gameSfx';
import { SECTION_BANDS } from './catalog';
import { seeded } from '../../data/seeded';
import { gardenClashes, gardenConfig, gardenSolved, gardenStars, makeGarden } from '../../data/bands/logic2';
import unseen from './unseen.js';

const freshSeed = () => Math.floor(Math.random() * 4294967296);
const GARDENS = ['#fecdd3', '#bae6fd', '#bbf7d0', '#fde68a', '#ddd6fe', '#fed7aa', '#a5f3fc', '#f5d0fe'];

/**
 * 👑 Crown Garden (2026-11-16; id "clue-chain"). Place one crown in every row, every column and every coloured garden —
 * and no two crowns may touch, not even corner to corner. Tap: ✕ (a note), tap again: 👑, again: empty. Every board
 * has exactly one solution (data/bands/logic2.js). Faster earns more stars; no hints (2026-12-04, the user).
 */
export default function CrownGarden({ onExit }) {
  const progress = useGameProgress('clue-chain', { bands: SECTION_BANDS.smart });
  return <Round key={`${progress.level}-${progress.attempt}`} progress={progress} onExit={onExit} />;
}

function Round({ progress, onExit }) {
  const config = gardenConfig(progress.ageBand, progress.difficulty, progress.levelNo);
  const [boards] = useState(() => unseen(() => { const rng = seeded(freshSeed()); return [makeGarden(rng, config)]; }));
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [marks, setMarks] = useState(() => Array(config.size * config.size).fill(0));
  const hints = 0; // no hints in this game (2026-12-04, the user)
  const [seconds, setSeconds] = useState(0);
  const [earned, setEarned] = useState([]);
  const [won, setWon] = useState(false);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const b = boards[Math.min(idx, boards.length - 1)];
  const n = b.size;
  const max = boards.length * 3;
  // One garden a level (2026-12-19, the user): solving it clears the level; how fast decides the stars.
  const pass = boards.length === 1 ? 1 : Math.ceil(max * 0.5);
  const score = earned.reduce((x, y) => x + y, 0);
  const over = earned.length >= boards.length;
  const stars = over ? starsForFixed(score, pass, max) : 0;
  useRecordStars(progress, over, stars, { correct: score, wrong: max - score, hints, score });

  // The clock for this board (for the stars).
  useEffect(() => {
    if (!started || won || over) return undefined;
    const t = setTimeout(() => setSeconds((s) => s + 1), 1000);
    return () => clearTimeout(t);
  }, [started, won, over, seconds]);

  const clashes = gardenClashes(n, b.regions, marks);
  const placed = marks.filter((m) => m === 2).length;

  const check = (next, usedHints) => {
    if (!gardenSolved(n, b.regions, next)) return;
    sfx.right?.();
    setWon(true);
    const got = gardenStars(n, seconds, usedHints);
    timers.current.push(setTimeout(() => {
      setEarned((e) => [...e, got]);
      if (idx + 1 < boards.length) {
        setIdx((i) => i + 1);
        setMarks(Array(n * n).fill(0));
        setSeconds(0);
        setWon(false);
      }
    }, 2200));
  };

  const tap = (i) => {
    if (!started || won || over) return;
    const next = [...marks];
    next[i] = (next[i] + 1) % 3;
    setMarks(next);
    check(next, hints);
  };

  const objective = `Place ${n} crowns 👑: exactly ONE in every row, every column and every coloured garden — and no two crowns may touch, not even corner to corner. Tap once for ✕ (a note), twice for a crown. Solve the garden to clear the level; faster earns more stars.`;

  return (
    <GameShell
      title="Crown Garden"
      blurb="One crown in every row, column and garden — no touching!"
      tone="bg-gradient-to-br from-amber-400 to-pink-500"
      score={`${score}/${max}`}
      scoreLabel="Stars"
      seconds={started && !over ? seconds : undefined}
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      intro={!started ? { gameId: progress.gameId, level: progress.level, objective, stars: starsOn(progress.gameId, progress.level), onStart: () => setStarted(true) } : null}
      result={over ? {
        passed: score >= pass, stars,
        headline: score >= pass ? `Level ${progress.level} cleared — royal gardener!` : 'Try again',
        detail: `${score} of ${max} garden stars`,
        atEnd: progress.atEnd, onNext: progress.advance, onRetry: progress.retry
      } : null}
      footer={<p className="text-sm">Garden {Math.min(idx + 1, boards.length)} of {boards.length} · tap: ✕ → 👑 → empty</p>}
    >
      {started && !over && (
        <div className="mx-auto w-full max-w-md select-none">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-sm font-black text-slate-700 shadow-sm ring-1 ring-slate-200">👑 {placed} / {n}</span>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => !won && setMarks(Array(n * n).fill(0))} disabled={won || !marks.some(Boolean)} aria-label="Clear the board"
                className="fp-press grid h-10 w-10 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 disabled:opacity-40"><RotateCcw className="h-4 w-4" /></button>
            </div>
          </div>

          <div className={`rounded-[1.5rem] bg-white p-2 shadow-[0_16px_32px_-18px_rgba(219,39,119,0.45)] ring-4 transition ${won ? 'ring-emerald-300' : 'ring-white'}`}>
            {/* 2026-12-19 (the user: the grid broke on a phone): columns that cannot be pushed wider by a crown
                (minmax(0, 1fr)), and lines drawn as inset shadows, not borders — a 3px border on one cell and a 1px
                one below it made the lines step and the squares differ in size. */}
            <div className="grid overflow-hidden rounded-xl" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
              {b.regions.map((g, i) => {
                const r = Math.floor(i / n);
                const c = i % n;
                // Thick lines where gardens meet.
                const edge = (rr, cc) => rr < 0 || cc < 0 || rr >= n || cc >= n || b.regions[rr * n + cc] !== g;
                const m = marks[i];
                const bad = clashes.has(i);
                const THICK = '#334155'; const THIN = 'rgba(51,65,85,0.18)';
                const lines = [
                  edge(r - 1, c) ? `inset 0 3px 0 0 ${THICK}` : `inset 0 1px 0 0 ${THIN}`,
                  edge(r, c - 1) ? `inset 3px 0 0 0 ${THICK}` : `inset 1px 0 0 0 ${THIN}`
                ];
                if (c === n - 1) lines.push(`inset -3px 0 0 0 ${THICK}`);
                if (r === n - 1) lines.push(`inset 0 -3px 0 0 ${THICK}`);
                return (
                  <button key={i} type="button" onClick={() => tap(i)}
                    aria-label={`Row ${r + 1}, column ${c + 1}${m === 2 ? ', crown' : m === 1 ? ', crossed' : ''}${bad ? ', clashes' : ''}`}
                    className="relative grid aspect-square min-h-0 min-w-0 place-items-center overflow-hidden p-0 leading-none transition active:brightness-95"
                    style={{ backgroundColor: GARDENS[g % GARDENS.length], boxShadow: lines.join(', ') }}>
                    {m === 1 && <span className="font-black text-slate-500/70" style={{ fontSize: `min(${48 / n}vw, 1.25rem)` }} aria-hidden>✕</span>}
                    {m === 2 && <span className={bad ? 'gs-wrong' : won ? 'gs-right' : ''} style={{ fontSize: `min(${52 / n}vw, 2rem)` }} aria-hidden>👑</span>}
                    {m === 2 && bad && <span aria-hidden className="absolute inset-1 rounded-lg ring-4 ring-rose-500/70" />}
                  </button>
                );
              })}
            </div>
          </div>

          <p className={`mt-3 text-center text-sm font-black ${won ? 'text-emerald-600' : clashes.size ? 'text-rose-600' : 'text-slate-500'}`} role="status" aria-live="polite">
            {won ? `Royal garden complete! ${'⭐'.repeat(gardenStars(n, seconds, hints))}` : clashes.size ? 'Red crowns clash — same row, column, garden, or touching.' : 'One crown per row, column and garden. No touching!'}
          </p>
        </div>
      )}
    </GameShell>
  );
}
