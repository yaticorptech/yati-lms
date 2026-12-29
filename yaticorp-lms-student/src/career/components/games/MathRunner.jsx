import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import GameShell from './GameShell';
import useGameProgress, { starsForFixed, starsOn } from './levels';
import useRecordStars from './useRecordStars';
import { SECTION_BANDS } from './catalog';
import RunnerCanvas from './runner/RunnerCanvas';
import FallbackGame from './runner/fallback2d';
import RunnerAudio from './runner/audio';
import { rngFrom } from './runner/sim';
import QuestionEngine, { levelSeed } from './runner/questions/engine';
import { ENVS, envForLevel } from './runner/environments';
import { recordRun, reducedOf, useRunnerSettings } from './runner/settings';
import { useRunner } from './runner/store';
import { AnswerPanel, Countdown, Feedback, Hud } from './runner/ui';
import { PLAY_CSS } from './runner/playStyles';
import { RUNNER_CSS } from './runner/css';

/**
 * 🏃 Math Runner 3D — Rising Brains · Math & Speed (2026-12-18, the user's three-part brief).
 *   Part 1: the 3D endless runner (menu → countdown → three lanes, jump, slide, obstacles, hearts → over; pause).
 *   Part 2: maths survival — a level is a run of answer gates; the right gate scores, the wrong one costs a heart
 *           and shows the right answer with why. Questions (2026-12-19, the final syllabus): one shared mixed bank
 *           of Easy and Medium mental maths for every player, whatever their class (./runner/questions).
 *   Part 3: React Three Fiber hosts the engine (./runner/RunnerCanvas.tsx), a Zustand store holds the screen state
 *           (./runner/store.ts), a rigged GLB runner (./runner/glbCharacter.ts), four environments by level
 *           (./runner/environments.ts), character select, game over / level complete / run report, full screen,
 *           accessibility settings, and a playable 2D version where WebGL is missing (./runner/fallback2d.ts).
 *
 * 2026-12-19 (the user: "this is how all games work"): the game opens like every other one — the level briefing with
 * its demo, the run inside the standard frame (GameShell), then the platform's win screen or its "Not quite" card.
 * The game's own menu, pause menu and result screens are gone.
 *
 * Progress is the platform's: useGameProgress (levels, the level's kept random numbers), starsForFixed on right
 * answers, useRecordStars to bank stars and the session. ./runner/settings.js keeps only preferences, the best
 * score and the run reports.
 */
export default function MathRunner({ onExit }) {
  const progress = useGameProgress('math-runner', { bands: SECTION_BANDS.smart });
  return <Round key={`${progress.level}-${progress.attempt}`} progress={progress} onExit={onExit} />;
}

const hasWebGL = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};

/** A level's run: more gates at higher difficulty, a faster track as the level climbs (never faster with a streak). */
const levelConfig = ({ difficulty = 1, levelNo = 1 }) => {
  const t = Math.min(1, Math.max(0, (levelNo - 1) / 29));
  const startSpeed = 12 + (difficulty - 1) * 1.5 + 4 * t;
  // The run stops for each question; one obstacle hit ends it (2026-12-19).
  return { gates: 8 + 2 * difficulty, startSpeed, accel: 0.04, maxSpeed: startSpeed + 3, stopToAnswer: true, crashOut: false };
};
/**
 * Scoring, the same formula as the other fixed-score games (stars.js, starsForFixed) — 2026-12-19, the user:
 * the level is judged only on how many of its questions were answered right, even when the hearts ran out early.
 *   right answers < 60% of the questions → not cleared, 0 stars
 *   ≥ 60% (6 of 10)                      → cleared, 1 star
 *   ≥ half-way from 60% to all (8 of 10) → 2 stars
 *   every question right (10 of 10)      → 3 stars
 * A question never reached (out of hearts first) counts as not answered right. Coins and distance do not count.
 */
const passMark = (n) => Math.ceil(n * 0.6);
const twoStarMark = (n) => Math.ceil((passMark(n) + n) / 2);

/** Banks the platform's stars for a finished level, once per result. */
function StarRecorder({ progress, stars, metrics }) {
  useRecordStars(progress, true, stars, metrics);
  return null;
}

function Round({ progress, onExit }) {
  const settings = useRunnerSettings();
  const reduced = reducedOf(settings);
  const host = useRef(null);
  const game = useRef(null);
  const audio = useRef(null);
  const engine = useRef(null);
  const fbTimer = useRef(null);
  const gltfRef = useRef(null);
  const kitRef = useRef(null);
  const onEvent = useRef(() => {});
  const { screen, modal, stats, count, hurt, fb, result, set } = useRunner();
  const [mode3d, setMode3d] = useState(() => (hasWebGL() ? '3d' : '2d'));
  const [gltf, setGltf] = useState(null);
  const [kit, setKit] = useState(false);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const begun = useRef(false);
  const env = envForLevel(progress.level);
  const config = levelConfig(progress);

  // A clean slate each time the game opens (the store outlives the component).
  useState(() => { useRunner.getState().reset(); return null; });

  useEffect(() => () => clearTimeout(fbTimer.current), []);

  // Sound: made once, silent until the student starts a run (./runner/audio.js).
  useEffect(() => {
    audio.current = new RunnerAudio({ sfx: settings.sfx, music: settings.music, volume: settings.volume });
    return () => { audio.current?.dispose(); audio.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit; changes are applied below
  }, []);

  const onTick = useCallback((s) => useRunner.setState({ stats: s }), []);
  const [engineOptions] = useState(() => ({ character: settings.character, quality: settings.quality, reduced, env, onEvent: (t, d) => onEvent.current(t, d), onTick }));

  // The 2D game where WebGL is missing (or the 3D view failed to start).
  useEffect(() => {
    if (mode3d !== '2d' || !host.current) return undefined;
    const g = new FallbackGame(host.current, { reduced, onEvent: (t, d) => onEvent.current(t, d), onTick });
    game.current = g;
    setReady(true);
    return () => { g.dispose(); game.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one fallback per switch to 2D
  }, [mode3d, started]);
  const onReady = useCallback((g) => { game.current = g; if (g && gltfRef.current) g.setModel(gltfRef.current); if (g && kitRef.current) g.setKit(kitRef.current); setReady(!!g); }, []);
  const onKit = useCallback((m) => { kitRef.current = m; game.current?.setKit?.(m); setKit(true); }, []);
  const onModel = useCallback((m) => { gltfRef.current = m; setGltf(m); game.current?.setModel?.(m); }, []);
  const onFail = useCallback(() => { setReady(false); setMode3d('2d'); }, []);

  // Settings → engine and sound.
  const first = useRef(true);
  useEffect(() => { audio.current?.apply({ sfx: settings.sfx, music: settings.music, volume: settings.volume }); }, [settings.sfx, settings.music, settings.volume]);
  useEffect(() => { game.current?.setReduced(reduced); }, [reduced]);
  useEffect(() => { if (!first.current) game.current?.setQuality(settings.quality); }, [settings.quality]);
  useEffect(() => { if (!first.current) game.current?.setCharacter(settings.character); first.current = false; }, [settings.character]);
  useEffect(() => { game.current?.setEnvironment(env); }, [env, gltf]);

  // Paused whenever a panel is open over a run: the sim, gates, timer and sound all stop.
  useLayoutEffect(() => {
    const p = screen === 'play' && modal !== null;
    game.current?.setPaused(p);
    if (screen === 'play') audio.current?.suspend(p);
  }, [screen, modal]);

  const sfx = (name) => audio.current?.play(name);

  /** The level is over: the report (kept for later), the platform's stars, the result screen. */
  const finish = (s, cleared) => {
    const total = s.gatesTotal;
    const report = engine.current?.report({ level: progress.level, cleared, hearts: s.hearts, score: s.score, total, env, at: Date.now() })
      || { attempted: 0, correct: 0, wrong: 0, accuracy: 0, avgResponseMs: null, bestStreak: 0, topics: {}, level: progress.level };
    const stars = starsForFixed(report.correct, passMark(total), total);
    const newBest = recordRun({ dist: s.dist, score: s.score, report });
    set({ result: { cleared, stars, score: s.score, hearts: s.hearts, total, pass: passMark(total), report, newBest, key: Date.now() } });
    setTimeout(() => useRunner.setState((st) => (st.screen === 'play' ? { screen: 'over' } : {})), cleared ? 1600 : 1100);
  };

  // What the engine reports.
  useLayoutEffect(() => {
    onEvent.current = (type, d) => {
      if (type === 'countdown') {
        set({ count: d.n });
        sfx(d.n ? 'count' : 'go');
        if (d.n === 0) setTimeout(() => useRunner.setState((st) => (st.count === 0 ? { count: null } : {})), 650);
      } else if (type === 'crash') { sfx('crash'); set((st) => ({ hurt: st.hurt + 1 })); }
      else if (type === 'question') sfx('tick');
      else if (type === 'gate') {
        engine.current?.record({ q: d.q, picked: d.picked, ok: d.ok, responseMs: d.responseMs });
        clearTimeout(fbTimer.current);
        if (d.ok) {
          sfx('correct');
          set({ fb: { choice: d.picked, id: d.q.id + d.stats.gatesDone, ok: true, points: 100 + 10 * Math.min(d.streak - 1, 10), streak: d.streak } });
          fbTimer.current = setTimeout(() => set({ fb: null }), 1100);
        } else {
          sfx('wrong');
          set((st) => ({ hurt: st.hurt + 1, fb: { choice: d.picked, id: d.q.id + d.stats.gatesDone, ok: false, picked: d.q.options[d.picked], right: d.q.answer, explain: d.q.explain } }));
          fbTimer.current = setTimeout(() => set({ fb: null }), 3600);
        }
      } else if (type === 'over' || type === 'clear') {
        sfx(type === 'clear' ? 'clear' : 'over');
        audio.current?.setMood('menu');
        finish(d.stats, type === 'clear');
      } else if (type === 'power') sfx('power');
      else if (type === 'shieldBreak' || type === 'smash') sfx('shield');
      else if (['lane', 'jump', 'slide', 'land', 'coin'].includes(type)) sfx(type);
    };
  });

  const unlock = () => audio.current?.unlock();

  const begin = (snapshot) => {
    unlock();
    clearTimeout(fbTimer.current);
    if (!snapshot) {
      // A new level run: a fresh question engine from the level's kept random numbers (same level, same questions),
      // with the answers dealt into lanes afresh every time. More Medium questions as the levels climb (≤ 40%).
      const laneSeed = crypto.getRandomValues(new Uint32Array(1))[0];
      engine.current = new QuestionEngine({ levelNo: progress.level, gates: config.gates, unique: true }, rngFrom(levelSeed(progress.level)), rngFrom(laneSeed));
      const q = engine.current;
      game.current?.setEnvironment(env);
      game.current?.setLevel({ ...config, questionSource: () => q.next() });
    }
    sfx('start');
    audio.current?.setMood('run');
    audio.current?.suspend(false);
    set((st) => ({ saved: null, result: null, modal: null, back: null, count: null, fb: null, reportOpen: false, screen: 'play', runId: st.runId + 1 }));
    game.current?.startRun(snapshot);
  };

  // 2026-12-19 (the user): no menu screen. After the level page the board is black, counts 3 2 1, and the run
  // starts by itself as soon as the engine is ready; the black lifts on GO.
  const play = () => { if (!ready || begun.current) return; begun.current = true; begin(null); };
  const playRef = useRef(play);
  playRef.current = play;
  const [veil, setVeil] = useState(true);
  useEffect(() => { if (started && ready) playRef.current(); }, [started, ready]);
  useEffect(() => { if (screen === 'play' && count === 0) setVeil(false); }, [screen, count]);

  const pause = useCallback(() => {
    if (useRunner.getState().screen !== 'play') return;
    game.current?.setPaused(true);
    audio.current?.play('click');
    useRunner.setState((st) => ({ modal: st.modal || 'pause' }));
  }, []);
  const togglePause = () => { if (modal === 'pause') { sfx('click'); set({ modal: null }); } else pause(); };

  // Keyboard: lanes, jump, slide, pause. Never while typing in a field.
  useEffect(() => {
    const onKey = (e) => {
      unlock();
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      const k = e.key;
      if (k === 'Escape' || k === 'p' || k === 'P') {
        if (typing && k !== 'Escape') return;
        if (screen === 'play') { e.preventDefault(); if (modal) set({ modal: null }); else pause(); }
        return;
      }
      if (typing || screen !== 'play' || modal) return;
      const act = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', ArrowDown: 'slide', s: 'slide', S: 'slide' }[k];
      if (act) { e.preventDefault(); if (!e.repeat) game.current?.input(act); }
      else if (['1', '2', '3'].includes(k) && !e.repeat) { e.preventDefault(); game.current?.answer?.(Number(k) - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Leaving the tab pauses the run and the sound.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { if (screen === 'play') set({ modal: modal || 'pause' }); audio.current?.suspend(true); }
      else if (screen !== 'play') audio.current?.suspend(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [screen, modal, set]);

  // Swipes: one move per swipe, as soon as the finger has travelled far enough.
  const swipe = useRef(null);
  const onPointerDown = (e) => {
    unlock();
    if (screen !== 'play' || modal) return;
    swipe.current = { x: e.clientX, y: e.clientY, done: false };
  };
  const onPointerMove = (e) => {
    const s = swipe.current;
    if (!s || s.done) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    s.done = true;
    game.current?.input(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'jump' : 'slide');
  };
  const onPointerUp = () => { swipe.current = null; };

  const over = screen === 'over' && !!result;
  const passed = !!result && result.stars > 0;
  const out = !result ? '' : result.cleared ? 'cleared' : result.hearts > 0 ? 'crash' : 'hearts';
  const playing = started && !over;

  // The dock is already scrolled when a level starts. Align the preceding
  // tab on its new boundary after the runner-specific spacing takes effect.
  useLayoutEffect(() => {
    if (!playing) return;
    const tab = document.querySelector('[data-bottom-nav] [data-active-tab]');
    if (!tab?.clientWidth) return;
    (tab.previousElementSibling || tab).scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
  }, [playing]);

  return (
    <GameShell
      title="Math Runner 3D"
      tone="bg-gradient-to-br from-sky-500 to-indigo-600"
      score={`${stats.gatesDone}/${stats.gatesTotal || config.gates}`}
      scoreLabel="Questions"
      progress={progress}
      onRestart={progress.retry}
      onExit={onExit}
      paused={playing && modal === 'pause'}
      pauseCover={false}
      onPause={playing && screen === 'play' && !result ? togglePause : undefined}
      intro={
        !started
          ? {
              gameId: progress.gameId,
              level: progress.level,
              objective: `Answer ${passMark(config.gates)} of ${config.gates} questions right to clear the level — ${twoStarMark(config.gates)} for 2 stars, all ${config.gates} for 3. You have 3 hearts.`,
              stars: starsOn(progress.gameId, progress.level),
              onStart: () => { unlock(); setStarted(true); }
            }
          : null
      }
      result={
        over
          ? {
              passed,
              stars: result.stars,
              headline: passed ? `Level ${progress.level} cleared!` : out === 'hearts' ? 'Out of hearts' : 'Nearly there',
              detail: `${result.report.correct} of ${result.total} correct${passed ? '' : ` · ${result.pass} needed`}`,
              atEnd: progress.atEnd,
              onNext: progress.advance,
              onRetry: progress.retry
            }
          : null
      }
    >
      {result && (
        <StarRecorder key={result.key} progress={progress} stars={result.stars}
          metrics={{ correct: result.report.correct, wrong: result.report.wrong, hints: 0, score: result.score }} />
      )}
      {playing && (
        // Fills the frame's board edge to edge; the frame's own zoom is undone so the 3D canvas stays sharp.
        <div className="mr-frame -mx-4 -my-6 sm:-mx-7 sm:-my-8 lg:[zoom:0.8696] xl:[zoom:0.8]">
          <div
            className="relative h-[min(72svh,42rem)] min-h-[26rem] overflow-hidden rounded-3xl bg-gradient-to-b from-sky-400 via-sky-200 to-emerald-300 text-slate-900 select-none"
            style={{ touchAction: 'none' }}
            data-math-runner data-screen={screen} data-modal={modal || ''} data-dist={stats.dist} data-lane={stats.lane} data-hearts={stats.hearts}
            data-gates={`${stats.gatesDone}/${stats.gatesTotal}`} data-streak={stats.streak} data-correct={stats.correct ?? 0} data-wrong={stats.wrong ?? 0}
            data-y={stats.y.toFixed(2)} data-sliding={stats.sliding ? 'true' : 'false'} data-reduced={reduced ? 'true' : 'false'}
            data-env={env} data-render={mode3d} data-model={gltf ? 'glb' : 'procedural'} data-kit={kit ? 'true' : 'false'} data-character={settings.character}
            onPointerDownCapture={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          >
            <style>{RUNNER_CSS}{PLAY_CSS}</style>
            <div ref={host} className="absolute inset-0" aria-hidden="true">
              {mode3d === '3d' && <RunnerCanvas options={engineOptions} onReady={onReady} onFail={onFail} onModel={onModel} onKit={onKit} />}
            </div>
            {veil && <div className="absolute inset-0 z-10 bg-black" data-veil />}
            {playing && modal === 'pause' && (
              // The whole frame is covered while paused: nothing of the run or its read-out shows through.
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-slate-950/90 backdrop-blur-sm" role="dialog" aria-label="Paused">
                <p className="text-xl font-black text-white">Paused</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-indigo-600 px-7 text-base font-black text-white shadow-[0_4px_0_#312e81]">▶ Resume</button>
              </div>
            )}
            {screen !== 'menu' && (
              <>
                <Hud stats={stats} hurt={hurt > 0 && !reduced ? hurt : 0} />
                {screen === 'play' && !modal && <AnswerPanel feedback={fb} question={stats.question} gatesDone={stats.gatesDone} gatesTotal={stats.gatesTotal} contrast={settings.contrast} large={settings.largeText} onAnswer={(i) => game.current?.answer?.(i)} />}
                {screen === 'play' && <Feedback fb={fb} contrast={settings.contrast} />}
                {hurt > 0 && !reduced && <div key={hurt} className="mr-hurt pointer-events-none absolute inset-0 z-[5]" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(244,63,94,.55))' }} />}
                {screen === 'play' && <Countdown n={count} light={veil} />}
              </>
            )}
          </div>
        </div>
      )}
    </GameShell>
  );
}
