import { useState } from 'react';
import { Flame } from 'lucide-react';
import GameShell from './GameShell';
import useGameProgress, { starsCap, starsFor, starsOn } from './levels';
import useTimedRound from './useTimedRound';
import useRecordStars from './useRecordStars';
import useAnswerReveal from './useAnswerReveal';
import useFresh from './useFresh';
import { sprintConfig, sprintQuestion, fmt } from '../../data/bands/math';

/**
 * What a sprint asks, by age band (data/bands/math.js, 2026-11-13): Classes 1–2 count pictures and add or take away
 * within 20 — never ×; Classes 3–5 work to 100 with times tables and simple ÷; 6–8 meet negatives and two-step
 * sums; 9–10 order of operations and squares; 11–12 percentages of, powers, roots and brackets. The band's own
 * level (difficulty, step) climbs inside that, so every age gets the roller coaster without leaving its syllabus.
 */
const OBJECTIVE = {
  foundation: (t) => `Count and add! Tap the right number. Get ${t} right.`,
  developing: (t) => `Add, take away, times and share. Get ${t} right before time runs out.`,
  intermediate: (t) => `Negatives and two-step sums. Get ${t} right before time runs out.`,
  analytical: (t) => `× and ÷ before + and −, brackets first. Get ${t} right before time runs out.`,
  advanced: (t) => `Percentages, powers, roots and brackets. Get ${t} right before time runs out.`
};

/** ⚡ Math & speed: as many correct answers as you can before time runs out. */
export default function MathSprint({ onExit }) {
  const progress = useGameProgress('math-sprint');
  return (
    <Round
      key={`${progress.level}-${progress.attempt}`}
      progress={progress}
      onExit={onExit}
    />
  );
}

/** One picture item; `crossed` ones are being taken away. */
function Thing({ emoji, crossed }) {
  return (
    <span className={`relative inline-flex h-10 w-10 items-center justify-center text-3xl leading-none sm:h-11 sm:w-11 sm:text-4xl ${crossed ? 'opacity-40' : ''}`} aria-hidden="true">
      {emoji}
      {crossed && <span className="absolute inset-0 flex items-center justify-center text-3xl font-black text-rose-600">✕</span>}
    </span>
  );
}

function Things({ emoji, n, crossed = 0 }) {
  return (
    <span className="inline-flex max-w-[15rem] flex-wrap justify-center gap-1">
      {Array.from({ length: n }, (_, i) => <Thing key={i} emoji={emoji} crossed={i >= n - crossed} />)}
    </span>
  );
}

/** The pictures for the youngest: a group to count, two groups to join, or one with some crossed out. */
function Picture({ pic }) {
  const label = !pic.op ? `${pic.a} ${pic.emoji}` : pic.op === '+' ? `${pic.a} and ${pic.b} more` : `${pic.a}, take away ${pic.b}`;
  return (
    <div role="img" aria-label={label} className="mx-auto mb-4 flex flex-wrap items-center justify-center gap-3 rounded-3xl bg-amber-50 p-3 ring-1 ring-amber-200 ring-inset">
      {!pic.op && <Things emoji={pic.emoji} n={pic.a} />}
      {pic.op === '+' && (
        <>
          <Things emoji={pic.emoji} n={pic.a} />
          <span className="text-3xl font-black text-amber-700">+</span>
          <Things emoji={pic.emoji} n={pic.b} />
        </>
      )}
      {pic.op === '−' && <Things emoji={pic.emoji} n={pic.a} crossed={pic.b} />}
    </div>
  );
}

function Round({ progress, onExit }) {
  const config = sprintConfig(progress.ageBand, progress.difficulty, progress.levelNo);
  const young = config.band === 'foundation';
  const fresh = useFresh();
  const [question, setQuestion] = useState(() => fresh(() => sprintQuestion(config)));
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [streak, setStreak] = useState(0);
  const [flash, setFlash] = useState(null);
  const [started, setStarted] = useState(false);
  // Long enough to read why: the right answer and one line of working stay up after a miss.
  const { busy, showWrong, toneOf } = useAnswerReveal(young ? 2400 : 2000);
  const { seconds, over } = useTimedRound(config.seconds, started, score >= starsCap(config.target));

  const passed = score >= config.target;
  const stars = over ? starsFor(score, config.target) : 0;
  useRecordStars(progress, over, stars, { correct: score, wrong, hints: 0, score, limitMs: config.seconds * 1000 });

  const answer = (value) => {
    if (over || busy) return;
    const next = () => setQuestion(fresh(() => sprintQuestion(config)));
    if (value === question.answer) {
      setScore((s) => s + 1);
      setStreak((s) => s + 1);
      setFlash('right');
      next();
      setTimeout(() => setFlash(null), 300);
    } else {
      // A wrong answer costs the streak, never the score. The pick red, the right answer green and why, then on.
      setStreak(0);
      setWrong((w) => w + 1);
      showWrong(value, question.answer, next);
    }
  };

  return (
    <GameShell
      title="Math Sprint"
      blurb={`Reach ${config.target} correct before the clock runs out.`}
      tone="bg-gradient-to-br from-amber-500 to-orange-600"
      score={score}
      seconds={seconds}
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      intro={
        !started
          ? {
              gameId: progress.gameId,
              level: progress.level,
              objective: OBJECTIVE[config.band](config.target),
              seconds: config.seconds,
              stars: starsOn(progress.gameId, progress.level),
              onStart: () => setStarted(true)
            }
          : null
      }
      result={
        over
          ? {
              passed,
              stars,
              headline: passed ? `Level ${progress.level} cleared!` : 'So close',
              detail: `${score} correct`,
              atEnd: progress.atEnd,
              onNext: progress.advance,
              onRetry: progress.retry
            }
          : null
      }
      footer={
        <p className="flex items-center justify-center gap-1.5 text-center text-sm text-ink-500">
          <Flame className={`h-3.5 w-3.5 ${streak >= 3 ? 'text-orange-500' : 'text-ink-300'}`} />
          {streak >= 3 ? `${streak} in a row` : 'Answer correctly to build a streak'}
        </p>
      }
    >
      {/* 2026-12-19 (the user: "too basic — professional, premium"): a midnight card with a gold accent. The streak,
          the count towards the target and its bar on top; the sum on a glass panel; lettered answer keys below. */}
      {started && !over && (
        <div className="relative mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-[2rem] bg-[#0b1026] p-5 text-center text-white shadow-[0_28px_60px_-26px_rgba(79,70,229,0.95)] ring-1 ring-white/10 max-sm:flex-1 sm:p-7" data-math-sprint>
          <span aria-hidden className="pointer-events-none absolute -top-24 -left-20 size-64 rounded-full bg-indigo-500/35 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -right-24 -bottom-24 size-72 rounded-full bg-amber-400/20 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/70 to-transparent" />

          <div className="relative flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black ring-1 ring-inset ${streak >= 3 ? 'bg-gradient-to-r from-orange-500 to-amber-400 text-slate-950 ring-amber-200' : 'bg-white/[0.07] text-white/75 ring-white/15'}`}>
              <Flame className="h-3.5 w-3.5" /> {streak >= 3 ? `${streak} in a row` : 'Streak'}
            </span>
            <span className="rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-black tabular-nums ring-1 ring-white/15 ring-inset">
              <span className="text-amber-300">{score}</span><span className="text-white/50"> / {config.target}</span>
            </span>
          </div>
          <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Towards the target" aria-valuemin={0} aria-valuemax={config.target} aria-valuenow={Math.min(score, config.target)}>
            <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 transition-[width] duration-300 ease-out" style={{ width: `${Math.min(100, (score / config.target) * 100)}%` }} />
          </div>

          <div className={`relative mt-5 flex flex-1 flex-col items-center justify-center rounded-3xl bg-white/[0.06] px-4 py-7 ring-1 backdrop-blur transition-colors ring-inset ${flash === 'right' ? 'ring-emerald-400/80' : 'ring-white/12'}`}>
            <span className="mb-3 text-[0.62rem] font-black tracking-[0.3em] text-amber-200/80 uppercase">{question.kind === 'count' ? 'Count' : 'Solve'}</span>
            {question.pic && <Picture pic={question.pic} />}
            <p
              className={`bg-clip-text font-black break-words text-transparent tabular-nums transition-colors ${question.kind === 'count' ? 'text-3xl' : question.text.length > 16 ? 'text-2xl min-[400px]:text-3xl sm:text-4xl' : 'text-4xl min-[400px]:text-5xl sm:text-6xl'} ${
                flash === 'right' ? 'bg-gradient-to-b from-emerald-200 to-emerald-400' : 'bg-gradient-to-b from-white via-amber-100 to-amber-300'
              }`}
            >
              {question.text}
            </p>
          </div>
          <p className="relative mt-3 min-h-5 text-sm font-bold text-rose-300" role="status" aria-live="polite">
            {busy ? `It's ${fmt(question.answer)}. ${question.explain}` : ''}
          </p>
          <div className={`relative mt-2 grid gap-3 ${question.options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {question.options.map((option, i) => (
              <button
                key={option}
                type="button"
                onClick={() => answer(option)}
                disabled={busy}
                className={`fp-press relative flex items-center justify-center rounded-2xl bg-gradient-to-b from-white/[0.14] to-white/[0.05] font-black text-white shadow-[0_5px_0_rgba(0,0,0,0.5)] ring-1 ring-white/20 transition-all ring-inset tabular-nums active:translate-y-0.5 ${young ? 'min-h-20 text-4xl' : 'min-h-16 text-2xl'} ${busy ? '' : 'hover:ring-amber-300/80'} ${toneOf(option)}`}
              >
                <span aria-hidden className="absolute top-1.5 left-2 grid size-5 place-items-center rounded-full bg-amber-300 text-[0.6rem] font-black text-slate-950">{'ABCD'[i]}</span>
                {fmt(option)}
              </button>
            ))}
          </div>
        </div>
      )}
    </GameShell>
  );
}
