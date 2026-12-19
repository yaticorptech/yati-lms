import { useState, useEffect, useRef, useContext } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { AuthContext } from '../../context/AuthContext';
import {
  Check, Sparkles, Target, Award, CalendarCheck, PartyPopper,
  ListTodo, ChevronDown, GraduationCap, Clock3, Map, Play, Trophy, Plus, Zap,
  BookOpen, MonitorPlay, ArrowRight, Loader2, Lock
} from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import AiBudgetNotice from '../../components/AiBudgetNotice';
import { useCelebrate } from '../../components/ui/Celebration';
import Button from '../../components/ui/Button';
import Card, { CardHeader } from '../../components/ui/Card';
import useLevelProgress from '../../context/useLevelProgress';
import EmptyState from '../../components/ui/EmptyState';
import LoadError from '../../components/ui/LoadError';
import TaskStudyPanel from '../../components/study/TaskStudyPanel';
import MissionArt from '../../components/plan/MissionArt';
import LessonProgress from '../../components/study/LessonProgress';
import YatiLoader from '../../../components/YatiLoader';
import useMinimumLoading from '../../../hooks/useMinimumLoading';
import { useMascot } from '../../mascot/useMascot';
import { useXpRule, useRewards } from '../../../context/useRewards';
import { usePointLoopAt } from '../../../components/loopGuide';
import { useLoopHidden } from '../../../components/loopVisibility';
import { isWalletCancel } from '../../../utils/walletCharge';
import GeminiCreditTip from '../../../components/GeminiCreditTip';
import '../../components/roadmap/roadmapMotion.css';
import useJobsAccess from '../../../hooks/useJobsAccess';

// What a task WILL pay is the admin's 'career_task' rule (useXpRule in the
// component) — a promise, shown only while there is a rule to promise (it is
// null while Rewards is locked, 0 when the rule pays nothing). What a finished
// task DID pay is its own `xpPaid`, read by the server off the XP ledger: the
// rule may have changed since, and a task re-finished after a reopen is paid
// once.

// The circumference of the progress ring, once. The ring is drawn as a full
// circle and revealed with `stroke-dashoffset`, which is what lets it sweep
// from nothing to the day's real figure instead of appearing already drawn.
const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

// How often, and for how long, the page re-asks while another request is still
// building today's plan: every 2.5s for up to two minutes.
const PLAN_POLL_MS = 2500;
const PLAN_POLL_LIMIT = 48;

/* Where the cleared-day motes start from and how far apart they are in time.
   Fixed rather than random so the pattern is the same every render and a
   re-render cannot restart them all at once. */
const CLEAR_MOTES = [
  { glyph: '✨', left: '6%', bottom: '18%', delay: '-0.2s' },
  { glyph: '⭐', left: '22%', bottom: '8%', delay: '-1.6s' },
  { glyph: '✨', left: '41%', bottom: '24%', delay: '-2.9s' },
  { glyph: '🎉', left: '58%', bottom: '6%', delay: '-0.9s' },
  { glyph: '✨', left: '74%', bottom: '20%', delay: '-3.6s' },
  { glyph: '⭐', left: '88%', bottom: '10%', delay: '-2.2s' }
];

const dayLabel = (d) =>
  d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
// For a phone, where "Monday 28 September" beside the ring broke into two
// lines of letter-spaced capitals.
const shortDayLabel = (d) =>
  d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/* How a cleared day should be sent off, which depends on when it was cleared.
   The line used to say "enjoy the evening" unconditionally, so a student who
   finished their plan before breakfast was told the day was over. Ordered by
   the hour they stop applying. */
const DAY_PHASES = [
  { until: 12, closer: 'the rest of the day is yours' },
  { until: 17, closer: 'enjoy the afternoon' },
  { until: 24, closer: 'enjoy the evening' }
];

const readClock = () => {
  const now = new Date();
  const hour = now.getHours();
  return { label: dayLabel(now), shortLabel: shortDayLabel(now), closer: DAY_PHASES.find((p) => hour < p.until).closer };
};

/**
 * The date and the time of day, kept true for as long as the page is open.
 *
 * Both used to be read once, when the module was first evaluated. A tab left
 * open overnight — which is the normal way a study page is used — then sat
 * there headed with yesterday's date above today's tasks. It re-reads itself
 * at each boundary that could change what it says, and at no other time.
 */
function useDayClock() {
  const [clock, setClock] = useState(readClock);

  useEffect(() => {
    let timer;
    const schedule = () => {
      const now = new Date();
      const next = new Date(now);
      // `setHours(24, …)` rolls into tomorrow morning, which is exactly the
      // boundary the last phase of the day needs.
      next.setHours(DAY_PHASES.find((p) => now.getHours() < p.until).until, 0, 0, 0);
      // A second of slack, so a timer that fires a hair early does not read
      // the old hour and then wait a whole phase to correct itself.
      timer = setTimeout(() => {
        setClock(readClock());
        schedule();
      }, next - now + 1000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  return clock;
}

/**
 * A number that travels to its new value rather than jumping to it.
 *
 * Used on the XP in the header: ticking a task moves that figure, and a number
 * that counts up is the cheapest way to say "this just went up because of what
 * you did" without another badge on the screen. Starts from zero on arrival,
 * and respects the OS motion setting by landing immediately.
 */
function useCountUp(value, duration = 900) {
  const [shown, setShown] = useState(0);
  // Where the next run should start from. Mirrored in an effect rather than
  // written during render, so a re-render that does not commit cannot move it.
  const shownRef = useRef(0);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return undefined;
    // Asked for no motion: the number lands on the first frame instead of
    // travelling. Still a frame rather than a synchronous set, so the whole
    // path through this effect is the same one.
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let raf;
    const start = performance.now();
    const step = (now) => {
      const t = reduced ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return shown;
}


export default function Planner() {
  // The admin's 'career_task' rule (Rewards → Reward rules), not a number of our own.
  // null (Rewards locked, or not loaded yet) or 0 means there is no XP to promise.
  const TASK_XP = useXpRule('career_task');
  const promisesXp = TASK_XP > 0;
  const { markEventsSeen } = useRewards();
  const { user, refresh } = useContext(AuthContext);
  // Up here with the other hooks: the line that reads it sits below the
  // page's early returns.
  const levelInfo = useLevelProgress(user?.xp, user?.level);
  const [tasks, setTasks] = useState([]);
  const [plannerContext, setPlannerContext] = useState(null);
  const [day, setDay] = useState(null);
  const [loading, setLoading] = useState(true);
  // Today's plan did not arrive at all (offline, a 500). Kept apart from an
  // empty day, which offers "Generate today's task": a dropped connection
  // must not read as a day with nothing in it.
  const [loadFailed, setLoadFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  // Which task's tick is in flight, so only that one disables.
  const [ticking, setTicking] = useState(null);
  // Only one task's lesson is open at a time — two embedded players competing
  // for attention defeats the point of a focused daily plan.
  const [openTaskId, setOpenTaskId] = useState(null);
  // Finished tasks whose steps the student has asked to see again. Empty by
  // default: once a task is done its steps are a record, not an instruction.
  const [openSteps, setOpenSteps] = useState(() => new Set());

  const toggleSteps = (id) =>
    setOpenSteps((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toast = useToast();
  // A demo (presentation) card: no waiting on today's tasks (server: services/fullAccess.js).
  const { fullAccess } = useJobsAccess();
  const celebrate = useCelebrate();
  const mascot = useMascot();
  // The date and the sign-off, live rather than frozen at module load.
  const { label: todayLabel, shortLabel: todayShortLabel, closer: dayCloser } = useDayClock();

  // Clearing the day is a once-per-day event. Without this guard, re-opening a
  // finished task and letting its gates re-report would throw the confetti
  // again for work that was already celebrated.
  const dayCelebratedRef = useRef(false);

  // The latest committed task list, for handlers that finish after an await —
  // by then the `tasks` they closed over may be several renders old.
  const tasksRef = useRef(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // While another request is still building today's plan, the server answers
  // 'generating' with no tasks yet. This page used to read that as an empty
  // day and offer "Generate today's task", which made a second task and a
  // second AI call on top of the one already coming. Now it keeps the loader
  // up and asks again until the day settles. `alive` stops a poll landing
  // after the page is gone.
  const pollRef = useRef({ timer: 0, alive: true });

  /**
   * Read today's plan. `fresh` goes past the section's read cache — every
   * poll and every button that asks again must reach the server, or "Check
   * again" just hands back the answer it is meant to replace. `retry` is the
   * failed day's "Try again": the one read that may build it again (the
   * server otherwise reports a failed day as failed, so a failure is not
   * re-spent on every visit).
   */
  const loadTasks = async (attempt, { fresh = false, retry = false } = {}) => {
    clearTimeout(pollRef.current.timer);
    let building = false;
    let failed = false;
    try {
      const { data } = await api.get('/tasks', {
        ...(retry ? { params: { retry: 1 } } : {}),
        ...(fresh || retry || attempt > 0 ? { fresh: true } : {})
      });
      if (!pollRef.current.alive) return null;
      if (Array.isArray(data)) {
        setTasks(data);
      } else {
        setTasks(data.tasks || []);
        setPlannerContext(data.context || null);
        setDay(data.day || null);
        building = data.day?.status === 'generating' && !data.tasks?.length;
      }
      setLoadFailed(false);
      if (!building) {
        setLoading(false);
        return data;
      }
    } catch (err) {
      console.error(err);
      failed = true;
    }
    if (!pollRef.current.alive) return null;

    // A build is one AI call, well under a minute. Past the cap the page stops
    // waiting and says the day is still being prepared, with a button to look
    // again — the server releases an abandoned build on its own after a few
    // minutes, so a later look can rebuild it.
    if (building && attempt < PLAN_POLL_LIMIT) {
      pollRef.current.timer = setTimeout(() => loadTasks(attempt + 1), PLAN_POLL_MS);
      return null;
    }
    if (failed) setLoadFailed(true);
    setLoading(false);
    return null;
  };

  // Every outside caller starts a fresh round of polling. Takes no arguments,
  // so it is safe to hand straight to onClick.
  const fetchTasks = () => loadTasks(0, { fresh: true });

  /** "Retry" after the plan did not load at all. */
  const retryLoad = async () => {
    setRetrying(true);
    await loadTasks(0, { fresh: true });
    setRetrying(false);
  };

  /**
   * "Try again" on a day whose build failed: asks the server to build it
   * again. Inside the failed day's short cooldown the server answers with the
   * same failure (and spends nothing), so say so rather than look broken.
   */
  const retryPlan = async () => {
    setRetrying(true);
    const data = await loadTasks(0, { retry: true });
    setRetrying(false);
    const until = data?.day?.status === 'failed' && data.day.retryAfter ? new Date(data.day.retryAfter) : null;
    if (until && until > Date.now()) {
      const seconds = Math.max(1, Math.ceil((until - Date.now()) / 1000));
      toast.info(
        seconds <= 90 ? `Give it ${seconds} seconds, then try again.` : 'Give it a little while, then try again.',
        'Not yet'
      );
    }
  };

  useEffect(() => {
    const poll = pollRef.current;
    poll.alive = true;
    // The first read may come from the section's cache, so returning to the
    // tab is instant; a day still building or failed is never cached.
    loadTasks(0);
    return () => {
      poll.alive = false;
      clearTimeout(poll.timer);
    };
    // Mount only: loadTasks is a fresh function every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * One more task for today, on request.
   *
   * The plan gives one task because a list of five gets abandoned — but that is
   * about what the student is handed, not a ceiling on what they can ask for.
   * Someone who finished early should be able to keep going today.
   */
  const handleAddAnother = async () => {
    // One more only once today's plan is cleared; the button is disabled
    // before then, this just makes sure a stray call cannot get past it.
    if (!canAddAnother) return;
    setAddingTask(true);
    try {
      const { data } = await api.post('/tasks/another');
      await fetchTasks();
      // A cleared day can be cleared again — the celebration is owed a second
      // time if they finish the extra task too.
      dayCelebratedRef.current = false;
      toast.success(
        data.overBudget
          ? `"${data.task.title}" added — that is past your planned time for today.`
          : `"${data.task.title}" is on your plan.`,
        'One more task'
      );
    } catch (err) {
      if (!isWalletCancel(err)) toast.error(err.response?.data?.message || 'Could not generate another task.');
    } finally {
      setAddingTask(false);
    }
  };

  /**
   * Tick a task off by hand.
   *
   * Only reachable for tasks with nothing to learn first. The server routes
   * this through the same completeTask path the lessons use, so a manual tick
   * and a finished lesson award identical XP.
   */
  const handleManualToggle = async (task) => {
    const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
    setTicking(task._id);
    try {
      const { data } = await api.put(`/tasks/${task._id}`, { status: nextStatus });
      if (nextStatus === 'Completed') {
        await handleAutoCompleted(data, { byHand: true });
      } else {
        setTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, status: 'Pending', completedAt: null } : t))
        );
        // Reopening a task means the day is no longer cleared, so the
        // celebration is owed again if they finish it a second time.
        dayCelebratedRef.current = false;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update that task.');
    } finally {
      setTicking(null);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const { data } = await api.post('/tasks/generate');
      await fetchTasks();
      // Singular: this endpoint now creates one task, like every other path.
      toast.success(
        data.tasks?.[0]?.title
          ? `"${data.tasks[0].title}" is on your plan.`
          : 'Your task is ready.',
        'Plan ready'
      );
    } catch (err) {
      // Today already has its task, or another request is building it. Not
      // a failure: show what is there (or wait for it) instead of an error.
      if (err.response?.status === 409) {
        setLoading(true);
        await fetchTasks();
        // 'failed': today's build failed moments ago and is still cooling
        // down — the failed card it brings back says what to do.
        if (err.response.data?.code !== 'failed') {
          toast.info(err.response.data?.message || 'Today already has its task.', 'Already planned');
        }
      } else {
        toast.error(err.response?.data?.message || 'Failed to generate tasks.');
      }
    } finally {
      setGenerating(false);
    }
  };

  /**
   * A lesson was built (or loaded) for a task, so it now completes itself —
   * drop its manual tick without waiting for a refetch.
   */
  const handleLessonReady = (taskId) => {
    setTasks((prev) => {
      // Returning the same array when nothing changed makes React bail out.
      // Rebuilding it every time would hand the panel a new `task` object on
      // each call, which re-creates its callbacks and restarts the notes
      // dwell timer — so the read gate could never elapse.
      //
      // The same reasoning is why gate progress is NOT streamed back into this
      // list while a panel is open: the open panel draws its own live stepper,
      // and pushing every ping through here would restart that timer again.
      if (!prev.some((t) => t._id === taskId && !t.hasLesson)) return prev;
      return prev.map((t) => (t._id === taskId ? { ...t, hasLesson: true } : t));
    });
  };

  /**
   * The lesson finished the task on its own — reflect it, and mark the moment.
   *
   * The server has already completed it and awarded XP, so this only mirrors
   * the new status; it must not fire another update or the task would be
   * written twice.
   */
  const handleAutoCompleted = async (completedTask, { xp = 0, byHand = false, score, taskXp = 0 } = {}) => {
    // What the server actually gave, read back rather than assumed. Both the
    // lesson path and the manual tick come through here, so the reward — and
    // the level-up behind it — is worked out once and cannot drift between
    // the two ways a task can be finished.
    const xpBefore = Number(user?.xp) || 0;
    const levelBefore = Number(user?.level) || 1;
    const fresh = await refresh?.();
    const gained = xp || Math.max(0, (Number(fresh?.xp) || xpBefore) - xpBefore);
    const newLevel = Number(fresh?.level) || levelBefore;
    const leveledUp = newLevel > levelBefore;

    // Applied to the latest list, not the one this handler closed over: it
    // runs after an await, and a list captured before it would write back
    // whatever was stale in it (a task added or ticked in the meantime).
    // `xpPaid` is what the task's own completion paid: the server sends it
    // with a ticked task, and a lesson reports it as `taskXp`. The larger of
    // what is known, since a task finished again after a reopen pays nothing
    // new but was paid the first time.
    const markDone = (list) =>
      list.map((t) =>
        t._id === completedTask._id
          ? {
              ...t,
              status: 'Completed',
              completedAt: completedTask.completedAt,
              xpPaid: Math.max(Number(t.xpPaid) || 0, Number(completedTask.xpPaid) || 0, Number(taskXp) || 0)
            }
          : t
      );
    setTasks((prev) => markDone(prev));
    const after = markDone(tasksRef.current);
    // Every finished task, lesson or tick: the mascot jumps and walks on to
    // the next one. After the refresh above, so a quiz's own verdict comes first.
    mascot.stepCompleted();

    const remaining = after.filter((t) => t.status !== 'Completed').length;
    const clearedTheDay = remaining === 0 && after.length > 0;

    // ⚡ The rarest thing that can happen here, so it takes precedence over
    // both the day-cleared and the single-task celebration. Crossing a level
    // used to pass in complete silence: the ring on the Overview simply read a
    // higher number the next time the student happened to look at it.
    if (leveledUp) {
      dayCelebratedRef.current = clearedTheDay || dayCelebratedRef.current;
      // This page celebrates the level itself, at the moment it happens. The
      // rewards overlay queues the same level-up from the server and used to
      // show it again a few seconds later — so it is marked seen here, for
      // every level this task crossed.
      for (let reached = levelBefore + 1; reached <= newLevel; reached += 1) {
        markEventsSeen?.({ kind: 'level_up', level: reached });
      }
      celebrate({
        kind: 'level',
        icon: Trophy,
        title: `Level ${newLevel}`,
        message:
          clearedTheDay
            ? `That task cleared today's plan and took you up a level.`
            : `That task took you over the line. You are Level ${newLevel}.`,
        xp: gained,
        score,
        progress: `Level ${levelBefore} → ${newLevel}`
      });
      return;
    }

    if (clearedTheDay && !dayCelebratedRef.current) {
      dayCelebratedRef.current = true;
      celebrate({
        kind: 'day',
        icon: Trophy,
        title: "That's the whole day",
        message: `Every task on today's plan is done. Come back tomorrow and the streak grows.`,
        xp: gained,
        score,
        progress: `${after.length} / ${after.length} done`
      });
    } else {
      celebrate({
        kind: 'task',
        title: 'Task complete',
        // A task ticked by hand had no lesson to finish, so it must not be
        // congratulated for finishing one.
        message: byHand
          ? 'Ticked off. That is one less thing on today.'
          : 'Lesson finished and every answer right — ticked off for you.',
        xp: gained,
        score,
        progress: `${after.length - remaining} / ${after.length} done today`
      });
    }
  };

  // Today's plan is built on the first request of the day, so the initial load
  // can carry a Gemini call. Say so rather than showing a bare spinner.
  const showLoader = useMinimumLoading(loading);

  /* The ring starts empty and sweeps to the day's real figure. It is held at
     zero until two frames after the loader clears, because a transition whose
     start value was never painted does not animate — the browser simply sees
     the finished number. */
  const [ringReady, setRingReady] = useState(false);
  useEffect(() => {
    if (showLoader) return undefined;
    // Two frames, so the empty ring is genuinely painted before the value it
    // transitions to is set. Someone who asked for no motion gets it on the
    // first frame, since there is no sweep for the empty state to introduce.
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let inner;
    const outer = requestAnimationFrame(() => {
      if (reduced) {
        setRingReady(true);
        return;
      }
      inner = requestAnimationFrame(() => setRingReady(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      if (inner) cancelAnimationFrame(inner);
    };
  }, [showLoader]);

  // XP counts up to what the day's finished tasks actually paid.
  const earnedTotal = tasks
    .filter((t) => t.status === 'Completed')
    .reduce((sum, t) => sum + (Number(t.xpPaid) || 0), 0);
  const earnedXp = useCountUp(earnedTotal);

  // Today's plan cleared: Loop, the site's mascot, runs over to "Generate
  // another task" and tells the student they can have one more. Not while a
  // lesson is open (Loop is hidden then), and not while the celebration is up
  // (usePointLoopAt waits for a popup to close): it goes once both are out of
  // the way. Once for each time the day is cleared, keyed on the task count,
  // so finishing an extra task brings it back, but a second visit to the same
  // finished day does not.
  const loopHidden = useLoopHidden();
  const planCleared = tasks.length > 0 && tasks.every((t) => t.status === 'Completed');
  const offersAnother = planCleared && day?.status !== 'no-roadmap' && day?.status !== 'exam-eve';
  usePointLoopAt(
    !showLoader && offersAnother && !addingTask && !loopHidden && openTaskId === null
      ? '[data-explain="another-task"]'
      : null,
    { oncePerDay: `another-task:${user?._id || user?.id || 'me'}:${tasks.length}`, scroll: true }
  );
  // Hooks stay above the loader return; the day's state is read from the
  // tasks directly since `dayCleared` is derived further down.
  /* Set by the day itself: cheering once it is cleared, rolling its
     sleeves up while anything is left. */
  if (showLoader) return <YatiLoader label="Building today's plan" />;
  // Nothing arrived. Shown as a failure with a retry, never as an empty day.
  if (loadFailed && !day && tasks.length === 0) {
    return <LoadError title="We couldn't load today's plan" onRetry={retryLoad} retrying={retrying} />;
  }

  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const remaining = tasks.length - completed;
  const needsRoadmap = day?.status === 'no-roadmap';
  // The page gave up waiting on a build that has not finished yet.
  const stillBuilding = day?.status === 'generating' && tasks.length === 0;
  // Tomorrow is an exam, so today was deliberately left empty. Without this the
  // page would say "no tasks for today" and offer to generate one, which reads
  // as a fault and undoes the very thing the clear day is for.
  const examEve = day?.status === 'exam-eve';
  const exams = day?.exams || [];
  const allDone = tasks.length > 0 && remaining === 0;
  // "Generate another task" opens once today's are done — or at any time on a demo (presentation)
  // card, which shows the product without waiting (server: services/fullAccess.js).
  const canAddAnother = allDone || fullAccess;

  // The one task to pick up now. Marking it removes the smallest possible
  // decision between arriving on this page and starting work.
  const nextTask = tasks.find((t) => t.status !== 'Completed');
  const nextTaskId = nextTask?._id;
  // The one thing worth saying beside it: whether today's plan alone
  // would cross the next level. Everything else the hero used to carry —
  // streak, skill, a line of encouragement — is already said on the Overview.
  const level = levelInfo;
  const canLevelToday = promisesXp && remaining > 0 && level.remaining <= remaining * TASK_XP;
  // Today's plan could not be built. Two kinds: the AI allowance is spent
  // (it has a code, and a time it comes back), or generation broke.
  const dayFailed = day?.status === 'failed';
  const allowanceSpent = dayFailed && !!day?.code;
  const allowanceBack = allowanceSpent && day?.resetsAt && new Date(day.resetsAt) <= new Date();
  const doneFraction = tasks.length ? completed / tasks.length : 0;
  const dayCleared = tasks.length > 0 && remaining === 0;
  // Yesterday's tasks the day ran out on: the chip in the banner (see below).
  const skippedYesterday = Number(day?.skippedYesterday) || 0;
  // How much of the ring is left hidden. Held at the full circumference until
  // the first paint is behind us, so the sweep has somewhere to start.
  const ringOffset = RING_C * (1 - (ringReady ? doneFraction : 0));

  /* One honest line about where the day stands. It never claims progress that
     has not happened, and it never nags: the "not started" case offers the
     first task rather than pointing out that nothing is done. Partway through
     the day there is no line (asked 2026-10-15): the ring beside it already
     says how many are done. */
  const missionLine = examEve
    ? 'Revise, rest, and go in ready.'
    : tasks.length === 0
      ? "Your plan for today will appear here."
      : dayCleared
        ? `Every task done. That's the day cleared — ${dayCloser}.`
        : completed === 0
          ? `${tasks.length === 1 ? 'One task' : `${tasks.length} tasks`} today. Start at the top and the rest follows.`
          : null;

  return (
    <div className="space-y-6">
      {/* No "Add More Tasks" button and no time picker on purpose. The plan is
          the plan: one right-sized day, generated for the student, with nothing
          to configure before they can start on it. */}
      {/* No subtitle. The date and the task are the page; explaining the
          one-task rule in a sentence above them only described what was
          already visible underneath. */}
      {/* The day, said as a state rather than a title. A student opening this
          page wants to know three things — what day it is, how much is left,
          and whether it is worth starting now. The ring answers the second and
          the line answers the third; both are read from the real task list, so
          neither can flatter a day that has not happened. */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-journey-100 via-surface to-pink-50 shadow-float ring-1 ring-journey-200/70 ring-inset">
        <div
          aria-hidden
          className="fp-float pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-journey-300/50 blur-3xl"
        />
        <div
          aria-hidden
          className="fp-float-slow pointer-events-none absolute right-1/3 -bottom-28 h-64 w-64 rounded-full bg-pink-300/45 blur-3xl"
        />
        <div
          aria-hidden
          className="fp-float-settle pointer-events-none absolute -top-16 right-[8%] h-48 w-48 rounded-full bg-amber-200/50 blur-3xl"
        />
        {/* A fine highlight along the top edge, so the card reads as lit
            from above rather than flat. */}
        <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

        {/* A cleared day earns a little confetti that never lands — slow motes
            drifting up behind the text. Purely decorative, so it is hidden
            from assistive tech, and it exists only while the day is actually
            cleared rather than animating on every visit. The full celebration
            is the modal thrown at the moment of the last tick; this is what is
            left on the page afterwards. */}
        {dayCleared && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {CLEAR_MOTES.map((mote) => (
              <span
                key={mote.left}
                className="fp-mote absolute text-sm"
                style={{ left: mote.left, bottom: mote.bottom, animationDelay: mote.delay }}
              >
                {mote.glyph}
              </span>
            ))}
          </div>
        )}

        {/* The target bleeds to the right edge rather than sitting in a column
            of its own: boxed, it reads as a picture pasted onto the banner
            instead of as the banner itself. It says the same thing the ring on
            the left does — arrow still flying while there is work left, in the
            gold once the day is cleared — so it is `aria-hidden` and costs a
            screen reader nothing. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[32%] max-w-[380px] [mask-image:linear-gradient(to_right,transparent,black_8%)] lg:block"
        >
          <MissionArt cleared={dayCleared} className="h-full w-full" />
        </div>

        {/* A grid on a phone: the ring beside the date and the title, and
            the rest — the state of the day, the task, the XP — full width
            under them. As one wrapping row the ring took a third of a 360px
            screen and everything else squeezed into what was left: the date
            on two lines, the title on two, the task cut short. From sm it is
            the wrapping row it was, with the text as one column. */}
        <div className={`relative grid items-center gap-x-3 p-5 sm:flex sm:flex-wrap sm:gap-5 sm:p-6 md:min-h-[196px] lg:max-w-[68%] ${
          tasks.length > 0 ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-1'
        }`}>
          {tasks.length > 0 && (
            <div className="relative row-span-2 flex h-18 w-18 shrink-0 items-center justify-center sm:h-28 sm:w-28">
              {/* Two halos, and only one of them runs at a time. While there is
                  work left the badge breathes violet, which is the section's
                  "this is live" signal; once the day is cleared it sends out
                  green rings instead, so the change of state is visible from
                  the corner of the eye rather than only in the word below. */}
              <span
                aria-hidden
                className={`absolute inset-0 rounded-full bg-surface/70 shadow-card ring-1 ring-white/80 ${
                  dayCleared ? '' : 'fp-breathe'
                }`}
              />
              {dayCleared && (
                <>
                  <span aria-hidden className="fp-ring-victory pointer-events-none absolute inset-0 rounded-full ring-2 ring-emerald-400/70" />
                  <span
                    aria-hidden
                    className="fp-ring-victory pointer-events-none absolute inset-0 rounded-full ring-2 ring-sky-400/60"
                    style={{ animationDelay: '-1.3s' }}
                  />
                </>
              )}
              <svg viewBox="0 0 72 72" className="relative h-18 w-18 -rotate-90 sm:h-28 sm:w-28" aria-hidden>
                <defs>
                  <linearGradient id="fp-ring-grad" x1="0" y1="0" x2="1" y2="1">
                    {dayCleared ? (
                      <>
                        <stop offset="0%" stopColor="#19b96b" />
                        <stop offset="100%" stopColor="#1677ff" />
                      </>
                    ) : (
                      <>
                        <stop offset="0%" stopColor="#6c3bff" />
                        <stop offset="60%" stopColor="#c026d3" />
                        <stop offset="100%" stopColor="#ff6b22" />
                      </>
                    )}
                  </linearGradient>
                </defs>
                <circle cx="36" cy="36" r={RING_R} fill="none" strokeWidth="8" className="stroke-journey-100" />
                <circle
                  cx="36"
                  cy="36"
                  r={RING_R}
                  fill="none"
                  stroke="url(#fp-ring-grad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  /* A whole circle of dash, revealed by pulling the offset
                     back. Animating the offset rather than the dash array is
                     what makes this sweep round from the top instead of
                     stretching into place, and it is the one property SVG
                     rings are guaranteed to transition. */
                  strokeDasharray={RING_C}
                  strokeDashoffset={ringOffset}
                  className="fp-ring-draw"
                  style={{
                    // The glow used to be violet whatever the ring was doing,
                    // so a cleared day wore a green ring inside a purple halo.
                    filter: dayCleared
                      ? 'drop-shadow(0 0 8px rgb(25 185 107 / 0.5))'
                      : 'drop-shadow(0 0 6px rgb(108 59 255 / 0.45))'
                  }}
                />
              </svg>
              {/* Bounded by the badge rather than free-floating at its centre.
                  Left to size itself, "CLEARED" — seven letter-spaced capitals
                  — ran wider than the 80px ring on a phone and spilled out
                  over the rim. The word stays; the letter-spacing it cannot
                  afford at that size does not. */}
              <span className="absolute inset-0 flex flex-col items-center justify-center px-1.5 leading-none">
                <span className="text-lg font-black tabular-nums text-ink-900 sm:text-2xl">
                  {completed}/{tasks.length}
                </span>
                {/* On a phone the ring's hole is about 52px and narrowest
                    below the centre, where this line sits — "CLEARED" ran
                    into the ring however small it was set. A check says the
                    same thing in the space there is; the word returns from
                    sm up, where the ring is 112px. */}
                {dayCleared && (
                  <span
                    aria-hidden
                    className="fp-stamp-in mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm sm:hidden"
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                  </span>
                )}
                {dayCleared && <span className="sr-only sm:hidden">cleared</span>}
                <span
                  key={dayCleared ? 'cleared' : 'done'}
                  className={`mt-1 text-[0.5rem] font-black tracking-[0.06em] uppercase sm:text-[0.6rem] sm:tracking-[0.14em] ${
                    dayCleared ? 'fp-stamp-in hidden text-emerald-600 sm:block' : 'text-journey-600'
                  }`}
                >
                  {dayCleared ? 'cleared' : 'done'}
                </span>
              </span>
            </div>
          )}

          {/* Date, then title, then the state of the day — in that order and a
              beat apart, which is the order they are read in. `stagger` only
              runs once, on arrival. */}
          {/* `contents` on a phone: the lines inside place themselves on the
              grid, so the last two can span both columns. */}
          <div className="stagger contents sm:block sm:min-w-0 sm:flex-1">
            <p className="inline-flex items-center gap-1.5 justify-self-start rounded-full bg-surface/80 px-2.5 py-1 text-[0.68rem] font-black tracking-[0.16em] text-journey-700 uppercase shadow-sm ring-1 ring-journey-100 ring-inset">
              <CalendarCheck className="h-3.5 w-3.5 text-journey-500" aria-hidden />
              <span className="sm:hidden">{todayShortLabel}</span>
              <span className="hidden sm:inline">{todayLabel}</span>
            </p>
            {/* A step under 2xl on a phone: beside the ring, "Today's mission"
                at 2xl broke onto two lines on a 344px screen. */}
            <h1 className="mt-2 flex items-center gap-2 text-[1.4rem] leading-tight font-black tracking-tight sm:text-3xl md:text-4xl">
              {/* Keyed on the state, so the headline re-enters when the last
                  task turns "Today's mission" into "Today's mission complete"
                  rather than silently swapping a word mid-sentence. */}
              <span
                key={dayCleared ? 'complete' : 'open'}
                className={`fp-text-shimmer bg-clip-text text-transparent ${
                  dayCleared
                    ? 'animate-pop-in bg-gradient-to-r from-emerald-600 via-journey-600 to-sky-600'
                    : 'bg-gradient-to-r from-journey-700 via-brand-600 to-pink-600'
                }`}
              >
                {dayCleared ? "Today's mission complete" : "Today's mission"}
              </span>
              {/* Not on a phone: beside the ring, "Today's mission" has the
                  width for itself and no more. */}
              <Sparkles
                className={`hidden h-6 w-6 shrink-0 sm:block ${dayCleared ? 'fp-twinkle text-amber-400' : 'fp-bob-soft text-amber-400'}`}
                aria-hidden
              />
            </h1>
            {missionLine && <p className="col-span-full mt-2.5 text-sm font-semibold text-ink-600 sm:mt-1.5 sm:text-[0.95rem]">{missionLine}</p>}

            {(tasks.length > 0 || skippedYesterday > 0) && (
              <div className="col-span-full mt-4 flex flex-wrap items-center gap-3 sm:mt-5">
                {nextTask && (
                  /* Names the task to pick up now. This used to be a button that
                     only scrolled to the row below — on any screen where the
                     row was already in view it did nothing, and it never opened
                     the task. The row's own Start button is the one action, so
                     the hero just says what it is. */
                  <span className="fp-beacon animate-pop-in inline-flex max-w-full items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 px-4 py-2 text-sm font-black text-white shadow-md">
                    <span aria-hidden className="fp-blink h-2 w-2 shrink-0 rounded-full bg-white" />
                    <Target className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="hidden shrink-0 text-[0.68rem] tracking-[0.14em] uppercase sm:inline">Up next</span>
                    <span className="line-clamp-2 min-w-0 font-bold">{nextTask.title}</span>
                  </span>
                )}

                {/* The figure climbs to the day's total rather than
                    appearing at it, so ticking a task is visibly what moved
                    it. `key` on the pill restages the pop each time the total
                    changes, which is the same beat as the count. */}
                {/* Only while there is XP to speak of: a rule to promise, or XP
                    already paid today. With Rewards locked it would read "0
                    XP from tasks" over work that pays nothing. */}
                {tasks.length > 0 && (promisesXp || earnedTotal > 0) && (
                  <span
                    key={completed}
                    className={`animate-pop-in inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black shadow-card ring-inset ${
                      dayCleared
                        ? 'fp-xp-flash bg-amber-100 text-amber-900 ring-1 ring-amber-300/90'
                        : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                    }`}
                  >
                    <Trophy className="fp-bob-soft h-3.5 w-3.5 text-amber-500" />
                    {/* "From tasks" because that is all this counts — the quiz
                        XP a lesson pays is announced when it lands, and is not
                        part of this figure. */}
                    <span className="tabular-nums">
                      {earnedXp} XP from tasks
                      {remaining > 0 && promisesXp && <span className="text-ink-400"> · {remaining * TASK_XP} to go</span>}
                    </span>
                  </span>
                )}

                {canLevelToday && (
                  <span className="animate-pop-in inline-flex items-center gap-1.5 rounded-full bg-journey-600 px-3 py-1.5 text-xs font-black text-white shadow-md shadow-journey-500/30">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    Level {level.nextLevel} is within reach today
                  </span>
                )}

                {/* Yesterday's unfinished tasks, as one small chip beside the
                    day's own (asked 2026-10-15: "make this section better..
                    like small button something, pending task something"). It
                    was a full-width card of three lines between this banner
                    and the list. Informational, not a reprimand: amber, a
                    count, and a way back to them on My Progress → Still to do. */}
                {skippedYesterday > 0 && (
                  <Link
                    to="/career/profile#still-to-do"
                    data-backlog
                    aria-label={`${skippedYesterday} pending ${skippedYesterday === 1 ? 'task' : 'tasks'} from yesterday. Nothing is lost: open ${skippedYesterday === 1 ? 'it' : 'them'} in your backlog.`}
                    className="group animate-pop-in inline-flex items-center gap-2 rounded-full bg-white/90 py-1 pr-3 pl-1 text-xs font-black text-ink-800 shadow-card ring-1 ring-amber-200/90 ring-inset transition hover:-translate-y-0.5 hover:shadow-md hover:ring-amber-300 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
                  >
                    <span aria-hidden className="flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 px-1.5 text-[0.7rem] text-white tabular-nums shadow-sm">
                      {skippedYesterday}
                    </span>
                    <Clock3 aria-hidden className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span aria-hidden>
                      Pending {skippedYesterday === 1 ? 'task' : 'tasks'}
                      <span className="font-bold text-ink-400"> · from yesterday</span>
                    </span>
                    <span aria-hidden className="inline-flex items-center gap-0.5 text-amber-700">
                      View
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {examEve && (
        <Card className="animate-fade-in-up border-brand-100 bg-brand-50/50">
          <div className="flex items-start gap-3">
            <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
            <div>
              <p className="font-semibold text-ink-900">
                {exams.length === 1
                  ? `Tomorrow is your ${exams[0]}`
                  : 'You have exams tomorrow'}
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-600">
                {exams.length > 1 && <span className="font-medium">{exams.join(' · ')}. </span>}
                Today has been left clear so the evening is yours to revise in. Nothing new to
                learn, nothing to tick off, and no streak to lose — your plan picks up again after
                the exam.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Two different things wearing the same status. A plan that failed
          because generation broke is worth a "Try again" button; one that
          failed because the day's AI allowance is spent is not — retrying can
          only fail the same way, and offering the button implies otherwise. */}
      {allowanceSpent && (
        <div className="animate-fade-in-up space-y-2">
          <AiBudgetNotice code={day.code} message={day.message} resetsAt={day.resetsAt} />
          {/* The allowance that failed the day has come back (the provider's
              turns over at midnight Pacific, mid-afternoon here): the day can
              be built now. */}
          {allowanceBack && (
            <Button size="sm" variant="secondary" icon={Sparkles} loading={retrying} loadingText="Building…" onClick={retryPlan}>
              Build today&apos;s plan
            </Button>
          )}
        </div>
      )}

      {dayFailed && !allowanceSpent && (
        <Card className="animate-fade-in-up border-amber-100 bg-amber-50/60">
          <p className="font-semibold text-ink-900">Today&apos;s plan could not be built</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-600">{day.message}</p>
          <Button className="mt-3" size="sm" variant="secondary" icon={Sparkles} loading={retrying} loadingText="Trying again…" onClick={retryPlan}>
            Try again
          </Button>
        </Card>
      )}

      {/* No progress card. A percentage bar over a one-task day only ever reads
          0% or 100% — it is a scoreboard for a game with a single move, and it
          took the top of the page to say what the task row says by itself. The
          cleared-day note at the foot of the list still marks the finish. */}

      {/* No header strip over the list (asked 2026-10-15, "this section is not
          needed in both views"): its "N tasks to go", the day's focus line and
          the "x / y done" pill repeated what the banner above and the rows
          below already say. */}
      <Card padded={false} className="animate-fade-in-up overflow-hidden ring-1 ring-journey-100/60">
        {tasks.length === 0 ? (
          <div className="p-6">
            {examEve ? (
              <EmptyState
                icon={GraduationCap}
                title="No tasks the day before an exam"
                description="Your calendar says you sit an exam tomorrow, so today is yours. Revising what you already know beats starting something new the night before."
                action={
                  <Link to="/career/calendar">
                    <Button variant="secondary">See my calendar</Button>
                  </Link>
                }
              />
            ) : needsRoadmap ? (
              /* Redesigned 2026-12-19 (the user: "attractive and better"), in the style of the empty Roadmap card: a
                 gradient band, how the daily plan comes about as three stops, then the gradient button. */
              <div className="overflow-hidden rounded-2xl border border-line-200/80">
                <div className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-indigo-600 to-fuchsia-600 px-5 py-6 text-white sm:px-8">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-[0.12]"
                    style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)', backgroundSize: '20px 20px' }}
                  />
                  <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
                  <p className="relative flex items-center gap-2 text-[0.68rem] font-black tracking-[0.16em] text-white/80 uppercase">
                    <span className="animate-pop-in flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
                      <Map className="h-4 w-4" />
                    </span>
                    Today's plan
                  </p>
                  <h3 className="relative mt-3 text-xl leading-tight font-black sm:text-2xl">Set your goal first</h3>
                  <p className="relative mt-2 max-w-xl text-sm leading-relaxed text-white/85">
                    Your daily tasks come from your roadmap. Set your goal once and a new task arrives every day.
                  </p>
                </div>

                <div className="bg-surface px-5 py-6 sm:px-8">
                  <ol className="flex items-start justify-between gap-2">
                    {[
                      { icon: Target, label: 'Set your goal' },
                      { icon: Map, label: 'Get your roadmap' },
                      { icon: ListTodo, label: 'Daily tasks' }
                    ].map(({ icon: Icon, label }, n, all) => (
                      <li key={label} className="flex flex-1 items-start">
                        <span className="flex flex-1 flex-col items-center gap-2 text-center">
                          <span className={`flex h-11 w-11 items-center justify-center rounded-full ${
                            n === 0 ? 'bg-gradient-to-br from-brand-600 to-fuchsia-600 text-white shadow-[0_8px_18px_-8px_rgba(99,57,233,0.8)]' : 'bg-brand-50 text-brand-600 ring-2 ring-brand-100'}`}>
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className={`text-xs leading-tight font-bold ${n === 0 ? 'text-ink-900' : 'text-ink-500'}`}>{label}</span>
                        </span>
                        {n < all.length - 1 && <span aria-hidden className="mt-5 h-0.5 w-4 shrink-0 rounded-full bg-brand-200 sm:w-10" />}
                      </li>
                    ))}
                  </ol>

                  <div className="mt-6 flex justify-center">
                    <Link
                      to="/career/roadmap"
                      className="roadmap-cta group relative inline-flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-600 via-indigo-600 to-fuchsia-600 px-6 py-3.5 text-base font-black text-white shadow-[0_12px_28px_-10px_rgba(99,57,233,0.75)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:w-auto"
                    >
                      <Target className="h-5 w-5" />
                      Build my roadmap
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : stillBuilding ? (
              /* Still being built after the page stopped waiting. Offering
                 "Generate" here is what used to make a second task. */
              <EmptyState
                icon={ListTodo}
                title="Today's task is still being prepared"
                description="It is taking longer than usual. Check again in a moment."
                action={
                  <Button variant="secondary" onClick={() => { setLoading(true); fetchTasks(); }} icon={Sparkles}>
                    Check again
                  </Button>
                }
              />
            ) : dayFailed ? (
              /* The day's build failed. Its own card above says why and holds
                 the one way to ask again; "Generate today's task" here would
                 be a second door to the same AI call — and when the allowance
                 is spent, a door that can only fail. */
              <EmptyState
                icon={ListTodo}
                title="No task yet today"
                description={
                  allowanceSpent
                    ? 'Today\'s task will be built once the AI allowance is back. Your roadmap and past lessons are all still here.'
                    : 'Today\'s task could not be built just now. Use "Try again" above in a moment.'
                }
              />
            ) : (
              <EmptyState
                icon={ListTodo}
                title="No tasks for today"
                description="Today's task is generated from your roadmap and what you've already finished."
                action={
                  <span className="inline-flex items-center gap-2"><Button onClick={handleGenerate} loading={generating} loadingText="Generating..." icon={Sparkles}>
                    Generate today's task
                  </Button><GeminiCreditTip /></span>
                }
              />
            )}
          </div>
        ) : (
          /* One flat list. Every task here belongs to today, so grouping them
             under Daily/Weekly/Monthly headings only added labels to read. */
          <ul data-mascot-target="today-tasks" className="divide-y divide-line-100">
            {tasks.map((task, index) => {
              const done = task.status === 'Completed';
              const open = openTaskId === task._id;
              const isNext = task._id === nextTaskId && !open;
              const started = !done && task.lesson?.done > 0;
              // A task the AI judged needs no lesson at all. It keeps its tick
              // even when a video has been built for it on request ("Watch a
              // video" below) — that lesson is optional help, and the server
              // only enforces lesson gates on tasks that need one. Basing this
              // on `hasLesson` too took the tick away the moment the video was
              // built, contradicting the promise the button makes.
              const needsNothing = task.learning === 'none';
              // Open while there is still work in them; collapsed once ticked,
              // unless this student has reopened this one.
              // Open only on the task that is up next. Every pending task used
              // to unroll its full recipe, which is how four tasks became a
              // wall. The others keep their steps one click away.
              const stepsShown = (isNext && !done) || openSteps.has(task._id);

              return (
                <li
                  key={task._id}
                  style={{ animationDelay: `${0.1 + index * 0.07}s` }}
                  className={`animate-fade-in-up scroll-mt-12 ${open ? 'bg-surface-50/40' : ''}`}
                >
                  <div
                    className={`group relative flex flex-wrap items-start gap-3.5 px-4 py-4 transition-all sm:px-6 ${
                      isNext
                        ? 'mx-2 my-3 overflow-hidden rounded-2xl sm:mx-3 bg-gradient-to-r from-journey-50 via-surface to-pink-50/60 shadow-md shadow-journey-500/10 ring-1 ring-journey-200/80'
                        : done
                          ? // Finished work steps back rather than competing with
                            // what is still to do. It stays legible — it is proof
                            // of progress — but it should not read as a call to
                            // action alongside the task that is.
                            'bg-gradient-to-r from-emerald-50/70 to-surface'
                          : 'hover:bg-gradient-to-r hover:from-surface-50 hover:to-journey-50/40'
                    }`}
                  >
                    {/* A green spine on finished work, so the list reads as a
                        strip of colour — done, next, later — before a word of
                        it is read. */}
                    {done && (
                      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-emerald-400 to-teal-500" />
                    )}
                    {/* The one task to start now gets a coloured spine and a
                        single sweep of light. Everything else on this page is
                        equally weighted, which is exactly the problem: a list
                        of five identical rows asks the student to choose
                        before they can begin. */}
                    {isNext && (
                      <>
                        <span
                          aria-hidden
                          className="fp-spine-pulse absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-journey-500 to-indigo-600"
                        />
                        <span
                          aria-hidden
                          className="pointer-events-none absolute inset-0 overflow-hidden"
                        >
                          {/* Reuses the skeleton's sheen token so the sweep is
                              bright on a light row and barely-there on a dark
                              one — a white/70 flash across a dark card reads as
                              a glitch rather than a highlight. */}
                          <span className="animate-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[var(--sheen)] to-transparent" />
                        </span>
                      </>
                    )}

                    {/* A status marker, not a checkbox. Every task is finished
                        by working through its lesson, so a tickable control
                        would offer something that is not the student's to do —
                        but a row with no left-hand anchor is a paragraph, and
                        three of them read as one block of text. This says where
                        the task stands and cannot be clicked. */}
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
                        done
                          ? 'fp-done-gradient text-white ring-emerald-300 shadow-sm shadow-emerald-500/40'
                          : started
                            ? 'bg-blue-50 text-blue-600 ring-blue-200'
                            : isNext
                              ? 'fp-glow-violet bg-gradient-to-br from-journey-500 to-indigo-600 text-white ring-journey-300'
                              : 'border-2 border-dashed border-journey-300 bg-surface text-journey-600 ring-transparent'
                      }`}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      ) : isNext ? (
                        <Play className="h-3 w-3 fill-current" />
                      ) : (
                        <span className="text-[0.7rem] font-bold tabular-nums">{index + 1}</span>
                      )}
                    </span>

                    <div className="relative min-w-0 flex-1">
                      {isNext && (
                        <span className="mb-1.5 inline-flex items-center gap-1.5 text-[0.68rem] font-black tracking-[0.14em] text-journey-700 uppercase">
                          <span aria-hidden className="fp-blink h-2 w-2 rounded-full bg-journey-500" />
                          <Target className="h-3 w-3" aria-hidden />
                          {/* Shorter on a phone, where the long form wrapped
                              its last word onto a line of its own. */}
                          {started ? (
                            <>
                              <span className="sm:hidden">Pick up here</span>
                              <span className="hidden sm:inline">Pick up where you left off</span>
                            </>
                          ) : (
                            'Up next'
                          )}
                        </span>
                      )}

                      {/* Title and its state on one line. The Done badge used to
                          sit on a line of its own between the title and the
                          description, which split a finished task into three
                          stacked fragments. */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3
                          className={`font-semibold transition-all duration-200 ${
                            done ? 'text-ink-400 line-through' : 'text-ink-900'
                          }`}
                        >
                          {task.title}
                        </h3>

                        {done ? (
                          <span className="fp-done-gradient inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-black text-white shadow-sm shadow-emerald-500/30">
                            <Check className="h-3 w-3" strokeWidth={3} />
                            {/* What this task actually paid, not the rule. */}
                            {task.xpPaid > 0 ? `Done · +${task.xpPaid} XP` : 'Done'}
                          </span>
                        ) : promisesXp && (
                          /* What finishing it is worth, on the row where the
                             work is. The same TASK_XP the server pays — so it
                             is a promise rather than an incentive made up for
                             the page — and only shown while there is one. */
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-black ${
                              isNext
                                ? 'fp-effort-gradient text-white shadow-sm shadow-orange-500/40'
                                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-100 ring-inset'
                            }`}
                          >
                            <Zap className={`h-3 w-3 ${isNext ? 'fp-bolt fill-white' : ''}`} />
                            +{TASK_XP} XP
                          </span>
                        )}

                        {/* Which way they chose to learn it. Only once a lesson
                            exists — before that there is nothing to describe. */}
                        {!done && task.lesson?.mode && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface-100 px-2 py-0.5 text-[0.68rem] font-semibold text-ink-500">
                            {task.lesson.mode === 'read' ? (
                              <>
                                <BookOpen className="h-3 w-3" />
                                Reading
                              </>
                            ) : (
                              <>
                                <MonitorPlay className="h-3 w-3" />
                                Video
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      {task.description && (
                        <p className={`mt-1 text-sm leading-relaxed ${done ? 'text-ink-400' : 'text-ink-500'}`}>
                          {task.description}
                        </p>
                      )}

                      {/* The steps, for a task with no lesson behind it. There
                          is no video, no notes and no quiz here — without this
                          the student gets a title and a tick and has to work
                          out the rest themselves. Shown inline rather than
                          behind a disclosure: it is short, and it IS the task.
                          Dimmed once done, because then it is a record rather
                          than an instruction. */}
                      {needsNothing && task.guidance?.length > 0 && (
                        <>
                          {/* Once the task is ticked the steps fold away, so a
                              finished day is a short list of what was done
                              rather than five open recipes for work that is
                              already over. They stay one click away, because
                              the steps are also the record of how it was done. */}
                          {(done || !isNext) && (
                            <button
                              type="button"
                              onClick={() => toggleSteps(task._id)}
                              aria-expanded={stepsShown}
                              className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-surface-100 px-2.5 py-1 text-xs font-bold text-ink-500 ring-1 ring-line-200 ring-inset transition-all hover:bg-journey-50 hover:text-journey-700 hover:ring-journey-200"
                            >
                              {stepsShown
                                ? 'Hide steps'
                                : `Show ${task.guidance.length} ${task.guidance.length === 1 ? 'step' : 'steps'}`}
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${stepsShown ? 'rotate-180' : ''}`}
                              />
                            </button>
                          )}

                          {stepsShown && (
                            <ol className={`mt-2.5 space-y-1.5 ${done ? 'opacity-60' : ''}`}>
                              {task.guidance.map((step, i) => (
                                <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink-600">
                                  <span
                                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.68rem] font-black tabular-nums ${
                                      isNext && !done
                                        ? 'fp-journey-gradient text-white shadow-sm shadow-journey-500/30'
                                        : 'bg-surface-100 text-ink-500'
                                    }`}
                                  >
                                    {i + 1}
                                  </span>
                                  <span className="min-w-0">{step}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </>
                      )}

                      {/* Where this task actually stands. No duration: an
                          estimate the student never agreed to reads as a
                          deadline, and "15 mins" beside a task that takes them
                          forty is discouraging rather than informative. The
                          budget still sizes the plan behind the scenes. */}
                      {task.lesson?.total > 0 && !done && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <LessonProgress lesson={task.lesson} />
                        </div>
                      )}

                      {/* This task is covered by a lesson in a course they own.
                          Offered above the AI lesson deliberately: a taught
                          course with a real instructor beats a generated
                          tutorial, and the student already paid for it. */}
                      {task.courseLesson && !done && (
                        <Link
                          // Straight to the lesson named here, not the
                          // course's first or last-opened one.
                          to={`/learn/${task.courseLesson.courseId}${task.courseLesson.lessonId ? `?lesson=${encodeURIComponent(task.courseLesson.lessonId)}` : ''}`}
                          className="mt-2.5 inline-flex max-w-full items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-left transition-colors hover:border-brand-400"
                        >
                          <GraduationCap className="h-4 w-4 shrink-0 text-link" />
                          <span className="min-w-0">
                            {/* Two lines on a phone: the link's width is the
                                row's, and a truncated title showed no more
                                than "Password hashing wi…". */}
                            <span className="line-clamp-2 text-[0.8rem] font-bold text-link-strong sm:line-clamp-none sm:block sm:truncate">
                              {task.courseLesson.lessonTitle}
                            </span>
                            <span className="block truncate text-[0.68rem] font-medium text-ink-500">
                              In your course · {task.courseLesson.courseTitle}
                            </span>
                          </span>
                          <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-link" />
                        </Link>
                      )}
                    </div>

                    {/* Nothing to learn first, so nothing to open. A task like
                        "push your code to GitHub" needs no tutorial — offering
                        to build one wastes the student's time on something they
                        already know how to do. It is ticked off by hand. */}
                    {/* A tick-only task can still be learned by video: the
                        lesson is built on request, and the manual tick stays
                        beside it for those who already know how. */}
                    {needsNothing ? (
                      /* On a phone the two buttons share a line of their own:
                         the video button used to take the whole line and the
                         tick — a small circle — landed alone on the next,
                         reading as a stray control. `contents` dissolves the
                         wrapper from sm, where the row has room for both, and
                         once the task is done and only the tick is left. */
                      <div className={done ? 'contents' : 'flex w-full items-center gap-2 sm:contents'}>
                        {!done && (
                          <button
                            type="button"
                            onClick={() => setOpenTaskId(open ? null : task._id)}
                            aria-expanded={open}
                            className={`relative mt-0.5 inline-flex min-w-0 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all active:scale-[0.96] sm:flex-none sm:py-1.5 ${
                              open
                                ? 'bg-brand-600 text-white shadow-sm'
                                : 'bg-surface text-journey-700 ring-1 ring-journey-200 ring-inset hover:bg-journey-50'
                            }`}
                          >
                            <MonitorPlay className="h-3.5 w-3.5" />
                            <span>{open ? 'Close' : 'Watch a video'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleManualToggle(task)}
                          disabled={ticking === task._id}
                          aria-pressed={done}
                          /* The guide walks to the next unfinished task's own
                             action: this tick on a task with nothing to learn,
                             the Start button below on one with a lesson — a
                             row renders one or the other, never both. Keyed on
                             nextTaskId rather than `isNext`, which goes false
                             as soon as the row opens and would pull the
                             target out from under the guide mid-sentence. */
                          data-mascot-target={task._id === nextTaskId && !done ? 'start-task' : undefined}
                          aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
                          className={`mt-0.5 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full ring-1 transition-all active:scale-[0.94] disabled:opacity-50 ${
                            done
                              ? 'h-8 w-8 bg-emerald-500 text-white ring-emerald-500 hover:bg-emerald-600'
                              : isNext
                                ? 'fp-btn fp-btn-primary fp-glow-violet h-10 flex-1 bg-gradient-to-r from-journey-600 to-indigo-600 px-3.5 text-xs font-black text-white ring-transparent sm:h-9 sm:flex-none'
                                : 'h-8 w-8 bg-surface text-ink-400 ring-line-300 hover:text-link hover:ring-brand-400'
                          }`}
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                          {!done && isNext && <span>Mark done</span>}
                        </button>
                      </div>
                    ) : (
                      /* The only route to finishing a task with a lesson, so it
                         is styled as the primary action while the task is still
                         open and recedes once it is done. The label names the
                         actual state — resuming a half-done lesson should not
                         read the same as opening one never touched. */
                      <button
                        type="button"
                        onClick={() => setOpenTaskId(open ? null : task._id)}
                        aria-expanded={open}
                        /* The guide walks to the next unfinished task. Keyed
                           on nextTaskId rather than the `isNext` flag below,
                           which goes false as soon as the row opens and would
                           pull the target out mid-sentence. */
                        data-mascot-target={task._id === nextTaskId ? 'start-task' : undefined}
                        className={`relative mt-0.5 inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all active:scale-[0.96] sm:w-auto sm:py-1.5 ${
                          open
                            ? 'bg-brand-600 text-white shadow-sm'
                            : done
                              ? 'bg-surface-100 text-ink-500 hover:bg-surface-200'
                              : isNext
                                ? 'fp-btn fp-btn-primary fp-glow-violet bg-gradient-to-r from-journey-600 to-indigo-600 text-white'
                                : 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 hover:shadow-md'
                        }`}
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        <span>{open ? 'Close' : done ? 'Review' : started ? 'Continue' : 'Start'}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Mounted only while open: each panel embeds a player and
                      fetches its own lesson. */}
                  {open && (
                    <div className="animate-fade-in border-t border-line-100 bg-surface pt-6">
                      <TaskStudyPanel
                        task={task}
                        onCompleted={handleAutoCompleted}
                        onLessonReady={handleLessonReady}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* The end of a cleared day should look like an ending, not like the
            bottom of a list. */}
        {allDone && (
          <div className="animate-fade-in flex flex-col items-center gap-1 border-t border-emerald-100 bg-emerald-50/60 px-6 py-6 text-center">
            <PartyPopper className="mb-1 h-6 w-6 text-emerald-600" />
            <p className="font-bold text-ink-900">Today&apos;s plan is finished</p>
            <p className="max-w-sm text-sm text-ink-600">
              A new set of tasks is waiting tomorrow. Show up again and the streak keeps growing.
            </p>
          </div>
        )}

        {/* One more, for the days there is time for it.
            Quiet and at the foot of the list on purpose: the plan is still the
            plan, and this is a door rather than a prompt. Offering it up top
            would turn a one-task day into a suggestion to collect more. */}
        {tasks.length > 0 && !needsRoadmap && !examEve && (
          <div
            className="relative flex flex-col items-center gap-2 overflow-hidden border-t border-journey-100 bg-gradient-to-r from-journey-50 via-pink-50/60 to-amber-50 px-6 py-6 text-center"
          >
            <span aria-hidden className="fp-drift-icon pointer-events-none absolute top-3 left-[12%] text-base" style={{ animationDelay: '-1.8s' }}>✨</span>
            <span aria-hidden className="fp-drift-icon pointer-events-none absolute right-[14%] bottom-4 text-sm" style={{ animationDelay: '-3.1s' }}>⭐</span>
            <span aria-hidden className="fp-drift-icon pointer-events-none absolute top-5 right-[28%] text-sm" style={{ animationDelay: '-0.7s' }}>🚀</span>
            {/* Unlocked only once every task for today is done. Until then it
                sits greyed with a lock, so the student can see the door but
                knows what opens it. The beacon animation runs only when it
                can actually be pressed. */}
            <span className="inline-flex items-center gap-2"><button
              type="button"
              onClick={handleAddAnother}
              disabled={addingTask || !canAddAnother}
              data-mascot-locked={canAddAnother ? undefined : "today's tasks"}
              data-explain={canAddAnother && !addingTask ? 'another-task' : undefined}
              data-mascot-prerequisite="start-task"
              aria-busy={addingTask || undefined}
              aria-disabled={!canAddAnother || undefined}
              title={canAddAnother ? undefined : 'Finish today’s tasks first'}
              className={`group relative inline-flex min-h-11 items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-400 via-pink-500 to-journey-600 px-5 py-2.5 text-sm font-black text-white shadow-md ${
                canAddAnother
                  ? 'fp-btn fp-btn-warm fp-beacon fp-sweep disabled:cursor-not-allowed disabled:opacity-70'
                  : // Locked: still in colour so it reads as a reward waiting,
                    // but dimmed, still, and with a lock — not a button that
                    // is merely broken.
                    'cursor-not-allowed opacity-80 shadow-pink-500/20 saturate-[.85]'
              }`}
            >
              {addingTask ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : canAddAnother ? (
                <Sparkles className="fp-bolt h-4 w-4 fill-white/30" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              {addingTask ? 'Finding one for you…' : 'Generate another task'}
              {!addingTask && canAddAnother && <Plus className="fp-btn-arrow h-4 w-4" strokeWidth={3} />}
            </button><GeminiCreditTip /></span>
            <p className="text-xs font-semibold text-ink-600">
              {allDone
                ? 'Finished early? Got time — add one more for today.'
                : `Finish ${remaining === 1 ? 'the last task' : `all ${remaining} tasks`} for today to unlock one more.`}
            </p>
          </div>
        )}
      </Card>

      {/* No "Learning Resources" card here. Courses and books are reference
          material for the whole path, not something to act on today — the
          lesson attached to each task is where today's learning happens. */}
      {plannerContext?.skillsToDevelop?.length > 0 && (
        <Card hover className="animate-fade-in-up">
          <CardHeader
            icon={Award}
            title="Skills to Develop"
            subtitle="What today's work is building towards"
            accent="amber"
          />
          <ul className="grid min-w-0 gap-2.5 sm:grid-cols-2">
            {plannerContext.skillsToDevelop.map((skill, i) => (
              <li
                key={i}
                className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-surface-50 px-4 py-2.5 ring-1 ring-line-100 ring-inset transition-colors hover:bg-surface-100"
              >
                {/* min-w-0 so a long name shrinks and wraps inside the row
                    instead of pushing the row out of the card. */}
                <span className="min-w-0 flex-1 text-sm font-semibold break-words text-ink-800">{skill.skillName}</span>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">
                  {skill.level}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
