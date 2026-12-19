import { ArrowLeft, ArrowRight, BarChart3, Check, CircleHelp, Flame, GraduationCap, Heart, House, Lock, LogOut, Magnet, Maximize, Minimize, Pause, Play, RotateCcw, Settings, Shield, Shirt, Smartphone, Trophy, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { CHARACTERS } from './character';
import { topicSummary } from './store';

/**
 * Math Runner 3D's screens over the canvas. Part 1 (2026-12-18): menu, HUD, countdown, pause, settings, how to play.
 * Part 2: the question panel with its countdown bar and the answer feedback. Part 3: the premium menu, character
 * select with a live 3D preview and star unlocks, game over, level complete, the run report, accessibility settings
 * (high contrast, large question text), full screen and the rotate hint. Navy / electric blue / cyan / violet / gold.
 * 2026-12-19: a light theme (white panels, dark text), and the question asked with the run stopped (AnswerPanel).
 */

const glass = 'bg-white/95 backdrop-blur-md ring-1 ring-slate-900/10 shadow-[0_20px_60px_-20px_rgba(15,23,42,.35)]';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function Btn({ children, onClick, tone = 'ghost', className = '', disabled = false, label, autoFocus = false }) {
  const tones = {
    gold: 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#1a1033] shadow-[0_10px_30px_-8px_rgba(251,191,36,.7)] hover:brightness-110',
    cyan: 'bg-gradient-to-b from-cyan-300 to-sky-500 text-[#04122a] shadow-[0_10px_30px_-10px_rgba(34,211,238,.7)] hover:brightness-110',
    ghost: 'bg-slate-900/[.05] text-slate-900 ring-1 ring-inset ring-slate-900/10 hover:bg-slate-900/[.05]'
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} autoFocus={autoFocus}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-black tracking-wide transition active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

export function IconBtn({ onClick, label, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-900 ring-1 ring-slate-900/10 backdrop-blur hover:bg-slate-900/10">
      {children}
    </button>
  );
}

export function Panel({ title, onClose, children, wide = false, label }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-slate-900/25 p-3 backdrop-blur-[3px] sm:items-center" role="dialog" aria-modal="true" aria-label={label || title}>
      <div className={`mr-pop max-h-[90dvh] w-full overflow-y-auto rounded-3xl p-5 text-slate-900 sm:p-6 ${wide ? 'max-w-2xl' : 'max-w-md'} ${glass}`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-black tracking-wide">{title}</h2>
          {onClose && <IconBtn onClick={onClose} label="Close"><X className="h-5 w-5" /></IconBtn>}
        </div>
        {children}
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange, hint }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-slate-900/[.05] px-4 py-2">
      <span><span className="block text-sm font-bold">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
      <input type="checkbox" className="peer sr-only" checked={!!on} onChange={(e) => onChange(e.target.checked)} />
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-cyan-400' : 'bg-slate-900/10'}`} aria-hidden="true">
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </label>
  );
}

const Stars = ({ n, size = 'text-4xl' }) => (
  <div className={`flex items-center justify-center gap-1 ${size}`} aria-label={`${n} of 3 stars`} data-stars={n}>
    {[0, 1, 2].map((i) => <span key={i} className={i < n ? 'mr-star text-amber-500 drop-shadow-[0_0_12px_rgba(251,191,36,.7)]' : 'text-slate-300'} style={{ animationDelay: `${i * 160}ms` }}>★</span>)}
  </div>
);

const Tile = ({ k, v, tone = '' }) => (
  <div className="rounded-2xl bg-slate-900/[.05] px-1 py-2 text-center"><span className="block text-[9px] font-black tracking-[0.15em] text-slate-500 uppercase">{k}</span><span className={`block font-mono text-lg font-black ${tone}`}>{v}</span></div>
);
const fmtMs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);

/* ───────── Main menu ───────── */

export function Menu({ settings, level, stars, envName, canContinue, continueDist, full, onPlay, onContinue, onOpen, onToggleSound, onFull, onExit }) {
  const soundOn = settings.sfx || settings.music;
  return (
    <div className="absolute inset-0 z-10 flex flex-col">
      {/* Legibility: dark on the menu side only, the runner stays bright. */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent sm:bg-gradient-to-r sm:from-white/95 sm:via-white/50" />
      <div className="relative flex items-center justify-between p-3 sm:p-5">
        {onExit ? <IconBtn onClick={onExit} label="Back to games"><ArrowLeft className="h-5 w-5" /></IconBtn> : <span />}
        <div className="flex gap-2">
          {onFull && <IconBtn onClick={() => onFull(!full)} label={full ? 'Leave full screen' : 'Full screen'}>{full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</IconBtn>}
          <IconBtn onClick={onToggleSound} label={soundOn ? 'Sound off' : 'Sound on'}>{soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</IconBtn>
        </div>
      </div>
      <div className="relative mt-auto flex w-full flex-col gap-4 p-4 pb-6 sm:my-auto sm:mt-0 sm:max-w-md sm:pl-10">
        <div className="mr-rise">
          <p className="text-[11px] font-black tracking-[0.35em] text-sky-600 uppercase">Rising Brains · Math &amp; Speed</p>
          <h1 className="mt-1 text-4xl leading-[0.95] font-black tracking-tight text-slate-900 sm:text-6xl">
            <span className="bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 bg-clip-text text-transparent">MATH RUNNER</span>{' '}
            <span className="rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-2 text-[#1a1033]">3D</span>
          </h1>
          <p className="mt-2 text-base font-bold text-slate-600 sm:text-lg">Run Fast. Think Faster.</p>
        </div>
        <div className="mr-rise flex flex-wrap gap-2 text-xs font-black text-slate-900" style={{ animationDelay: '80ms' }}>
          <span className="rounded-full bg-slate-900/10 px-3 py-1.5 ring-1 ring-slate-900/10" data-level-chip>Level {level}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/10 px-3 py-1.5 ring-1 ring-slate-900/10"><span className="text-amber-500">★</span> {stars}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/10 px-3 py-1.5 ring-1 ring-slate-900/10" data-mix-chip><GraduationCap className="h-3.5 w-3.5 text-sky-600" /> Mixed mental maths</span>
          <span className="rounded-full bg-slate-900/10 px-3 py-1.5 ring-1 ring-slate-900/10" data-env-chip>{envName}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/10 px-3 py-1.5 ring-1 ring-slate-900/10"><Trophy className="h-3.5 w-3.5 text-amber-500" /> Best {settings.bestScore.toLocaleString('en-US')}</span>
        </div>
        <div className="mr-rise flex flex-col gap-2" style={{ animationDelay: '140ms' }}>
          <Btn tone="gold" onClick={onPlay} className="mr-glow min-h-16 text-xl" autoFocus><Play className="h-6 w-6 fill-current" /> PLAY NOW</Btn>
          {onContinue && (
            <Btn onClick={onContinue} disabled={!canContinue}>
              {canContinue ? <>CONTINUE · {continueDist}</> : 'CONTINUE · no run in progress'}
            </Btn>
          )}
          {onOpen && <Btn onClick={() => onOpen('characters')}><Shirt className="h-5 w-5" /> Character Select</Btn>}
        </div>
      </div>
    </div>
  );
}

/* ───────── HUD ───────── */

/** The bar's colour: blue with time to spare, amber as a warning, red when it is nearly up. */
const timerTone = (share) => (share > 0.5 ? 'bg-sky-500' : share > 0.25 ? 'bg-amber-400' : 'bg-rose-500');

/**
 * The question (2026-12-19): the run has stopped. The question in a card, its time bar, and the three answers as
 * big buttons below. The run carries on only once one is chosen (or the time is up). Keys 1 2 3 answer too.
 */
export function AnswerPanel(props) {
  if (!props.question?.ask) return null;
  return <AnswerCard {...props} />;
}

// Chunky cartoon answer buttons, one colour each.
const OPTION_TONES = [
  'bg-gradient-to-b from-sky-400 to-blue-600 border-blue-800',
  'bg-gradient-to-b from-amber-400 to-orange-600 border-orange-800',
  'bg-gradient-to-b from-emerald-400 to-green-600 border-green-800'
];

function AnswerCard({ question, gatesDone, gatesTotal, onAnswer, contrast = false, large = false }) {
  const share = question.share;
  const card = contrast ? 'bg-black text-white ring-4 ring-yellow-300' : 'bg-white/95 text-slate-900 ring-1 ring-slate-900/10 shadow-[0_24px_60px_-18px_rgba(15,23,42,.45)] backdrop-blur';
  const option = (i) => (contrast ? 'bg-black text-white ring-2 ring-white hover:bg-neutral-800' : `${OPTION_TONES[i % 3]} border-b-[6px] text-white shadow-[0_12px_24px_-10px_rgba(15,23,42,.6)] hover:brightness-110 active:brightness-90`);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3 sm:p-5" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }} data-answer-panel data-question={question.text} aria-live="polite">
      <div className={`mr-pop pointer-events-auto flex w-full flex-col gap-3 ${large ? 'max-w-3xl' : 'max-w-2xl'}`} key={question.id}>
        <div className={`rounded-3xl px-4 py-3 text-center sm:px-6 sm:py-4 ${card}`}>
          <span className={`block text-[10px] font-black tracking-[0.25em] uppercase ${contrast ? 'text-yellow-300' : 'text-sky-600'}`}>Question {gatesDone + 1} of {gatesTotal} · {question.topic}</span>
          <span className={`mt-1 block leading-tight font-black ${large ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-4xl'}`} data-question-text>{question.text}</span>
          <div className={`mt-3 h-2.5 w-full overflow-hidden rounded-full ${contrast ? 'bg-white/25' : 'bg-slate-200'}`} role="timer" aria-label={`${Math.ceil(question.seconds)} seconds left`}>
            <div className={`h-full rounded-full transition-[width] duration-100 ease-linear ${timerTone(share)}`} style={{ width: `${Math.round(share * 100)}%` }} data-timer={share > 0.5 ? 'normal' : share > 0.25 ? 'warning' : 'critical'} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {question.options.map((o, i) => (
            <button key={i} type="button" onClick={() => onAnswer(i)} data-option={i} aria-label={`Answer ${i + 1}: ${o}`}
              className={`flex h-16 min-w-0 flex-col items-center justify-center rounded-2xl px-1 font-black sm:h-20 ${option(i)}`}>
              <span className={`text-[10px] ${contrast ? 'text-yellow-300' : 'text-white/80'}`}>{i + 1}</span>
              <span className={`leading-tight drop-shadow-[0_2px_0_rgba(0,0,0,.25)] ${large ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-3xl'}`}>{o}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Hud({ stats, hurt, onPause, onBack }) {
  // Arcade read-out (2026-12-19): the question count on the left, the score in big digits on the right, coins under
  // it. Dark glass chips and white outlined digits so they read over any sky.
  const chip = 'rounded-xl bg-slate-900/45 ring-1 ring-white/15 backdrop-blur-sm';
  const digits = { textShadow: '0 2px 0 rgba(0,0,0,.55), 0 0 6px rgba(0,0,0,.35)' };
  const total = stats.gatesTotal || 0;
  const at = total ? Math.min(total, stats.gatesDone + 1) : 0;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2 sm:p-4" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }} data-hud>
      <div className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5">
          {onBack && <IconBtn onClick={onBack} label="Back"><ArrowLeft className="h-5 w-5" /></IconBtn>}
          <div className={`flex items-center gap-2 px-2.5 py-1.5 ${chip}`} aria-label={total ? `Question ${at} of ${total}` : 'Get ready'} data-question-slot>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-amber-300 to-orange-500 text-base font-black text-white shadow-[inset_0_-2px_0_rgba(0,0,0,.25)]" style={digits}>?</span>
            <span className="text-xl leading-none font-black tracking-wide text-white tabular-nums sm:text-2xl" style={digits}>{at}/{total || '–'}</span>
          </div>
        </div>
        <div className={`flex gap-0.5 px-1.5 py-1 ${chip} ${hurt ? 'mr-shake' : ''}`} aria-label={`${stats.hearts} hearts left`}>
          {[0, 1, 2].map((i) => <Heart key={i} className={`h-4 w-4 ${i < stats.hearts ? 'fill-rose-500 text-rose-500' : 'text-white/40'}`} />)}
        </div>
        <div className="flex gap-1" aria-label="Power-ups">
          {stats.shield && <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/90 px-2 py-0.5 text-xs font-black text-[#04122a]" data-power="shield"><Shield className="h-3.5 w-3.5" />Shield</span>}
          {stats.magnet > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-rose-400/90 px-2 py-0.5 text-xs font-black text-[#1a1033]" data-power="magnet"><Magnet className="h-3.5 w-3.5" />{Math.ceil(stats.magnet)}s</span>}
          {stats.boost > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-xs font-black text-[#1a1033]" data-power="boost"><Zap className="h-3.5 w-3.5" />{Math.ceil(stats.boost)}s</span>}
        </div>
      </div>
      <div className="flex items-start gap-1.5">
        <div className="flex flex-col items-end gap-1">
          <div className={`px-2.5 py-1.5 ${chip}`} aria-label={`Score ${stats.score}`}>
            <span className="block font-mono text-xl leading-none font-black tracking-wider text-white tabular-nums sm:text-2xl" style={digits} data-score>{String(Math.max(0, Math.floor(stats.score))).padStart(6, '0')}</span>
          </div>
          <div className={`flex items-center gap-1.5 px-2 py-1 ${chip}`} aria-label={`${stats.coins} coins`} data-streak={stats.streak}>
            <span className="text-base leading-none font-black text-white tabular-nums" style={digits}>{stats.coins}</span>
            <span className="h-4 w-4 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 ring-2 ring-amber-600/70" />
          </div>
        </div>
        {onPause && <IconBtn onClick={onPause} label="Pause"><Pause className="h-5 w-5 fill-current" /></IconBtn>}
      </div>
    </div>
  );
}

/** After a gate: a quick "Correct!" or, on a miss, what was picked, the right answer and why. */
export function Feedback({ fb, contrast = false }) {
  if (!fb) return null;
  if (fb.ok) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[38%] z-10 flex justify-center" aria-live="polite" data-feedback="right">
        <span key={fb.id} className="mr-pop rounded-full bg-emerald-400 px-5 py-2 text-lg font-black text-[#04122a] shadow-[0_0_40px_rgba(34,197,94,.6)]">
          Correct! +{fb.points}{fb.streak >= 3 ? ` · ${fb.streak} in a row` : ''}
        </span>
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 top-20 z-10 flex justify-center px-3" aria-live="assertive" data-feedback="wrong">
      <div key={fb.id} className={`mr-pop max-w-md rounded-2xl px-4 py-3 text-center ${contrast ? 'bg-black text-white ring-4 ring-yellow-300' : 'bg-rose-50/95 text-slate-800 ring-2 ring-rose-400 backdrop-blur'}`}>
        <p className={`text-sm font-black sm:text-base ${contrast ? 'text-slate-900' : 'text-rose-700'}`}>{fb.picked === undefined ? 'Time up.' : <>You selected <b>{fb.picked}</b>.</>} Correct answer: <span className={contrast ? 'text-yellow-300' : 'text-emerald-700'}>{fb.right}</span>.</p>
        <p className="mt-1 text-sm sm:text-base">Remember, {fb.explain}</p>
      </div>
    </div>
  );
}

export function ControlsHint({ touch }) {
  return (
    <div className="mr-hint pointer-events-none absolute inset-x-0 bottom-6 z-10 flex justify-center px-3">
      <p className="rounded-full bg-white/90 px-4 py-2 text-center text-xs font-bold text-slate-900 ring-1 ring-slate-900/10 backdrop-blur sm:text-sm">
        {touch ? 'Swipe ← → to change lane · ↑ jump · ↓ slide · tap an answer when asked' : '← → change lane · ↑ / Space jump · ↓ / S slide · 1 2 3 answer · Esc pause'}
      </p>
    </div>
  );
}

export function Countdown({ n, light }) {
  if (n === null) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" aria-live="assertive">
      <span key={n} className={light ? 'mr-count text-9xl font-black text-white' : 'mr-count bg-gradient-to-b from-sky-500 to-blue-700 bg-clip-text text-8xl font-black text-transparent drop-shadow-[0_4px_0_rgba(255,255,255,.9)]'}>{n === 0 ? 'GO!' : n}</span>
    </div>
  );
}

/** Phones held upright: landscape plays best. A suggestion, never a lock — the game still plays upright. */
export function RotateHint({ onDismiss }) {
  return (
    <div className="absolute inset-x-3 bottom-24 z-20 flex justify-center" role="status" data-rotate-hint>
      <div className="mr-pop flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-cyan-300/40 backdrop-blur">
        <Smartphone className="mr-rotate h-7 w-7 shrink-0 text-sky-600" />
        <p className="text-sm font-bold text-slate-900">Turn your phone sideways for the best view.</p>
        <button type="button" onClick={onDismiss} className="min-h-10 shrink-0 rounded-xl bg-slate-900/10 px-3 text-xs font-black text-slate-900 ring-1 ring-slate-900/10">OK</button>
      </div>
    </div>
  );
}

/* ───────── Panels ───────── */

export function PauseMenu({ settings, onResume, onRestart, onMenu, onExit, onSetting }) {
  const soundOn = settings.sfx || settings.music;
  return (
    <Panel title="Paused" label="Paused">
      <div className="flex flex-col gap-2">
        <Btn tone="gold" onClick={onResume} autoFocus className="min-h-14 text-base"><Play className="h-5 w-5 fill-current" /> Resume</Btn>
        <Btn onClick={onRestart}><RotateCcw className="h-4 w-4" /> Restart</Btn>
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={() => onSetting({ sfx: !soundOn, music: !soundOn })}>{soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />} Sound {soundOn ? 'on' : 'off'}</Btn>
          <Btn onClick={onMenu}><House className="h-4 w-4" /> Main menu</Btn>
        </div>
        <Btn onClick={onExit}><LogOut className="h-4 w-4" /> Exit to Games</Btn>
      </div>
    </Panel>
  );
}

/** All hearts gone. */
export function GameOver({ result, onRetry, onReport, onExit }) {
  const r = result.report;
  return (
    <Panel title="Game over" label="Level result">
      <div className="mr-sink mb-3 text-center">
        <p className="text-4xl font-black text-rose-600 sm:text-5xl" data-out={result.hearts > 0 ? 'crash' : 'hearts'}>{result.hearts > 0 ? 'YOU CRASHED' : 'OUT OF HEARTS'}</p>
        <p className="mt-1 text-sm text-slate-600">{r.correct ? 'Good effort — every right answer counts.' : 'Have another go — watch the road, and take your time on each question.'}</p>
      </div>
      <Stars n={result.stars} size="text-3xl" />
      {!result.stars && <p className="mt-1 text-center text-xs text-slate-500">Get {result.pass} of {result.total} right to earn a star.</p>}
      {result.newBest && <p className="mr-pop mx-auto mt-2 w-fit rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-1 text-center text-xs font-black text-[#1a1033]">New best score!</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Tile k="Final score" v={result.score.toLocaleString('en-US')} />
        <Tile k="Attempted" v={r.attempted} />
        <Tile k="Accuracy" v={`${r.accuracy}%`} />
        <Tile k="Correct" v={r.correct} tone="text-emerald-600" />
        <Tile k="Incorrect" v={r.wrong} tone="text-rose-600" />
        <Tile k="Best streak" v={r.bestStreak} />
      </div>
      <div className="mt-4 flex flex-col gap-2">
        <Btn tone="gold" onClick={onRetry} autoFocus><RotateCcw className="h-5 w-5" /> Retry level</Btn>
        <Btn tone="cyan" onClick={onReport}><BarChart3 className="h-5 w-5" /> Your run report</Btn>
        <Btn onClick={onExit}><LogOut className="h-4 w-4" /> Exit to Games</Btn>
      </div>
    </Panel>
  );
}

/** Every gate passed. */
export function LevelComplete({ result, atEnd, onNext, onRetry, onReport, onMenu }) {
  const r = result.report;
  return (
    <Panel title="Level complete!" label="Level result">
      <p className="mr-rise mb-2 text-center text-2xl font-black text-amber-500 drop-shadow-[0_0_20px_rgba(251,191,36,.5)] sm:text-3xl">LEVEL {r.level ?? ''} COMPLETED</p>
      <Stars n={result.stars} />
      {!result.stars && <p className="mt-1 text-center text-xs text-slate-500">You finished! Get {result.pass} of {result.total} right to earn a star and unlock the next level.</p>}
      {result.newBest && <p className="mr-pop mx-auto mt-2 w-fit rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-1 text-center text-xs font-black text-[#1a1033]">New best score!</p>}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile k="Score" v={result.score.toLocaleString('en-US')} />
        <Tile k="Correct" v={`${r.correct}/${r.attempted}`} tone="text-emerald-600" />
        <Tile k="Accuracy" v={`${r.accuracy}%`} />
        <Tile k="Best streak" v={r.bestStreak} />
      </div>
      <div className="mt-4 flex flex-col gap-2">
        {result.stars > 0 && !atEnd && <Btn tone="gold" onClick={onNext} autoFocus className="min-h-14 text-base">Continue <ArrowRight className="h-5 w-5" /></Btn>}
        <Btn tone="cyan" onClick={onReport}><BarChart3 className="h-5 w-5" /> Your run report</Btn>
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={onRetry} autoFocus={!result.stars}><RotateCcw className="h-4 w-4" /> Replay level</Btn>
          <Btn onClick={onMenu}><House className="h-4 w-4" /> Main menu</Btn>
        </div>
      </div>
    </Panel>
  );
}

/** The learning side of the run, from the real answers only. */
export function RunReport({ result, onClose }) {
  const r = result.report;
  const { strong, weak } = topicSummary(r);
  const topics = Object.entries(r.topics || {});
  return (
    <Panel title="YOUR RUN REPORT" label="Your run report" onClose={onClose} wide>
      <p className="-mt-2 mb-3 text-xs text-slate-500">Level {r.level ?? '—'} · {result.cleared ? 'level completed' : 'out of hearts'}{r.attempted ? ` · ${r.easy ?? 0} easy, ${r.medium ?? 0} medium` : ''}</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Tile k="Attempted" v={r.attempted} />
        <Tile k="Correct" v={r.correct} tone="text-emerald-600" />
        <Tile k="Incorrect" v={r.wrong} tone="text-rose-600" />
        <Tile k="Accuracy" v={`${r.accuracy}%`} />
        <Tile k="Avg time" v={fmtMs(r.avgResponseMs)} />
        <Tile k="Best streak" v={r.bestStreak} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-2xl bg-emerald-400/10 p-3 ring-1 ring-emerald-400/30" data-strong>
          <h3 className="text-xs font-black tracking-[0.2em] text-emerald-600 uppercase">Strong topics</h3>
          <p className="mt-1 text-sm font-bold">{strong.length ? strong.map((t) => `${t.topic} (${t.accuracy}%)`).join(' · ') : r.attempted ? 'Keep going — none at 75% yet.' : 'No questions answered yet.'}</p>
        </div>
        <div className="rounded-2xl bg-amber-400/10 p-3 ring-1 ring-amber-400/30" data-improve>
          <h3 className="text-xs font-black tracking-[0.2em] text-amber-500 uppercase">To improve</h3>
          <p className="mt-1 text-sm font-bold">{weak.length ? weak.map((t) => `${t.topic} (${t.accuracy}%)`).join(' · ') : r.attempted ? 'Nothing — every topic at 75% or more!' : '—'}</p>
        </div>
      </div>
      {topics.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-black tracking-[0.2em] text-sky-600 uppercase">Topic by topic</h3>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" aria-label="By topic" data-topics>
            {topics.map(([t, v]) => (
              <li key={t} className={`rounded-xl px-3 py-2 text-sm ${v.attempted ? 'bg-slate-900/[.05]' : 'bg-slate-900/[.05] text-slate-500'}`} data-topic={t}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold">{t}</span>
                  <span className={`font-mono font-black ${!v.attempted ? '' : v.correct === v.attempted ? 'text-emerald-600' : v.correct ? 'text-amber-500' : 'text-rose-600'}`}>{v.attempted ? `${v.correct}/${v.attempted}` : 'not asked'}</span>
                </div>
                {v.attempted > 0 && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-900/10"><div className={`h-full rounded-full ${v.accuracy >= 75 ? 'bg-emerald-400' : v.accuracy >= 40 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${v.accuracy}%` }} /></div>}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">Average time counts from the question appearing to your last lane change before the gate.</p>
      <Btn tone="gold" onClick={onClose} className="mt-4 w-full" autoFocus>Done</Btn>
    </Panel>
  );
}

export function SettingsPanel({ settings, onSetting, onClose, full, onFull }) {
  const q = ['auto', 'low', 'medium', 'high'];
  return (
    <Panel title="Settings" onClose={onClose}>
      <div className="flex flex-col gap-2">
        <Toggle label="Sound effects" on={settings.sfx} onChange={(v) => onSetting({ sfx: v })} />
        <Toggle label="Music" on={settings.music} onChange={(v) => onSetting({ music: v })} />
        <label className="flex flex-col gap-2 rounded-2xl bg-slate-900/[.05] px-4 py-3">
          <span className="text-sm font-bold">Volume <span className="text-slate-500">{Math.round(settings.volume * 100)}%</span></span>
          <input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={(e) => onSetting({ volume: Number(e.target.value) })} className="accent-cyan-400" />
        </label>
        <div className="rounded-2xl bg-slate-900/[.05] px-4 py-3">
          <span className="block text-sm font-bold">Graphics quality</span>
          <span className="block text-xs text-slate-500">Low: fewer effects, no shadows — for older phones. Auto picks for this device and steps down if it slows.</span>
          <div className="mt-2 grid grid-cols-4 gap-1" role="radiogroup" aria-label="Graphics quality">
            {q.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={settings.quality === v} onClick={() => onSetting({ quality: v })}
                className={`min-h-10 rounded-xl text-xs font-black capitalize ${settings.quality === v ? 'bg-cyan-300 text-[#04122a]' : 'bg-slate-900/10 text-slate-900'}`}>{v}</button>
            ))}
          </div>
        </div>
        <Toggle label="Reduced motion" hint="Calmer camera, no shake or blinking" on={settings.reducedNow} onChange={(v) => onSetting({ reduced: v })} />
        <Toggle label="High-contrast questions" hint="Black panels, white text, yellow edges" on={settings.contrast} onChange={(v) => onSetting({ contrast: v })} />
        <Toggle label="Large question text" on={settings.largeText} onChange={(v) => onSetting({ largeText: v })} />
        <Toggle label="Show control hints" on={settings.hints} onChange={(v) => onSetting({ hints: v })} />
        {onFull && <Toggle label="Full screen" on={full} onChange={onFull} />}
      </div>
    </Panel>
  );
}

export function HowToPanel({ onClose }) {
  const rows = [
    ['Roadworks barrier', 'Jump over it, or change lane', 'bg-rose-500'],
    ['Traffic cones', 'Jump over them, or change lane', 'bg-orange-500'],
    ['Striped boom', 'Slide under it, or change lane', 'bg-amber-400'],
    ['Parked car', 'Too big — change lane', 'bg-blue-500'],
    ['Road closed fence', 'Solid — change lane', 'bg-slate-400'],
    ['Oncoming car', 'Drives at you — change lane', 'bg-red-600']
  ];
  return (
    <Panel title="How to Play" onClose={onClose} wide>
      <p className="text-sm text-slate-600">Run, dodge the obstacles and collect coins. Every few seconds <b className="text-sky-600">the run stops and a maths question appears</b> with three answers below it. Tap the right one (or press 1, 2 or 3) and the run carries on.</p>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-2xl bg-emerald-400/10 px-3 py-2 ring-1 ring-emerald-400/30"><b className="text-emerald-600">Right answer:</b> points and a streak</li>
        <li className="rounded-2xl bg-rose-500/10 px-3 py-2 ring-1 ring-rose-500/30"><b className="text-rose-600">Wrong answer or time up:</b> one heart lost, and you see the right answer</li>
        <li className="rounded-2xl bg-cyan-400/10 px-3 py-2 ring-1 ring-cyan-400/30"><b className="text-sky-600">Hit an obstacle:</b> you are out — the run ends</li>
      </ul>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-slate-900/[.05] p-4">
          <h3 className="text-xs font-black tracking-[0.2em] text-sky-600 uppercase">Computer</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            <li><b>← / A</b> move left · <b>→ / D</b> move right</li>
            <li><b>↑ / Space</b> jump</li>
            <li><b>↓ / S</b> slide (in the air: drop fast, then slide)</li>
            <li><b>Esc</b> pause</li>
          </ul>
        </div>
        <div className="rounded-2xl bg-slate-900/[.05] p-4">
          <h3 className="text-xs font-black tracking-[0.2em] text-sky-600 uppercase">Phone &amp; tablet</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            <li>Swipe <b>left / right</b> to change lane</li>
            <li>Swipe <b>up</b> to jump</li>
            <li>Swipe <b>down</b> to slide</li>
            <li>Tap <b>Pause</b> top right</li>
          </ul>
        </div>
      </div>
      <h3 className="mt-4 text-xs font-black tracking-[0.2em] text-sky-600 uppercase">Obstacles</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {rows.map(([a, b, c]) => <li key={a} className="flex items-center gap-3 rounded-2xl bg-slate-900/[.05] px-3 py-2 text-sm"><span className={`h-3 w-3 shrink-0 rounded-full ${c}`} /><span><b>{a}</b> — {b}</span></li>)}
      </ul>
      <h3 className="mt-4 text-xs font-black tracking-[0.2em] text-sky-600 uppercase">Power-ups (this run only)</h3>
      <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-2xl bg-slate-900/[.05] px-3 py-2"><b className="text-sky-600">Shield</b> — takes one obstacle hit for you</li>
        <li className="rounded-2xl bg-slate-900/[.05] px-3 py-2"><b className="text-rose-600">Magnet</b> — pulls in energy tokens</li>
        <li className="rounded-2xl bg-slate-900/[.05] px-3 py-2"><b className="text-amber-500">Boost</b> — smash through obstacles for a few seconds</li>
      </ul>
      <p className="mt-4 text-sm text-slate-600"><b className="text-rose-600">3 hearts</b> are for wrong answers. A shield or a boost can save you from one obstacle; nothing answers for you. Get enough right to earn up to 3 stars and unlock the next level. Questions mix nine kinds of mental maths, Easy and Medium.</p>
    </Panel>
  );
}

/** Character select: the runner on the 3D stage is the big preview; tap a card to try it, Select to keep it. */
export function CharacterSelect({ selected, preview, stars, onPreview, onSelect, onClose }) {
  const def = CHARACTERS.find((c) => c.id === preview) || CHARACTERS[0];
  const locked = stars < (def.unlock || 0);
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end sm:flex-row sm:items-stretch sm:justify-end" role="dialog" aria-modal="true" aria-label="Choose your runner">
      {/* The rest of the screen stays clear: the runner is shown big there, on the stage. */}
      <div className="pointer-events-none flex flex-1 items-end justify-center pb-4 sm:pb-10">
        <div className="mr-rise text-center" key={def.id}>
          <p className="text-4xl font-black tracking-tight text-slate-900 drop-shadow-[0_4px_20px_rgba(0,0,0,.8)] sm:text-6xl">{def.name}</p>
          <p className="text-sm font-bold text-cyan-200 drop-shadow">{locked ? `Locked · ${def.unlock} ★` : def.tag}</p>
        </div>
      </div>
      <div className={`mr-pop m-3 flex max-h-[56dvh] flex-col rounded-3xl p-4 text-slate-900 sm:max-h-none sm:w-[380px] sm:p-5 ${glass}`}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black">Character Select</h2>
          <IconBtn onClick={onClose} label="Close"><X className="h-5 w-5" /></IconBtn>
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto">
          {CHARACTERS.map((c) => {
            const isLocked = stars < (c.unlock || 0);
            const on = c.id === preview;
            return (
              <button key={c.id} type="button" onClick={() => onPreview(c.id)} aria-pressed={on} data-character={c.id} data-locked={isLocked ? 'true' : 'false'}
                className={`flex min-h-16 shrink-0 items-center gap-3 rounded-2xl px-3 py-2 text-left transition ${on ? 'bg-cyan-300/15 ring-2 ring-cyan-300' : 'bg-slate-900/[.05] ring-1 ring-slate-900/10 hover:bg-slate-900/10'}`}>
                <span className="flex -space-x-1.5">{[c.hoodie, c.accent, c.pack].map((col, i) => <span key={i} className="h-7 w-7 rounded-full ring-2 ring-white" style={{ background: hex(col) }} />)}</span>
                <span className="flex-1">
                  <span className="block font-black">{c.name}{c.id === selected && <span className="ml-2 rounded-full bg-cyan-300 px-2 py-0.5 text-[10px] text-[#04122a]">IN USE</span>}</span>
                  <span className="block text-xs text-slate-500">{isLocked ? `Unlocks at ${c.unlock} ★ in this game` : c.tag}</span>
                </span>
                {isLocked ? <Lock className="h-5 w-5 text-slate-500" /> : c.id === selected && <Check className="h-5 w-5 text-sky-600" />}
              </button>
            );
          })}
        </div>
        <Btn tone="gold" className="mt-3" disabled={locked || def.id === selected} onClick={() => onSelect(def.id)}>
          {locked ? <><Lock className="h-4 w-4" /> Earn {def.unlock} ★ to unlock</> : def.id === selected ? <><Check className="h-4 w-4" /> Selected</> : <>Select {def.name}</>}
        </Btn>
        <p className="mt-2 text-xs text-slate-500">You have {stars} ★ in Math Runner 3D. Runners are just for looks — they never change the maths.</p>
      </div>
    </div>
  );
}
