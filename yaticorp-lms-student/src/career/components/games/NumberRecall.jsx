import { useState, useEffect, useRef } from 'react';
import GameShell from './GameShell';
import useGameProgress, { starsFor, starsForFixed, starsOn } from './levels';
import useRecordStars from './useRecordStars';
import RecallMistake from './RecallMistake';
import { sfx } from './gameSfx';
import { primeKeyboard, useMobileKeyboard } from './mobileKeyboard';
import { numberRecallConfig, makeDigits, dualRound, showMsFor } from '../../data/bands/memory';

/**
 * A big on-screen number pad for the young bands (also used by Reverse Recall): the digits typed so far in large
 * boxes, then 1–9, delete, 0 and OK, every key at least 56px. The physical keyboard works too — digits, Backspace,
 * Enter — while it is on screen.
 */
export function NumberPad({ value, onChange, onSubmit, maxLength, label = 'Your answer' }) {
  const latest = useRef({ value, onChange, onSubmit, maxLength });
  useEffect(() => { latest.current = { value, onChange, onSubmit, maxLength }; });
  useEffect(() => {
    const onKey = (e) => {
      const { value: v, onChange: change, onSubmit: submit, maxLength: max } = latest.current;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); if (v.length < max) change(v + e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); change(v.slice(0, -1)); }
      else if (e.key === 'Enter') { e.preventDefault(); if (v) submit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const key = 'fp-press flex h-14 items-center justify-center rounded-2xl text-2xl font-black sm:h-16';
  return (
    <div className="mx-auto w-full max-w-xs">
      <div className="flex min-h-16 flex-wrap items-center justify-center gap-1.5" aria-label={label} aria-live="polite">
        {Array.from({ length: maxLength }, (_, i) => (
          <span
            key={i}
            className={`flex h-14 w-11 items-center justify-center rounded-xl text-3xl font-black tabular-nums ${
              value[i] !== undefined ? 'bg-indigo-100 text-indigo-800 ring-2 ring-indigo-300' : 'bg-surface-100 text-ink-300'
            }`}
          >
            {value[i] ?? '·'}
          </span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Number pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button key={n} type="button" className={`${key} bg-surface text-ink-900 ring-1 ring-line-200 hover:bg-indigo-50`}
            onClick={() => value.length < maxLength && onChange(value + n)}>
            {n}
          </button>
        ))}
        <button type="button" aria-label="Delete" className={`${key} bg-rose-50 text-rose-600 ring-1 ring-rose-200`} onClick={() => onChange(value.slice(0, -1))}>
          ⌫
        </button>
        <button type="button" className={`${key} bg-surface text-ink-900 ring-1 ring-line-200 hover:bg-indigo-50`}
          onClick={() => value.length < maxLength && onChange(`${value}0`)}>
          0
        </button>
        <button type="button" aria-label="Check" disabled={!value} className={`${key} bg-gradient-to-r from-indigo-500 to-violet-600 text-white disabled:opacity-40`} onClick={onSubmit}>
          ✓
        </button>
      </div>
    </div>
  );
}

/**
 * 🔢 Memory & focus: hold a number in your head, then type it back.
 *
 * Per age band (data/bands/memory.js): Young Thinkers start at 2–3 digits shown for a long time and type on a big
 * number pad, rising slowly to 5 (Foundation) or 6 (Developing); Rising Brains play the long classic; Master Minds
 * see TWO numbers, one after the other, and are then asked for one of them — the second one pushes on the first.
 */
export default function NumberRecall({ onExit }) {
  const progress = useGameProgress('number-recall');
  return (
    <Round
      key={`${progress.level}-${progress.attempt}`}
      progress={progress}
      onExit={onExit}
    />
  );
}

const newRound = (config, length) => {
  if (config.mode === 'dual') {
    const r = dualRound(length);
    return { shown: [r.first, r.second], ask: r.ask, answer: r.answer };
  }
  const digits = makeDigits(length);
  return { shown: [digits], ask: null, answer: digits };
};

const objectiveFor = (config) => {
  if (config.mode === 'dual') {
    return `Two numbers appear, one after the other. Remember BOTH — then you are asked to type the first or the second. Reach ${config.target} digits.`;
  }
  if (config.young) return `Look at the number. When it hides, type it back. Get to ${config.target} digits!`;
  return `Recall ${config.target} digits to clear this level.`;
};

function Round({ progress, onExit }) {
  const [started, setStarted] = useState(false);
  const [config] = useState(() => numberRecallConfig({ ageBand: progress.ageBand, difficulty: progress.difficulty, levelNo: progress.levelNo }));
  const [round, setRound] = useState(() => newRound(config, config.start));
  // Which part of the round is up: 0…shown.length-1 a number on show, shown.length the answer.
  const [phase, setPhase] = useState(0);
  const [guess, setGuess] = useState('');
  const [best, setBest] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [dead, setDead] = useState(false);
  const [won, setWon] = useState(false);
  // A wrong answer is shown first — what was asked, what was typed, the wrong
  // digits marked — and the round ends only when the student moves on.
  const [mistake, setMistake] = useState(null);
  const inputRef = useRef(null);
  useMobileKeyboard(inputRef, started && !config.young);

  const length = round.answer.length;
  const showing = phase < round.shown.length;

  useEffect(() => {
    // The digits were revealed and hidden again behind the intro panel.
    if (!started || !showing) return undefined;
    const t = setTimeout(() => setPhase((p) => p + 1), showMsFor(config, length));
    return () => clearTimeout(t);
  }, [started, showing, phase, config, length]);

  const passed = best >= config.target;
  const finishedRound = dead || won;
  const stars = finishedRound
    ? config.young ? starsForFixed(best, config.target, config.maxLen) : starsFor(best, config.target, false)
    : 0;
  useRecordStars(progress, finishedRound, stars, { correct, wrong: dead ? 1 : 0, score: best });

  const check = () => {
    if (showing || finishedRound || mistake) return;
    const typed = guess.trim();
    if (!typed) return;
    if (typed === round.answer) {
      setBest(length);
      setCorrect((c) => c + 1);
      setGuess('');
      if (length >= config.maxLen) {
        setWon(true);
        return;
      }
      setRound(newRound(config, length + 1));
      setPhase(0);
    } else {
      sfx.wrong();
      setMistake({ asked: round.answer, typed });
    }
  };

  const submit = (event) => {
    event.preventDefault();
    check();
  };

  const askLabel = round.ask === 'first' ? 'the FIRST number' : round.ask === 'second' ? 'the SECOND number' : null;

  return (
    <GameShell
      title="Number Recall"
      blurb={config.mode === 'dual' ? `Hold two numbers. Reach ${config.target} digits.` : `Recall ${config.target} digits to clear this level.`}
      tone="bg-gradient-to-br from-indigo-500 to-violet-700"
      score={length}
      scoreLabel="Digits"
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      immersive
      intro={
        !started
          ? {
              gameId: progress.gameId,
              level: progress.level,
              objective: objectiveFor(config),
              stars: starsOn(progress.gameId, progress.level),
              onStart: () => { if (!config.young) primeKeyboard('numeric'); setStarted(true); }
            }
          : null
      }
      result={
        finishedRound
          ? {
              passed,
              stars,
              headline: passed ? `Level ${progress.level} cleared!` : config.young ? 'Nice try — you can do it!' : 'So close',
              detail: `${best} digits remembered`,
              atEnd: progress.atEnd,
              onNext: progress.advance,
              onRetry: progress.retry
            }
          : null
      }
      footer={
        <p className="text-center text-sm text-ink-500" aria-live="polite">
          {showing
            ? round.shown.length > 1 ? `Number ${phase + 1} of 2 — memorise it…` : config.young ? 'Look carefully…' : 'Memorise it…'
            : askLabel ? `Type ${askLabel}` : config.young ? 'Now tap the number you saw' : 'Now type what you saw'}
        </p>
      }
    >
      {started && !finishedRound && mistake && (
        <RecallMistake
          {...mistake}
          askedLabel={askLabel ? `The ${round.ask} number` : 'The number'}
          onContinue={() => setDead(true)}
        />
      )}

      {/* 2026-12-19 (the user): redesigned — one tall colour card that fills a phone's screen; the level and the
          digit count sit inside it, so the frame's Level card above is not drawn on a phone. */}
      {started && !finishedRound && !mistake && (
        <div className="mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-indigo-600 via-violet-600 to-fuchsia-600 p-5 text-center text-white shadow-[0_18px_40px_-18px_rgba(79,70,229,0.9)] max-sm:flex-1 sm:p-7" data-number-recall>
          <style>{'@keyframes nr-drain{from{width:100%}to{width:0}}'}</style>
          <div className="flex items-center justify-between gap-2 text-[0.7rem] font-black tracking-[0.12em] uppercase">
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25 ring-inset">Level {progress.level}</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25 ring-inset">{length} digits · goal {config.target}</span>
          </div>

          <p key={showing ? `s${phase}` : 'a'} className={`gs-pop mx-auto mt-6 w-fit rounded-full px-5 py-2 text-base font-black shadow-md ${showing ? 'bg-amber-300 text-indigo-950' : 'bg-white text-indigo-700'}`} role="status" aria-live="polite">
            {showing
              ? round.shown.length > 1 ? `👀 ${phase === 0 ? 'First' : 'Second'} number — memorise it` : config.young ? '👀 Look carefully…' : '👀 Memorise it…'
              : askLabel ? `⌨️ Type ${askLabel}` : config.young ? '👉 Tap the number you saw' : '⌨️ Now type what you saw'}
          </p>
          <div className="mx-auto mt-3 h-2 w-44 overflow-hidden rounded-full bg-white/25" aria-hidden>
            {showing && <div key={`${length}-${phase}`} className="h-full rounded-full bg-amber-300" style={{ animation: `nr-drain ${showMsFor(config, length)}ms linear forwards` }} />}
          </div>

          {(showing || !config.young) && (
            <div className="flex min-h-28 flex-1 flex-wrap content-center items-center justify-center gap-2 py-6">
              {(showing ? round.shown[phase] : round.answer).split('').map((d, i) => (
                <span
                  key={`${phase}-${i}`}
                  className={`flex items-center justify-center rounded-2xl font-black tabular-nums transition-colors ${
                    length <= 5 ? 'h-20 w-16 text-5xl' : length <= 8 ? 'h-16 w-11 text-4xl' : 'h-12 w-8 text-2xl'
                  } ${
                    showing
                      ? 'gs-pop bg-white text-indigo-700 shadow-[0_6px_0_rgba(30,27,75,0.35)]'
                      : guess[i] !== undefined ? 'bg-white text-indigo-700 shadow-[0_6px_0_rgba(30,27,75,0.35)]' : 'bg-white/15 text-white/60 ring-2 ring-white/30 ring-inset'
                  }`}
                >
                  {showing ? d : guess[i] ?? '?'}
                </span>
              ))}
            </div>
          )}

          {!showing && config.young && (
            <div className="mt-5 rounded-3xl bg-white p-3">
              <NumberPad value={guess} onChange={setGuess} onSubmit={check} maxLength={length} label="The number you saw" />
            </div>
          )}

          {!showing && !config.young && (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <input
                ref={inputRef}
                // The hide timer's focus() runs before this input is mounted,
                // so it found nothing; focus it as it appears instead.
                autoFocus
                value={guess}
                onChange={(e) => setGuess(e.target.value.replace(/\D/g, '').slice(0, length))}
                inputMode="numeric"
                placeholder="Type the number"
                aria-label={askLabel ? `Type ${askLabel}` : 'The number you saw'}
                autoComplete="off"
                className="min-h-14 w-full min-w-0 rounded-2xl border-0 bg-white px-4 text-center text-2xl font-black tracking-[0.25em] text-indigo-900 shadow-inner outline-none placeholder:text-base placeholder:font-bold placeholder:tracking-normal placeholder:text-indigo-300 focus:ring-4 focus:ring-amber-300"
              />
              <button
                type="submit"
                disabled={!guess}
                className="fp-press min-h-14 w-full rounded-2xl bg-amber-400 text-lg font-black text-indigo-950 shadow-[0_6px_0_rgba(120,53,15,0.55)] disabled:opacity-50"
              >
                Check ✓
              </button>
            </form>
          )}
          {showing && !config.young && <div className="h-[7.25rem]" aria-hidden />}
        </div>
      )}
    </GameShell>
  );
}
