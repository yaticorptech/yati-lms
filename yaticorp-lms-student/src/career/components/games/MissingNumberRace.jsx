import { useEffect, useRef, useState } from 'react';
import GameShell from './GameShell';
import useGameProgress, { starsForFixed, starsOn } from './levels';
import useRecordStars from './useRecordStars';
import { sfx } from './gameSfx';
import { SECTION_BANDS } from './catalog';
import { seeded } from '../../data/seeded';
import { makeRaceLevel, raceConfig } from '../../data/bands/youngB';
import unseen from './unseen.js';

const freshSeed = () => Math.floor(Math.random() * 4294967296);
const NEXT_MS = 900;
const SIGN_RINGS = ['border-rose-500', 'border-sky-500', 'border-amber-500', 'border-emerald-500', 'border-violet-500', 'border-orange-500'];
// A wrong answer (2026-12-18, the user): the pace car pulls a little ahead of the player's car, never past this.
const SURGE_LEAD = 0.08, SURGE_STEP = 0.04, SURGE_CAP = 0.94;

/** 🏎️ Missing Number Race: fill the empty road signs of each number row; every row you finish moves your racing car on. */
export default function MissingNumberRace({ onExit }) {
  const progress = useGameProgress('missing-number-race', { bands: SECTION_BANDS.young });
  return <Round key={`${progress.level}-${progress.attempt}`} progress={progress} onExit={onExit} />;
}

const FRESH = { index: 0, filled: [], tried: [], missed: false, solved: false, firstTry: 0, wrong: 0, feedback: null, finishedAtMs: null, boost: 0 };

function Round({ progress, onExit }) {
  const config = raceConfig(progress.ageBand, progress.difficulty, progress.levelNo);
  const young = config.band === 'foundation';
  const [rounds] = useState(() => unseen(() => makeRaceLevel(seeded(freshSeed()), config)));
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [game, setGame] = useState(FRESH);
  const [elapsed, setElapsed] = useState(0);
  const clock = useRef(0);
  const timer = useRef(null);

  const over = game.index >= rounds.length;
  const round = over ? null : rounds[game.index];
  const stars = over ? starsForFixed(game.firstTry, config.pass, rounds.length) : 0;
  useRecordStars(progress, over, stars, { correct: game.firstTry, wrong: game.wrong, hints: 0, score: game.firstTry });

  const paceMs = config.paceSec * 1000;
  // The pace car: its steady clock, plus what the player's wrong answers have given it (`boost`).
  const paceAt = Math.min(1, elapsed / paceMs + game.boost);
  const meAt = (game.index + (game.solved ? 1 : 0)) / rounds.length;
  const beatPace = game.finishedAtMs !== null && game.finishedAtMs / paceMs + game.boost < 1;

  useEffect(() => () => clearTimeout(timer.current), []);

  // The pace car's clock: only while racing and not paused.
  useEffect(() => {
    if (!started || over || paused) return undefined;
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      clock.current += Math.min(500, now - last);
      last = now;
      setElapsed(clock.current);
    }, 150);
    return () => clearInterval(t);
  }, [started, over, paused]);

  const tap = (value, ti) => {
    if (!started || over || paused || game.solved || game.tried.includes(ti)) return;
    const want = round.answers[game.filled.length];
    if (value !== want) {
      sfx.wrong();
      // The pace car surges to just ahead of the player's car; right answers win the lead back.
      const paceNow = Math.min(1, clock.current / paceMs + game.boost);
      const target = Math.max(paceNow, Math.min(SURGE_CAP, Math.max(paceNow + SURGE_STEP, meAt + SURGE_LEAD)));
      setGame({ ...game, tried: [...game.tried, ti], missed: true, wrong: game.wrong + 1, feedback: 'try', boost: game.boost + (target - paceNow) });
      return;
    }
    const filled = [...game.filled, value];
    if (filled.length < round.answers.length) {
      sfx.right?.();
      setGame({ ...game, filled, tried: [...game.tried, ti], feedback: 'one-more' });
      return;
    }
    sfx.right?.();
    const last = game.index === rounds.length - 1;
    setGame({ ...game, filled, tried: [...game.tried, ti], solved: true, firstTry: game.firstTry + (game.missed ? 0 : 1), feedback: game.missed ? 'got-it' : 'yes', finishedAtMs: last ? clock.current : null });
    timer.current = setTimeout(() => {
      setGame((g) => ({ ...g, index: g.index + 1, filled: [], tried: [], missed: false, solved: false, feedback: null }));
    }, NEXT_MS);
  };

  useEffect(() => {
    if (!started || over) return undefined;
    const onKey = (e) => {
      if (e.key === 'p' || e.key === 'P') { setPaused((x) => !x); return; }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= round.tiles.length) tap(round.tiles[n - 1], n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const message = {
    yes: young ? 'Vroom! Right number! 🏎️💨' : `Correct! ${round?.rule}`,
    'got-it': `That's it! ${round?.rule}`,
    try: young ? 'Not that one. Count again! 💪' : 'Not that one — look at the jumps between the numbers.',
    'one-more': 'Good! Now fill the next empty sign.'
  }[game.feedback] || (round && round.blanks.length > 1 ? 'Two signs are empty. Fill them from left to right!' : 'Which number is missing?');

  const objective = young
    ? `Each row of road signs counts up or down by one. Tap the missing number to fill the empty sign — every row you finish moves your car on! Get ${config.pass} of ${rounds.length} right first time. Try to beat the slow pace car 🚙.`
    : `Find the rule (skip counts like 2s, 5s, 10s${config.grow ? ', or jumps that grow' : ''}) and fill the empty ${config.blanks > 1 ? 'signs from left to right' : 'sign'}. Get ${config.pass} of ${rounds.length} right first time; finish before the pace car for bragging rights.`;

  const nextBlank = round ? round.blanks[game.filled.length] : -1;

  return (
    <GameShell
      title="Missing Number Race"
      blurb={young ? 'Fill the signs, win the race!' : `Fix ${config.pass} of ${rounds.length} number rows.`}
      tone="bg-gradient-to-br from-rose-500 to-orange-500"
      score={`${game.firstTry}/${rounds.length}`}
      scoreLabel="First try"
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      paused={paused}
      onPause={() => setPaused((x) => !x)}
      intro={!started ? { gameId: progress.gameId, level: progress.level, objective, stars: starsOn(progress.gameId, progress.level), onStart: () => setStarted(true) } : null}
      result={over ? {
        passed: stars > 0, stars,
        headline: stars > 0 ? (beatPace ? 'You won the race! 🏆' : `Level ${progress.level} cleared!`) : 'Nearly there',
        detail: `${game.firstTry} of ${rounds.length} rows right first time · ${beatPace ? 'you beat the pace car' : 'the pace car got there first'}`,
        atEnd: progress.atEnd, onNext: progress.advance, onRetry: progress.retry
      } : null}
      footer={<p className="text-center text-sm text-ink-500">Train {Math.min(game.index + 1, rounds.length)} of {rounds.length} · keys 1–{round?.tiles.length || config.tiles} pick a tile · P pauses</p>}
    >
      {started && round && (
        <div className="mx-auto w-full max-w-md">
          {/* The race track (2026-12-18, the user: only its background redesigned): a sky, hills and a grass verge
              behind the same two lanes, the cars moving with the answers as before, the finish fixed at the right. */}
          <div className="relative mb-3 overflow-hidden rounded-2xl bg-gradient-to-b from-sky-400 via-sky-300 to-emerald-200 p-2 pt-10 shadow-[0_10px_24px_-12px_rgba(15,23,42,.55)] ring-2 ring-slate-800" aria-label={`Race: you are ${Math.round(meAt * 100)}% of the way, the pace car ${Math.round(paceAt * 100)}%`}>
            <span aria-hidden="true" className="absolute top-2 right-4 h-7 w-7 rounded-full bg-gradient-to-br from-yellow-200 to-amber-400 shadow-[0_0_18px_6px_rgba(253,224,71,.5)]" />
            <span aria-hidden="true" className="absolute top-3 left-[10%] h-3 w-10 rounded-full bg-white/90 shadow-[10px_-4px_0_1px_rgba(255,255,255,.9)]" />
            <span aria-hidden="true" className="absolute top-5 left-[52%] h-2.5 w-8 rounded-full bg-white/80 shadow-[8px_-3px_0_1px_rgba(255,255,255,.8)]" />
            <svg aria-hidden="true" viewBox="0 0 400 40" preserveAspectRatio="none" className="absolute inset-x-0 top-4 h-9 w-full">
              <path d="M0 40 L0 26 Q50 4 110 22 Q170 2 230 20 Q300 0 350 18 Q380 10 400 20 L400 40 Z" fill="#6ee7b7" />
              <path d="M0 40 L0 32 Q70 16 140 30 Q210 14 280 28 Q340 18 400 30 L400 40 Z" fill="#34d399" />
            </svg>
            <div className="relative rounded-xl bg-emerald-600 p-1 ring-2 ring-emerald-800/60">
              <div aria-hidden="true" className="h-1.5 rounded-t-md bg-[linear-gradient(90deg,#ef4444_50%,#fff_50%)] bg-[length:20px_100%]" />
              {[{ at: meAt, car: '🏎️', label: 'You' }, { at: paceAt, car: '🚙', label: 'Pace' }].map((lane) => (
                <div key={lane.label} className="relative h-9 border-y-2 border-dashed border-white/40 bg-slate-600">
                  <span className="absolute top-1/2 left-1 -translate-y-1/2 text-[0.6rem] font-black text-white/70 uppercase">{lane.label}</span>
                  <span className="absolute top-0 right-1 text-2xl leading-8" aria-hidden="true">🏁</span>
                  <span className="absolute top-0 text-3xl leading-8 transition-[left] duration-500 ease-out" style={{ left: `calc(${lane.at * 82 + 4}%)`, transform: 'scaleX(-1)' }} aria-hidden="true">{lane.car}</span>
                </div>
              ))}
              <div aria-hidden="true" className="h-1.5 rounded-b-md bg-[linear-gradient(90deg,#ef4444_50%,#fff_50%)] bg-[length:20px_100%]" />
            </div>
          </div>

          {/* 2026-12-19 (the user: no train below the track): a stretch of road with a milestone sign for each number;
              the missing one is a glowing empty sign. */}
          <div className="relative mb-3 overflow-hidden rounded-2xl bg-slate-700 px-2 pt-3 pb-5 shadow-[0_10px_24px_-14px_rgba(15,23,42,.7)] ring-2 ring-slate-800" aria-label="Number signs">
            <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-1 bg-[linear-gradient(90deg,#fde047_55%,transparent_55%)] bg-[length:26px_100%] opacity-80" />
            <div className="relative flex items-end justify-center-safe gap-1 overflow-x-auto min-[400px]:gap-1.5">
              {round.seq.map((v, i) => {
                const bi = round.blanks.indexOf(i);
                const isBlank = bi >= 0;
                const shown = isBlank ? game.filled[bi] : v;
                const active = i === nextBlank && !game.solved;
                return (
                  <span key={i} className="flex shrink-0 flex-col items-center">
                    <span
                      className={`flex h-12 min-w-11 items-center justify-center rounded-full border-4 px-1.5 text-lg font-black tabular-nums min-[400px]:h-14 min-[400px]:min-w-[3.25rem] min-[400px]:text-xl sm:h-16 sm:min-w-16 sm:text-2xl ${
                        isBlank
                          ? shown !== undefined ? 'gs-right border-emerald-500 bg-emerald-100 text-emerald-800'
                            : active ? 'animate-pulse border-yellow-300 bg-yellow-100 text-yellow-700 shadow-[0_0_18px_4px_rgba(253,224,71,.65)]' : 'border-dashed border-slate-300 bg-white/90 text-slate-400'
                          : `bg-white text-slate-900 ${SIGN_RINGS[i % SIGN_RINGS.length]}`
                      }`}
                      aria-label={isBlank && shown === undefined ? 'empty sign' : `sign ${shown}`}
                    >
                      {shown !== undefined ? shown : '?'}
                    </span>
                    <span aria-hidden="true" className="h-3 w-1.5 rounded-b-sm bg-slate-400" />
                  </span>
                );
              })}
            </div>
          </div>

          <p className={`mb-3 min-h-6 text-center text-base font-black ${game.feedback === 'try' ? 'text-rose-600' : game.feedback ? 'text-emerald-600' : 'text-ink-900'}`} role="status" aria-live="polite">{message}</p>

          <div className={`grid gap-2.5 ${round.tiles.length === 3 ? 'grid-cols-3' : round.tiles.length === 4 ? 'grid-cols-4' : 'grid-cols-5'}`}>
            {round.tiles.map((v, ti) => {
              const used = game.tried.includes(ti);
              const good = used && game.filled.includes(v);
              return (
                <button key={ti} type="button" onClick={() => tap(v, ti)} disabled={used || game.solved} aria-label={`${ti + 1}: ${v}`}
                  className={`fp-press flex min-h-16 items-center justify-center rounded-2xl text-2xl font-black ring-2 ring-inset transition-all focus-visible:outline-3 focus-visible:outline-indigo-500 ${
                    good ? 'bg-emerald-100 text-emerald-700 ring-emerald-400 opacity-60' : used ? 'gs-wrong bg-rose-100 text-rose-500 opacity-60 ring-rose-300' : 'bg-white text-ink-900 ring-orange-200 hover:bg-orange-50'
                  }`}>
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </GameShell>
  );
}
