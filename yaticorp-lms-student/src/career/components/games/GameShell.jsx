import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext as LmsAuthContext } from '../../../context/AuthContext';
import { ArrowLeft, Brain, Layers, Pause, Play, RotateCcw, Star, Target, Timer, Trophy, Zap } from 'lucide-react';
import { LevelIntro, LevelResult } from './LevelPanels';
import HowToPlay from './HowToPlay';
import MissionArt from '../plan/MissionArt';
import GameWinScreens from '../../../components/GameWinScreens';
import { starsForGame, starsOn, gameXpTable, GAME_XP } from './levels';
import { useReportPlaying } from './playClock';
import { pickRival, rivalSeconds, timeText } from './rivalNames';
import { useGroupPlay } from './groupPlay.js';
import GroupLevelResult from './GroupLevelResult';

/**
 * The frame every game sits in: who you are playing, how you are doing, which
 * band you chose, and how far up it you have climbed.
 *
 * Difficulty is a dropdown here rather than three buttons on the hub card, so
 * a student picks a band once they are already in the game — and inside the
 * band the level rises by being earned, not by being chosen.
 *
 * Shared so twelve games cannot drift into twelve ideas of where the score
 * lives or what "back" does.
 */

/**
 * A game reports its score either as "done/needed" — a figure out of a fixed
 * maximum, read straight out of the string, which gets a progress bar here
 * without the game having to pass one — or as a plain figure. A plain figure
 * gets no bar and no target: what it is worth is said once, on the result
 * screen, as stars. While the level is being played the student sees the
 * score and the clock and nothing that grades them mid-round.
 *
 * Drawn in the game's own colour rather than green, because for a few games
 * the number counts moves spent rather than points won, and a green bar
 * filling up would congratulate a student for running out.
 */
const meterFrom = (score) => {
  const m = /^(\d+)\/(\d+)$/.exec(String(score ?? ''));
  if (!m) return null;
  const [, done, needed] = m;
  if (Number(needed) <= 0) return null;
  return Math.min(100, (Number(done) / Number(needed)) * 100);
};

/**
 * One cell of the console: what it is, then what it says.
 *
 * The label is the whole point. Four identical pills carrying four different
 * numbers meant reading all of them to find the one you wanted.
 */
function Readout({ label, value, icon: Icon, urgent = false, gold = false }) {
  return (
    <div
      className={`flex min-w-[4.5rem] flex-col items-center justify-center px-3.5 py-2 transition-colors ${
        urgent ? 'bg-rose-100' : gold ? 'bg-amber-50' : ''
      }`}
    >
      <span className="flex items-center gap-1 text-[0.55rem] font-black tracking-[0.14em] text-slate-500 uppercase">
        {Icon && <Icon className="h-2.5 w-2.5" />}
        {label}
      </span>
      <span className={`text-lg leading-tight font-black tabular-nums ${urgent ? 'text-rose-600' : gold ? 'text-amber-600' : 'text-[#1b2456]'}`}>
        {value}
      </span>
    </div>
  );
}

/** One card in the right rail: an icon, a label, and one figure. */
function RailCard({ tint, icon: Icon, iconTint, label, value }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 ring-1 ring-inset ${tint}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${iconTint}`}>
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.62rem] font-black tracking-[0.1em] text-ink-500 uppercase">{label}</span>
        <span className="block text-base leading-tight font-black text-ink-900 tabular-nums">{value}</span>
      </span>
    </div>
  );
}

/** Three stars, filled as far as this level has been earned. */
function StarRow({ earned, large = false }) {
  return (
    <span className="flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={`${large ? 'h-5 w-5' : 'h-4 w-4'} ${n <= earned ? 'fill-amber-400 text-amber-400' : 'fill-line-200 text-line-200'}`}
        />
      ))}
    </span>
  );
}

/* ── The premium variant ────────────────────────────────────────────────────
   Opt-in (variant="premium"): separate metric cards in the header, a wider
   central board, and reward cards that fold under the board on smaller
   screens instead of disappearing. */

const roundBtn =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#1b2456] shadow-[0_1px_2px_rgba(27,36,86,0.08),0_6px_16px_-6px_rgba(76,58,180,0.25)] ring-1 ring-[#e4e1f5] ring-inset transition hover:-translate-y-0.5 hover:text-violet-600 hover:ring-violet-200 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-violet-500';

/** One header metric: icon, small label, large figure; the clock adds a draining bar. */
function Metric({ icon: Icon, label, value, iconTint, urgent = false, pct = null, animateKey }) {
  return (
    <div
      className={`relative flex min-w-0 items-center justify-center gap-2 overflow-hidden rounded-2xl px-2 py-2 min-[400px]:gap-2.5 min-[400px]:px-3 min-[400px]:py-2.5 sm:justify-start ring-1 ring-inset transition-colors duration-300 sm:min-w-[7.25rem] sm:px-3.5 ${
        urgent ? 'gs-urgent bg-rose-50 ring-rose-200' : 'bg-white ring-[#e4e1f5]'
      } shadow-[0_1px_2px_rgba(27,36,86,0.06),0_6px_16px_-8px_rgba(27,36,86,0.14)]`}
    >
      <span
        className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors min-[400px]:flex ${urgent ? 'bg-rose-100 text-rose-600' : iconTint}`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 leading-none">
        <span className="block truncate text-[0.6rem] font-bold tracking-[0.12em] text-slate-500 uppercase">{label}</span>
        <span
          key={animateKey}
          className={`mt-1 block text-lg font-extrabold tabular-nums sm:text-xl ${animateKey !== undefined ? 'gs-num' : ''} ${
            urgent ? 'text-rose-600' : 'text-[#1b2456]'
          }`}
        >
          {value}
        </span>
      </span>
      {pct !== null && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-slate-100">
          <span
            className={`block h-full rounded-r-full transition-[width,background-color] duration-1000 ease-linear ${urgent ? 'bg-rose-500' : 'bg-violet-500'}`}
            style={{ width: `${pct}%` }}
          />
        </span>
      )}
    </div>
  );
}

/** A reward card in the premium rail. */
function RewardCard({ tint, iconBox, icon: Icon, label, value }) {
  return (
    <div
      className={`flex min-h-[4.25rem] items-center gap-3 rounded-2xl px-3.5 py-3 sm:min-h-[5.25rem] sm:gap-3.5 sm:px-4 sm:py-3.5 ring-1 ring-inset transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(27,36,86,0.3)] ${tint}`}
    >
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm ring-1 ring-white/60 ring-inset ${iconBox}`}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.62rem] font-bold tracking-[0.12em] text-slate-500 uppercase">{label}</span>
        <span className="mt-1 block text-xl leading-none font-extrabold text-[#1b2456] tabular-nums sm:text-2xl">{value}</span>
      </span>
    </div>
  );
}

/**
 * Paused (2026-11-14): the board is covered — nothing on it can be read or tapped — until Resume. A game that offers
 * pause passes `paused` and `onPause` (a toggle) and stops its own clocks while paused.
 */
function PauseCover({ onResume }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-2xl bg-white/95 backdrop-blur-sm" role="dialog" aria-label="Paused">
      <p className="text-lg font-black text-[#1b2456]">Paused</p>
      <button type="button" onClick={onResume} className="fp-press inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-black text-white" autoFocus>
        <Play className="h-4 w-4" /> Resume
      </button>
    </div>
  );
}

export default function GameShell({
  title,
  blurb: _blurb, // kept in the props: the objective goes on the briefing, not the header
  tone,
  score,
  scoreLabel = 'Score',
  seconds,
  totalSeconds,
  best,
  progress,
  // onRestart is still passed by the games but no longer drawn here (2026-12-19, the user: two "try again" buttons on
  // the result screen — the header's round arrow and the card's button; only the card's stays).
  onExit,
  intro,
  result,
  children,
  footer: _footer, // the long in-game line: left out, the How to play box is kept short (2026-11-14)
  variant: _variant, // kept so callers need not change; every game uses the standard header now
  paused = false,
  pauseCover = true,   // false: the game draws its own cover (Math Runner, whose frame runs past the board's padding)
  onPause,
  barSlot = null, // 2026-12-19 (the user, Arrow Escape): on a phone, drawn in the slim row in place of the score chip (its hearts)
  immersive = false, // 2026-12-19 (the user): on a phone the game takes the whole screen — no Level/score card above it
  outline = true, // 2026-12-19 (the user): a dark board has a lit outline round the play area; a game with its own frame (chess) turns it off
  dark = false // 2026-11-19 (Pipe Flow): on a phone the board is a full-width, pure-dark game screen, no card around it
}) {
  // 2026-11-19 (the user): every game, Master Minds' too, uses the same header — the colourful band of Rising Brains.
  const premium = false;
  // Young Thinkers (Classes 1–5): the in-game How to play is left out below desktop width.
  const youngThinker = progress?.ageBand === 'foundation' || progress?.ageBand === 'developing';
  // Rising Brains (Classes 6–10, 2026-11-18, the user): no How to play on the game page at all — the intro's demo shows it.
  const risingBrain = progress?.ageBand === 'intermediate' || progress?.ageBand === 'analytical';
  // Master Minds (Classes 11–12, 2026-11-19, the user): no How to play on a phone — the game board takes its place.
  const masterMind = progress?.ageBand === 'advanced';
  // Neither the briefing nor the result: the level is being played, and only
  // this counts against the day's play time (see playClock.js).
  // In a room (2026-11-26, ./groupPlay.js): the room's own verdict and clock, no solo celebration, no way out but the room's.
  const group = useGroupPlay();
  // In a room there is no briefing and no demo (2026-12-01, the user: "no demo, no level — the game starts at once"):
  // the level's own Start is pressed for the player as soon as it is drawn.
  const autoStart = group && intro?.onStart ? intro.onStart : null;
  useEffect(() => { if (autoStart) autoStart(); }, [autoStart]);
  useReportPlaying(!group && !intro && !result);

  /* After a cleared level (2026-11-17, the user): the student's own time, and another player's quicker one to aim at —
     "You finished in 1 min · Ananya completed this in 50 seconds" — a different Indian first name each time. */
  const user = useContext(LmsAuthContext)?.user;
  const firstName = String(user?.name || user?.firstName || '').trim().split(/\s+/)[0];
  const playing = !intro && !result;
  const startedAt = useRef(null);
  const [took, setTook] = useState(null);
  /* Keyed on whether a result is showing, not on the result object: games hand over a new
     result object on every render, which used to cancel the pending time before it landed
     (2026-11-18, the user: the celebration showed no times). */
  const hasResult = Boolean(result);
  const passedNow = Boolean(result?.passed);
  useEffect(() => {
    if (playing) { if (startedAt.current === null) startedAt.current = Date.now(); return; }
    if (!hasResult || startedAt.current === null) return;
    const secs = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    startedAt.current = null;
    const rival = passedNow ? { name: pickRival(firstName), secs: rivalSeconds(secs) } : null;
    setTook({ secs, rival });
  }, [playing, hasResult, passedNow]); // eslint-disable-line react-hooks/exhaustive-deps
  if (intro && took !== null) setTook(null); // a new level's briefing: forget the last time
  const times = result?.passed && took?.rival
    ? { mine: timeText(took.secs), other: `${took.rival.name} completed this in ${timeText(took.rival.secs)}`, otherName: took.rival.name, otherTime: timeText(took.rival.secs) }
    : null;
  const finishLine = times;

  /* A cleared level gets the full-screen celebration (GameCelebration), once
     each time a result arrives, until it is closed or Next level is pressed.
     Reset whenever the result comes or goes: adjusted while rendering, since
     a game hands over a new result object on every render. */
  const [cheerClosed, setCheerClosed] = useState(false);
  const [hadResult, setHadResult] = useState(Boolean(result));
  const [cheerXp, setCheerXp] = useState(null);
  if (Boolean(result) !== hadResult) {
    setHadResult(Boolean(result));
    setCheerClosed(false);
    setCheerXp(null);
  }
  const cheering = !group && Boolean(result?.passed) && !cheerClosed;
  // The XP the server pays for the level's stars arrives a moment later: it
  // goes on the celebration (and the games page holds its toast back).
  const gameId = progress?.gameId;
  useEffect(() => {
    if (!cheering) return undefined;
    const onXp = (e) => { if (!gameId || e.detail?.gameId === gameId) setCheerXp(e.detail?.xp || null); };
    window.addEventListener(GAME_XP, onXp);
    return () => window.removeEventListener(GAME_XP, onXp);
  }, [cheering, gameId]);

  /* What this level is worth and what the game has banked. Read here rather
     than passed in by each game, because every game already records both
     through the same store. */
  const earnedHere = progress ? starsOn(progress.gameId, progress.level) : 0;
  const bankedStars = progress ? starsForGame(progress.gameId) : 0;
  // XP still to be had on this level: three stars' worth, less what its best
  // so far has already paid.
  const xpTable = gameXpTable();
  const xpLeft = xpTable ? Math.max(0, (xpTable[3] || 0) - (xpTable[earnedHere] || 0)) : null;

  /* In a group room (2026-12-04, the user: "not like the individual games — white screen, how to play on the left;
     make it how the group games were at first"): the first group games' pattern — no game band, no How to play, the
     game on the room's dark arena panel, its score and time in a slim dark bar. The room's page above carries the
     game's name, the players and the clock. */
  if (group) {
    const chip = 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-black tabular-nums ring-1 ring-white/15 sm:text-sm';
    return (
      <section data-mascot-target="game" data-group-shell className="overflow-hidden rounded-3xl border border-[#4b46b8]/50 bg-[#10142f]/90 text-white shadow-[0_24px_60px_-20px_rgba(0,0,0,.85)]">
        {playing && (score !== undefined || seconds !== undefined || best || onPause) && (
          <div className="flex flex-wrap items-center justify-center gap-2 border-b border-white/10 px-3 py-2.5">
            {score !== undefined && <span className={chip}><span className="font-bold text-white/60 uppercase">{scoreLabel}</span>{score}</span>}
            {seconds !== undefined && <span className={`${chip} ${seconds <= 10 ? 'text-rose-300 ring-rose-400/50' : ''}`}><Timer className="h-3.5 w-3.5" />{seconds}s</span>}
            {best ? <span className={`${chip} text-amber-200`}><Trophy className="h-3.5 w-3.5" />{best}</span> : null}
            {onPause && (
              <button type="button" onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'} data-game-pause className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/15 hover:bg-white/20">
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            )}
          </div>
        )}
        {playing && meterFrom(score) !== null && (
          <div className="h-1 w-full bg-white/10" role="presentation">
            <div className="h-full rounded-r-full bg-gradient-to-r from-indigo-400 to-fuchsia-400 transition-[width] duration-500 ease-out" style={{ width: `${meterFrom(score)}%` }} />
          </div>
        )}
        <div className="p-2 sm:p-5">
          {intro ? null : result ? <GroupLevelResult result={result} group={group} /> : (
            <div className={`flex min-h-[16rem] items-center justify-center rounded-[22px] px-3 py-5 sm:min-h-[24rem] sm:px-7 sm:py-8 ${dark ? 'bg-[#05060b]' : 'bg-white text-slate-900 shadow-[0_18px_40px_-24px_rgba(0,0,0,.9)]'}`} data-group-board>
              <div className="gs-inner relative w-full"><div className="gs-zoom lg:[zoom:1.1]">{children}</div>{paused && pauseCover && <PauseCover onResume={onPause} />}</div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // Keep the solo runner's controls over the track, outside its swipe surface.
  if (playing && gameId === 'math-runner') {
    return (
      <>
        <section className="mr-stage" data-mascot-target="game" aria-label={title}>
          <div data-game-bar className="mr-bar">
            <button type="button" onClick={onExit} aria-label="Back to all games"><ArrowLeft strokeWidth={3.5} /></button>
            <div className="mr-level">
              <span>Level {progress.level}</span>
              <span>{scoreLabel} {score}</span>
              <i style={{ width: `${meterFrom(score) ?? 0}%` }} />
            </div>
            {onPause ? (
              <button type="button" data-game-pause onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'}>
                {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
              </button>
            ) : <span />}
          </div>
          {children}
        </section>
        {!risingBrain && (
          <aside className={youngThinker ? 'hidden xl:block' : masterMind ? 'hidden sm:block' : ''}>
            <HowToPlay gameId={gameId} compact />
          </aside>
        )}
      </>
    );
  }

  if (premium) {
    const playing = !intro && !result;
    const levelLabel = 'Level'; // no easy / medium / hard shown (2026-11-17, the user)
    const timePct = seconds !== undefined && totalSeconds ? Math.max(0, Math.min(100, (seconds / totalSeconds) * 100)) : null;
    const rewards = (
      <>
        <RewardCard
          tint="bg-gradient-to-br from-amber-50 to-white ring-amber-100"
          iconBox="bg-amber-400 text-white"
          icon={Star}
          label="Stars on offer"
          value={<StarRow earned={earnedHere} large />}
        />
        {xpLeft !== null && (
          <RewardCard
            tint="bg-gradient-to-br from-violet-50 to-white ring-violet-100"
            iconBox="bg-violet-500 text-white"
            icon={Zap}
            label="XP still on offer"
            value={xpLeft ? <>{xpLeft} <span className="text-sm font-bold text-violet-500">XP</span></> : 'All earned'}
          />
        )}
        <RewardCard
          tint="bg-gradient-to-br from-sky-50 to-white ring-sky-100"
          iconBox="bg-sky-500 text-white"
          icon={Trophy}
          label="Stars in this game"
          value={bankedStars}
        />
      </>
    );

    return (
      <section
        data-mascot-target="game"
        className="gs-premium overflow-hidden rounded-[28px] border border-[#e6e3f6] bg-gradient-to-br from-[#f5f2ff] via-[#f1f6ff] to-white shadow-[0_1px_2px_rgba(27,36,86,0.05),0_24px_60px_-32px_rgba(76,58,180,0.35)]"
      >
        {/* Header */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[#ebe8f7] bg-white/60 px-3 py-3 backdrop-blur min-[400px]:px-4 min-[400px]:py-4 sm:px-6">
          <button type="button" onClick={onExit} aria-label="Back to all games" className={roundBtn}>
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            {/* Just the game's name on top (2026-11-14, the user): the objective is on the briefing. */}
            <h2 className="text-base leading-snug font-extrabold tracking-tight text-[#1b2456] sm:text-xl lg:text-[1.4rem]">
              {title}
            </h2>
          </div>

          {playing && (
            <div className="order-last grid basis-full grid-cols-3 gap-2 sm:order-none sm:flex sm:basis-auto sm:gap-2.5">
              {progress && (
                <Metric
                  icon={Layers}
                  label={levelLabel}
                  value={progress.level}
                  iconTint="bg-violet-100 text-violet-600"
                  urgent={progress.tier === 'super hard'}
                />
              )}
              {score !== undefined && (
                <Metric icon={Target} label={scoreLabel} value={score} iconTint="bg-emerald-100 text-emerald-600" animateKey={String(score)} />
              )}
              {seconds !== undefined && (
                <Metric
                  icon={Timer}
                  label="Time"
                  value={`${seconds}s`}
                  iconTint="bg-sky-100 text-sky-600"
                  urgent={seconds <= 10}
                  pct={timePct}
                />
              )}
              {best ? <Metric icon={Trophy} label="Best" value={best} iconTint="bg-amber-100 text-amber-600" /> : null}
            </div>
          )}

          {onPause && !intro && !result && (
            <button type="button" onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'} className={roundBtn} data-game-pause>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
        </header>

        {playing && meterFrom(score) !== null && (
          <div className="h-1 w-full bg-[#ebe8f7]" role="presentation">
            <div className="h-full rounded-r-full bg-violet-500 transition-[width] duration-500 ease-out" style={{ width: `${meterFrom(score)}%` }} />
          </div>
        )}

        {!playing ? (
          <div className="p-3 sm:p-6">
            {intro ? (group ? null : <LevelIntro {...intro} tone={tone} />) : <><LevelResult {...result} headline={result.passed && !result.atEnd ? `Level ${progress?.level ?? ''} cleared` : result.headline} tone={tone} finishLine={finishLine} /></>}
            {cheering && (
              <GameWinScreens
                gameId={progress?.gameId}
                title={title}
                level={progress?.level ?? 1}
                secs={took?.secs ?? 0}
                stars={typeof result.stars === 'number' ? result.stars : null}
                xp={cheerXp}
                rival={took?.rival || null}
                ageBand={progress?.ageBand}
                atEnd={result.atEnd}
                onNext={!result.atEnd && result.onNext ? () => { setCheerClosed(true); result.onNext(); } : null}
                onClose={() => setCheerClosed(true)}
                onExit={onExit}
              />
            )}
          </div>
        ) : (
          <div className={dark ? 'bg-[#05060b] p-0 sm:p-6' : 'p-3 min-[400px]:p-4 sm:p-6'}>
            <div className="grid w-full items-start gap-3 sm:gap-5 xl:grid-cols-[14rem_minmax(0,1fr)]">
              {/* Left: how to play — the goal, the steps, the tip, and what to do now (2026-11-14). */}
              {/* Phones and tablets: How to play first, then the board (2026-11-16, the user). */}
              {/* Young Thinkers on a phone or tablet (2026-11-18, the user): no How to play here — the intro's demo shows it. */}
              <aside className={`order-1 xl:order-none ${risingBrain ? 'hidden' : youngThinker ? 'hidden xl:block' : masterMind ? 'max-sm:hidden' : ''}`}>
                <HowToPlay gameId={progress?.gameId} />
              </aside>

              {/* Centre: the board */}
              <div className="order-2 min-w-0 xl:order-none">
                <div className={`gs-board gs-rise flex min-h-[17rem] items-center justify-center ${dark ? `gs-dark ${outline ? 'gs-outline ' : ''}` : ''}rounded-[22px] bg-white px-3 py-5 min-[400px]:px-4 min-[400px]:py-6 sm:rounded-[26px] ring-1 ring-[#e6e3f6] ring-inset shadow-[0_1px_2px_rgba(27,36,86,0.05),0_28px_56px_-30px_rgba(76,58,180,0.4)] sm:min-h-[24rem] sm:px-8 sm:py-9`}>
                  <div className="gs-inner relative w-full"><div className="gs-zoom lg:[zoom:1.15] xl:[zoom:1.25]">{children}</div>{paused && pauseCover && <PauseCover onResume={onPause} />}</div>
                </div>
              </div>

              {/* Right: rewards (a row of three under the board below xl) */}
              {/* Stars and XP on offer are worked out in the background, never shown while playing (2026-11-19, the user). */}
              <aside className="hidden">{rewards}</aside>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Phones, while playing (2026-12-19, the user: "a card on another card — it must feel like one single screen"):
  // the frame runs edge to edge with no border, corners or shadow (.gs-screen).
  return (
    <section data-mascot-target="game" className={`overflow-hidden rounded-3xl border border-line-200 bg-surface shadow-card ${!intro && !result ? 'gs-screen' : ''}`}>
      {/* A sky band in every game, not the game's own colour: the level
          briefing below carries the colour, and the band's job is to hold the
          objective legibly and the target art beside it. */}
      {/* Phones, while playing (2026-12-19, the user: no top card with the game's name and level — the game takes the
          screen): one slim row instead — back, the level's figures as small chips, pause. Desktop keeps the band. */}
      {!intro && !result && (
        <div className={`relative flex items-center gap-2 px-2 pt-2 sm:hidden ${dark ? 'text-white' : 'text-[#1b2456]'}`} data-game-bar>
          <button type="button" onClick={onExit} aria-label="Back to all games" hidden={!!group} className={`fp-press inline-flex h-8 w-8 shrink-0 items-center justify-center ${dark ? 'text-white' : 'text-slate-900'}`}>
            <ArrowLeft className="h-5.5 w-5.5" strokeWidth={2.5} />
          </button>
          <div className={`flex flex-wrap items-center justify-center gap-1.5 text-xs font-black tabular-nums ${barSlot ? 'pointer-events-none absolute inset-x-0' : 'min-w-0 flex-1'}`}>
            {!immersive && progress && <span className={`rounded-full px-2.5 py-1 ${dark ? 'bg-white/10' : 'bg-violet-50 ring-1 ring-violet-100 ring-inset'}`}>Level {progress.level}</span>}
            {!barSlot && !immersive && score !== undefined && <span className={`rounded-full px-2.5 py-1 ${dark ? 'bg-white/10' : 'bg-violet-50 ring-1 ring-violet-100 ring-inset'}`}>{scoreLabel} {score}</span>}
            {seconds !== undefined && <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${seconds <= 10 ? 'bg-rose-100 text-rose-600' : dark ? 'bg-white/10' : 'bg-violet-50 ring-1 ring-violet-100 ring-inset'}`}><Timer className="h-3 w-3" />{seconds}s</span>}
          </div>
          {barSlot && <div className="ml-auto shrink-0">{barSlot}</div>}
          {onPause ? (
            <button type="button" onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'} className={`fp-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${dark ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          ) : barSlot ? null : <span className="w-9 shrink-0" />}
        </div>
      )}
      <div className={`gs-band relative ${!intro && !result ? 'max-sm:hidden ' : ''}overflow-hidden rounded-b-[1.75rem] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-[0_14px_30px_-16px_rgba(124,58,237,0.9)]`}>
        {/* 2026-11-19 (the user: "attractive, proper edges, colour shining"): a vivid band with rounded lower corners and a slow shine. */}
        <span aria-hidden className="gs-shine pointer-events-none absolute inset-0" />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/60" />
        {/* Soft shapes behind the band, so it has weather rather than being a
            flat rectangle of colour. */}
        <span aria-hidden className="fp-float pointer-events-none absolute -top-28 -left-20 h-64 w-80 rounded-full bg-sky-400/50 blur-3xl" />
        <span aria-hidden className="fp-float-slow pointer-events-none absolute -right-10 -bottom-24 h-56 w-80 rounded-full bg-pink-400/50 blur-3xl" />
        {/* The target, and the arrow on its way to it: the section's mission
            art, here for the two screens with room for it. During play the
            console sits where it would go. */}
        {(intro || result) && (
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-14 hidden w-[30%] max-w-[300px] [mask-image:linear-gradient(to_right,transparent,black_20%)] md:block sm:right-20">
            <MissionArt cleared={!!result?.passed} className="h-full w-full" />
          </div>
        )}

        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-6 sm:py-5">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to all games"
            hidden={!!group}
            className="fp-press relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.5)] ring-1 ring-white/45 ring-inset backdrop-blur transition-colors hover:bg-white/30"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            {/* The game's name reads as the label; what you have to do reads as
                the headline, because that is the thing a student needs. */}

            {/* Up to three lines on a phone rather than one line cut short: this
                is the objective, and "One tile changes eac…" is not an
                objective. Wide screens keep the single truncating line — there
                the console sits beside it and the width is genuinely limited. */}
            <h2 className="line-clamp-2 text-lg leading-snug font-black text-white drop-shadow-[0_2px_3px_rgba(49,16,120,0.55)] sm:truncate sm:text-2xl sm:leading-tight">
              {title}
            </h2>
            {/* The section's own line, only on the briefing: during play the
                band has a console to carry and no room for a flourish. */}
            {intro && (
              <p className="mt-1 hidden items-center gap-1.5 text-[0.95rem] text-amber-200 sm:flex">
                <span className="lb-script relative inline-block">
                  Small steps. Big dreams!
                  <svg aria-hidden viewBox="0 0 200 10" preserveAspectRatio="none" className="absolute -bottom-1 left-[6%] h-1.5 w-[88%] text-amber-400">
                    <path d="M3 6 C 50 1, 140 9, 197 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </span>
              </p>
            )}
          </div>

          {/* On a phone the console takes a row of its own, under the title.
              In one row it left the title about sixty pixels — "SHAPE MATRIX"
              broke letter by letter, the objective truncated to "Re…", and
              the restart button fell to a second line on its own. `order-last`
              sends the console below the restart button in the wrap, and
              `basis-full` gives it the whole width there. */}
          {!intro && !result && (
            <div className={`order-last ${immersive ? 'hidden sm:flex' : 'flex'} basis-full items-stretch justify-center divide-x divide-violet-100 overflow-hidden rounded-2xl bg-white/95 shadow-[0_10px_24px_-12px_rgba(49,16,120,0.7)] ring-1 ring-white ring-inset backdrop-blur sm:order-none sm:shrink-0 sm:basis-auto sm:justify-start`}>
              {progress && <Readout label="Level" value={progress.level} icon={Star} />}
              {score !== undefined && <Readout label={scoreLabel} value={score} />}
              {seconds !== undefined && (
                <Readout label="Time" value={`${seconds}s`} icon={Timer} urgent={seconds <= 10} />
              )}
              {best ? <Readout label="Best" value={best} icon={Trophy} gold /> : null}
            </div>
          )}

          {onPause && !intro && !result && (
            <button type="button" onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'} data-game-pause className="fp-press relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.5)] ring-1 ring-white/45 ring-inset backdrop-blur transition-colors hover:bg-white/30">
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* How far through the level, under the band where the eye already is. */}
      {!intro && !result && meterFrom(score) !== null && (
        <div className={`mx-5 mt-1.5 h-1.5 overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-line-100'}`} role="presentation">
          <div
            className={`h-full rounded-r-full transition-[width] duration-500 ease-out ${tone}`}
            style={{ width: `${meterFrom(score)}%` }}
          />
        </div>
      )}

      {/* One body, three states: the level briefing, the level itself, and
          the verdict. Only one is ever on screen.

          The floor has a height, but not a cavernous one: a board of two
          buttons floating in the middle of a very tall box reads as a page
          that failed to load rather than a game.

          Play gets its own treatment. A game board floating at the top of a
          tall white box reads as an unfinished page, so the board is given a
          stage: a floor of real height, its contents centred on it, and a wash
          of the game's own colour behind them. The wash is the `tone` gradient
          at six per cent, which means every game is tinted its own shade
          without a single one of them having to say so. */}
      {intro || result ? (
        <div className="p-3 sm:p-6">
          {intro ? (group ? null : <LevelIntro {...intro} tone={tone} />) : group ? <GroupLevelResult result={result} group={group} /> : <><LevelResult {...result} headline={result.passed && !result.atEnd ? `Level ${progress?.level ?? ''} cleared` : result.headline} tone={tone} finishLine={finishLine} /></>}
          {cheering && (
              <GameWinScreens
                gameId={progress?.gameId}
                title={title}
                level={progress?.level ?? 1}
                secs={took?.secs ?? 0}
                stars={typeof result.stars === 'number' ? result.stars : null}
                xp={cheerXp}
                rival={took?.rival || null}
                ageBand={progress?.ageBand}
                atEnd={result.atEnd}
                onNext={!result.atEnd && result.onNext ? () => { setCheerClosed(true); result.onNext(); } : null}
                onClose={() => setCheerClosed(true)}
                onExit={onExit}
              />
            )}
        </div>
      ) : (
        <div className={`relative overflow-hidden ${dark ? 'gs-darkwrap bg-[#05060b] p-0 sm:p-6' : 'bg-surface-50 p-4 sm:p-6'}`}>
          {/* Soft shapes in the corners, the same language as the band above. */}
          <span aria-hidden className={`pointer-events-none absolute -top-24 -left-20 h-56 w-72 rounded-full opacity-[0.14] blur-3xl ${tone}`} />
          <span aria-hidden className="pointer-events-none absolute -right-24 -bottom-28 h-64 w-80 rounded-full bg-violet-300/25 blur-3xl" />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{
              backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              color: 'var(--color-line-200)'
            }}
          />

          {/* The full width of the shell, rails at its edges: the band above
              runs edge to edge, and a stage capped narrower than it left the
              rails floating in from both sides on a wide screen. */}
          <div className="relative z-10 grid w-full items-start gap-4 xl:grid-cols-[12.5rem_minmax(0,1fr)]">
            {/* Left rail: what to do, said once and left there, and the day's
                play time while it is running. */}
            <aside className="hidden flex-col gap-2.5 xl:flex">
              {!risingBrain && <HowToPlay gameId={progress?.gameId} />}
            </aside>

            {/* The board itself. */}
            <div className="min-w-0">
              {/* Narrower screens: the rails are gone, so How to play comes first, above the board (2026-11-16). */}
              {!youngThinker && !risingBrain && <div className={`mb-3 xl:hidden ${masterMind ? 'max-sm:hidden' : ''}`}><HowToPlay gameId={progress?.gameId} compact /></div>}
              {/* Phones (2026-11-18, the user): the board fills the screen's height, the game centred in it. */}
              <div className={`gs-board flex min-h-[15rem] items-center justify-center ${immersive ? 'gs-immersive ' : ''}${dark ? `gs-dark ${outline ? 'gs-outline ' : ''}` : ''}rounded-3xl bg-surface px-4 py-6 shadow-card ring-1 ring-line-200 ring-inset sm:min-h-[20rem] sm:px-7 sm:py-8 lg:min-h-[28rem]`}>
                <div className="gs-inner relative w-full"><div className="gs-zoom lg:[zoom:1.15] xl:[zoom:1.25]">{children}</div>{paused && pauseCover && <PauseCover onResume={onPause} />}</div>
              </div>

            </div>

            {/* Right rail: what this level is worth, and what has been banked
                so far. The XP is the admin's star table, less what this
                level's best has already paid. The level and the score are
                not repeated here or under the board: the console at the top
                already shows them. */}
            <aside className="hidden">
              <RailCard
                tint="bg-amber-50 ring-amber-100"
                icon={Star}
                iconTint="bg-amber-400 text-white"
                label="Stars on offer"
                value={<StarRow earned={earnedHere} />}
              />
              {xpLeft !== null && (
                <RailCard
                  tint="bg-sky-50 ring-sky-100"
                  icon={Zap}
                  iconTint="bg-sky-500 text-white"
                  label="XP still on offer"
                  value={xpLeft ? `${xpLeft} XP` : 'All earned'}
                />
              )}
              <RailCard
                tint="bg-emerald-50 ring-emerald-100"
                icon={Trophy}
                iconTint="bg-emerald-500 text-white"
                label="Stars in this game"
                value={bankedStars}
              />
            </aside>
          </div>
        </div>
      )}

    </section>
  );
}
