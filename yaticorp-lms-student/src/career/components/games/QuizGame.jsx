import { useEffect, useState, useMemo, useRef } from 'react';
import { Check, X, Lightbulb } from 'lucide-react';
import GameShell from './GameShell';
import useGameProgress, { between, ramp, starsForFixed, starsOn } from './levels';
import useTimedRound from './useTimedRound';
import useRecordStars from './useRecordStars';
import { pickQuestions, remember, recordFor, keyOf } from './questionMemory';
import { keepDeck, keptDeck } from './stickySeed.js';
import { useMascot } from '../../mascot/useMascot';
import useAnswerReveal from './useAnswerReveal';

const shuffle = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/**
 * One quiz engine, four games.
 *
 * They differ only in what a question looks like and how the prompt is drawn —
 * deck building, scoring, the reveal after an answer and the level verdict are
 * identical. Written once so the four cannot drift apart.
 *
 * Difficulty picks which questions can appear; the level inside that band sets
 * how many are asked and how many must be right to move up.
 */
const configFor = (levelNo, ageBand) => ({
  count: between(5, 12, levelNo),
  passMark: between(3, 10, levelNo),
  // A clock, because an untimed quiz is a worksheet. Generous at level 1 and
  // tight by level 20 — and longer still for young readers (2026-11-13).
  seconds: Math.round(between(90, 45, levelNo) * (YOUNG_TIME[ageBand] || 1))
});

/**
 * Age bands (progress.ageBand, levels.js). The young ones read slowly and tap
 * with less precision: more time, bigger buttons and, for Classes 1–2, three
 * choices instead of four. No band (null) plays as it always has.
 */
const WRONG_WITH_EXPLAIN_MS = 2600;
const YOUNG_TIME = { foundation: 2, developing: 1.5 };
const isYoung = (band) => band === 'foundation' || band === 'developing';
const MAX_OPTIONS = { foundation: 3 };

/** At most `max` options, always keeping the answer. */
const trimOptions = (q, max) => {
  if (!max || q.options.length <= max) return q.options;
  return [q.answer, ...shuffle(q.options.filter((o) => o !== q.answer)).slice(0, max - 1)];
};

export default function QuizGame({ gameId, bands, title, tone, questions, renderPrompt, onExit, alternate = false, stage = null, renderOption = null, dark = false }) {
  const progress = useGameProgress(gameId, { bands });
  return (
    <Round
      key={`${progress.level}-${progress.attempt}`}
      progress={progress}
      title={title}
      tone={tone}
      questions={questions}
      renderPrompt={renderPrompt}
      onExit={onExit}
      alternate={alternate}
      stage={stage}
      renderOption={renderOption}
      dark={dark}
    />
  );
}

/*
 * A game may dress the round (2026-11-18, Spelling Fix "attractive, colourful"): `stage` — a className for a coloured
 * stage around the question and answers; `renderOption(option, state)` — the inside of each answer button, state
 * 'idle' | 'right' | 'wrong' | 'dim'. The logic is the same for every game.
 */
// `dark` (2026-11-19, Rising Brains' vocabulary games): a pure-dark screen, the question on a premium card (vx-*).
function Round({ progress, title, tone, questions, renderPrompt, onExit, alternate, stage, renderOption, dark }) {
  const ageBand = progress.ageBand || null;
  const young = isYoung(ageBand);
  const config = configFor(progress.levelNo, ageBand);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [chosen, setChosen] = useState(null);
  const [started, setStarted] = useState(false);
  const mascot = useMascot();
  // A longer pause after a wrong answer when there is a "why" to read.
  const { busy, showWrong, toneOf, state: revealOf } = useAnswerReveal(questions.some((q) => q.explain) ? WRONG_WITH_EXPLAIN_MS : undefined);

  /**
   * The questions for this level.
   *
   * It used to deal a window that rotated with the level number —
   * `pool[(levelNo * size) + i]`. That reads as though consecutive levels must
   * differ, and over a single level they do, but the window wraps a fifteen-
   * question band almost at once: measured across a full band, 94% of
   * everything asked was a repeat, every question came round sixteen to
   * eighteen times, and level four re-asked two of level one's. Answer
   * something correctly and it was back within minutes.
   *
   * Now the deck is chosen from what this student has actually been asked:
   * never-seen questions first, then the ones they have not got right, then
   * whatever has waited longest. The whole band is exhausted before anything
   * returns, and what returns first is what they still get wrong.
   *
   * The shuffle stays, and stays separate: `pickQuestions` decides WHICH
   * questions, the shuffle decides what order they are shown in. Conflating
   * those two is what the old window did wrong.
   *
   * Among questions the memory ranks equal, the ones whose difficulty best
   * fits this level come first, so a band's easiest questions tend to arrive
   * at its first levels and its hardest at its last.
   *
   * Repetition is reduced, not abolished. Thirty levels asking five to twelve
   * questions need two hundred and fifty-five, and a hand-written band holds
   * about forty — so a question can come round again late in a band, but
   * never before everything else in the band and the band above has been
   * asked, and never while it has just been answered correctly.
   */
  const deck = useMemo(() => {
    // Back on a level left unfinished (2026-12-18, the user; ./stickySeed.js): the very deck dealt then, in its order.
    const kept = keptDeck();
    if (kept?.length) {
      const byKey = new Map(questions.map((q) => [keyOf(q), q]));
      const again = kept.map(([k, tierShift, fromBand]) => (byKey.has(k) ? { ...byKey.get(k), ...(tierShift ? { tierShift, fromBand } : {}) } : null));
      if (again.every(Boolean)) return again;
    }
    const keep = (dealt) => { keepDeck(dealt.map((q) => [keyOf(q), q.tierShift || 0, q.fromBand || 0])); return dealt; };
    /** `count` questions from `questions` for this level: see above. */
    function deal(questions, count) {
      const config = { count };   // the share this kind gets, in place of the level's whole count
      const band = progress.difficulty;
      const graded = questions.filter((q) => (q.level || 1) === band);
      let pool = graded.length ? graded : questions;
      if (!pool.length) return [];

      // Once this band has nothing unseen left to fill a level, borrow from the
      // band above — its easiest questions first, which is the natural next
      // step anyway. The top band, having no band above, borrows the hardest
      // of the band below. Borrowed questions are still fresh, and a fresh
      // question beats a repeat.
      if (graded.length) {
        const record = recordFor(progress.gameId, band);
        const unseen = graded.filter((q) => !record[keyOf(q)]).length;
        if (unseen < config.count) {
          const neighbour = band < 3 ? band + 1 : band - 1;
          const shift = band < 3 ? 1 : -1;
          // Tagged with the band they came from, so the memory files them
          // there: asked now, they must count as seen when that band arrives.
          const borrowed = questions
            .filter((q) => (q.level || 1) === neighbour)
            .map((q) => ({ ...q, tierShift: shift, fromBand: neighbour }));
          pool = [...graded, ...borrowed];
        }
      }

      // Each level climbs (asked 2026-11-05: "after the next level, harden it —
      // don't keep the same thing through every level"): a band is a hundred
      // levels long, so its own questions alone feel flat. From the band's
      // first step a growing share — up to half by its last — comes from the
      // band above, the next band's easiest first.
      const up = band < 3 && graded.length
        ? questions.filter((q) => (q.level || 1) === band + 1).map((q) => ({ ...q, tierShift: 1, fromBand: band + 1 }))
        : [];
      const harder = Math.min(up.length, Math.round(config.count * 0.5 * ramp(progress.levelNo)));
      const own = pickQuestions(pool, config.count - harder, progress.gameId, band, ramp(progress.levelNo));
      const taken = new Set(own.map(keyOf));
      const lift = pickQuestions(up.filter((q) => !taken.has(keyOf(q))), harder, progress.gameId, band, 1);
      return [...own, ...lift];
      // No `attempt` dependency: QuizGame keys this component on level and
      // attempt, so a retry remounts it and the record is re-read on the way in.
      // The retry therefore leads with whatever was missed, without this memo
      // having to watch for it.
    }

    // A game that mixes kinds of question (`alternate`, each question's
    // `kind`) deals each kind its share and takes turns: one of each, in turn.
    if (alternate) {
      const kinds = [...new Set(questions.map((q) => q.kind))];
      const hands = kinds.map((k, i) => shuffle(deal(questions.filter((q) => q.kind === k), Math.floor(config.count / kinds.length) + (i < config.count % kinds.length ? 1 : 0))));
      const out = [];
      for (let i = 0; out.length < hands.flat().length; i += 1) hands.forEach((h) => h[i] && out.push(h[i]));
      return keep(out);
    }
    return keep(shuffle(deal(questions, config.count)));
  }, [questions, alternate, progress.difficulty, progress.levelNo, progress.gameId, config.count]);


  const { seconds, over: timeUp } = useTimedRound(config.seconds, started);
  const current = deck[index];
  const finished = index >= deck.length;
  const over = finished || timeUp;
  const passMark = Math.min(config.passMark, deck.length);
  const passed = score >= passMark;
  // Graded against the deck, not 1.5x the pass mark: from step eight the pass
  // mark is more than two-thirds of the deck, and a perfect score capped at
  // two stars.
  const stars = over ? starsForFixed(score, passMark, deck.length) : 0;
  // Real counts for the adaptive engine (adaptive.js): accuracy weighs most.
  useRecordStars(progress, over, stars, { correct: score, wrong, hints: 0, score, limitMs: config.seconds * 1000 });
  // Read by the wrong-answer pause when it ends: if the clock ran out meanwhile, the round stays where it stopped.
  const overRef = useRef(over);
  useEffect(() => { overRef.current = over; }, [over]);

  // Options shuffled per question, so the right answer is not always in the
  // same place when a question comes round again.
  // Classes 1–2 see three choices, the answer always among them.
  const options = useMemo(() => (current ? shuffle(trimOptions(current, MAX_OPTIONS[ageBand])) : []), [current, ageBand]);
  const answered = chosen !== null || busy;
  const longest = options.reduce((n, o) => Math.max(n, String(o).length), 0);
  // Short answers (numbers, single words) sit two to a row even on a phone, so all four fit without scrolling.
  const pairUp = options.length % 2 === 0 && longest <= 8;

  const answer = (value) => {
    if (chosen !== null || busy || over) return;
    const right = value === current.answer;
    if (right) {
      setChosen(value);
      setScore((s) => s + 1);
    } else {
      setWrong((n) => n + 1);
      // The buzz, the pick red and the right answer green (its note in the footer), a pause, then the next question.
      showWrong(value, current.answer, () => {
        if (!overRef.current) setIndex((i) => i + 1);
      });
    }
    // Recorded as it happens rather than at the end of the round, so a student
    // who abandons a level half-way still keeps credit for what they answered.
    // Filed under the question's own band (a borrowed one carries it).
    remember(progress.gameId, progress.difficulty, current, right);
    // The one quiz in the Career Path that marks each answer as it is given.
    mascot.quizAnswer(right);
  };

  return (
    <GameShell
      title={title}
      blurb={`Get ${Math.min(config.passMark, deck.length)} of ${deck.length} right to clear this level.`}
      tone={tone}
      score={`${score}/${deck.length}`}
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      seconds={started ? seconds : undefined}
      intro={
        !started
          ? {
              gameId: progress.gameId,
              level: progress.level,
              objective: `Answer ${passMark} of ${deck.length} correctly.`,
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
              detail: timeUp && !finished
                ? `Time ran out at ${score} correct`
                : `${score} correct`,
              atEnd: progress.atEnd,
              onNext: progress.advance,
              onRetry: progress.retry
            }
          : null
      }
      footer={
        answered && current?.note && !current?.explain ? (
          <p className="flex items-center justify-center gap-1.5 text-center text-sm text-ink-500">
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            {current.note}
          </p>
        ) : (
          <p className="text-center text-sm text-ink-500">
            Question {Math.min(index + 1, deck.length)} of {deck.length}
          </p>
        )
      }
    >
      {started && !over && (
        <div className={`mx-auto w-full max-w-md min-w-0 text-center ${stage || ''} ${dark ? `vx-quiz flex flex-col justify-start max-sm:flex-1 ${{ 'sentence-gap': 'vx-t1', 'tense-pick': 'vx-t2' }[progress.gameId] || 'vx-t0'}` : ''}`}>
          {dark && <p className="mb-2 max-sm:mt-1 text-xs font-black tracking-[0.16em] text-violet-600 uppercase">Question {index + 1} of {deck.length}</p>}
          <div className={dark ? 'vx-card flex flex-col justify-center px-4 py-8 sm:px-6' : ''}>
          {current.picture && (
            <div className={`mb-3 leading-none select-none ${young ? 'text-7xl sm:text-8xl' : 'text-6xl'}`} aria-hidden="true">
              {current.picture}
            </div>
          )}
          {renderPrompt(current)}
          </div>

          <div className={`mt-5 grid gap-2 sm:mt-6 sm:gap-2.5 ${renderOption ? `grid-cols-1 gap-3 ${options.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}` : `${pairUp ? 'grid-cols-2' : ''} ${young ? (options.length === 3 && longest <= 12 ? 'sm:grid-cols-3' : longest > 24 ? '' : 'sm:grid-cols-2') : 'sm:grid-cols-2'}`}`}>
            {options.map((option) => {
              const isAnswer = option === current.answer;
              const picked = chosen === option;
              const show = chosen !== null;
              return (
                <button
                  key={String(option)}
                  type="button"
                  onClick={() => answer(option)}
                  disabled={show || busy}
                  className={renderOption ? `fp-press relative block w-full min-w-0 rounded-2xl text-center transition-all ${revealOf(option) === 'wrong' ? 'gs-wrong' : ''}` : dark ? `vx-opt fp-press relative flex min-h-16 min-w-0 items-center justify-center gap-2 px-3 py-2 text-center text-lg [overflow-wrap:anywhere] ${{ right: 'vx-right gs-right', wrong: 'vx-wrong gs-wrong', dim: 'vx-dim', idle: '' }[revealOf(option) || (show && isAnswer ? 'right' : show && picked ? 'wrong' : show ? 'dim' : 'idle')] || ''}` : `fp-press flex min-w-0 items-center justify-center gap-2 rounded-2xl px-3 text-center font-black [overflow-wrap:anywhere] ${young ? 'min-h-16 py-2 text-lg sm:text-xl' : 'min-h-14 py-2 text-base'} ring-1 transition-all ring-inset ${toneOf(option)} ${
                    busy
                      ? 'bg-surface-50 text-ink-900 ring-line-200'
                      : show && isAnswer
                      ? 'bg-emerald-50 text-emerald-800 ring-emerald-300'
                      : show && picked
                        ? 'bg-rose-50 text-rose-700 ring-rose-300'
                        : show
                          ? 'bg-surface-50 text-ink-400 ring-line-200'
                          : 'bg-surface-50 text-ink-900 ring-line-200 hover:bg-journey-50 hover:ring-journey-300'
                  }`}
                >
                  {renderOption ? renderOption(option, revealOf(option) || (show && isAnswer ? 'right' : show && picked ? 'wrong' : show ? 'dim' : 'idle'), options.indexOf(option)) : <>
                  {dark && <span className="vx-key">{'ABCD'[options.indexOf(option)]}</span>}
                  {show && isAnswer && <Check className="h-4 w-4 shrink-0" strokeWidth={3} />}
                  {show && picked && !isAnswer && <X className="h-4 w-4 shrink-0" strokeWidth={3} />}
                  {option}</>}
                </button>
              );
            })}
          </div>

          {answered && current.explain && (
            <p className={`mt-4 flex items-start justify-center gap-1.5 rounded-xl px-3 py-2 text-left ring-1 ring-inset bg-amber-50 text-amber-900 ring-amber-200 ${young ? 'text-base' : 'text-sm'}`}>
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>{current.explain}</span>
            </p>
          )}

          {chosen !== null && (
            <button
              type="button"
              onClick={() => {
                setChosen(null);
                setIndex((i) => i + 1);
              }}
              className={dark ? 'vx-cta fp-press mt-5 min-h-12 w-full px-6 text-base' : 'fp-press mt-5 min-h-11 rounded-xl bg-gradient-to-r from-journey-500 to-indigo-600 px-6 text-sm font-black text-white'}
            >
              {index + 1 === deck.length ? 'See result' : 'Next question'}
            </button>
          )}
        </div>
      )}
    </GameShell>
  );
}
