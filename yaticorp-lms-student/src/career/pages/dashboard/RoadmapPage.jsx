import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Sparkles, RotateCw, ArrowRight, Clock, ListChecks, Flag, Layers, CircleCheck, GitBranch } from 'lucide-react';
import api from '../../services/api';
import RoadmapDisplay from '../../components/RoadmapDisplay';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import ShareBadgeDialog from '../../components/roadmap/ShareBadgeDialog';
import { useCelebrate } from '../../components/ui/Celebration';
import { Trophy } from 'lucide-react';
import '../../components/roadmap/roadmapMotion.css';
import AiBudgetNotice from '../../components/AiBudgetNotice';
import { readAiBudgetError } from '../../utils/aiBudget';
import GeneratingRoadmap from '../../components/journey/GeneratingRoadmap';
import YatiLoader from '../../../components/YatiLoader';
import useMinimumLoading from '../../../hooks/useMinimumLoading';
import { useMascot } from '../../mascot/useMascot';
import { isWalletCancel } from '../../../utils/walletCharge';
import GeminiCreditTip from '../../../components/GeminiCreditTip';
import { ensureAiKey } from '../../../utils/ensureAiKey';

export default function RoadmapPage() {
  const [roadmap, setRoadmap] = useState(null);
  // The destination the whole page is about. Fetched here rather than inside
  // RoadmapDisplay so the header can name it before a single phase is read —
  // a roadmap that never says what it leads to is just a list of school years.
  const [goal, setGoal] = useState(null);
  const [completedPhases, setCompletedPhases] = useState([]);
  const [badgeBusy, setBadgeBusy] = useState(null);
  const [sharingBadge, setSharingBadge] = useState(null);
  const [aiBudget, setAiBudget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();
  const celebrate = useCelebrate();
  const mascot = useMascot();

  // Set when either read failed for a reason other than "there is none". The
  // page then shows a retry instead of the empty state, because the empty
  // state offers to generate — and a student whose roadmap merely failed to
  // load must never be invited to build a new one over it.
  const [loadError, setLoadError] = useState(null);

  // A roadmap is being built for this student right now — by onboarding, or
  // in another tab — and is not saved yet. The server says so (code
  // ROADMAP_BUILDING); the page then shows the build and checks back until
  // the roadmap is there. It used to read the same 404 as "you have none" and
  // offer "Map my journey", which started a second full build alongside the
  // first (a refresh during onboarding's build was enough to land here).
  const [building, setBuilding] = useState(false);
  const buildPoll = useRef({ timer: 0, alive: true });
  useEffect(() => {
    const poll = buildPoll.current;
    poll.alive = true;
    return () => {
      poll.alive = false;
      clearTimeout(poll.timer);
    };
  }, []);

  // Only a 404 means "none". Anything else — offline, a 500, an expired
  // session — is a failed read, and is rethrown rather than read as absence.
  // A 404 that says the roadmap is being built is answered as such.
  const noneOn404 = (request) =>
    request.catch((err) => {
      if (err.response?.status === 404) return err.response.data?.code === 'ROADMAP_BUILDING' ? { building: true } : null;
      throw err;
    });

  const fetchRoadmap = async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    setLoadError(null);
    clearTimeout(buildPoll.current.timer);
    try {
      // Both 404 legitimately — no goal yet, or a goal with no roadmap
      // behind it — so neither is allowed to reject the other. Past the read
      // cache: a page waiting on a build must see the roadmap the moment it lands.
      const [roadmapRes, goalRes] = await Promise.all([
        noneOn404(api.get('/roadmap', { fresh: true })),
        noneOn404(api.get('/goals'))
      ]);
      if (!buildPoll.current.alive) return;
      const stillBuilding = !!roadmapRes?.building;
      setBuilding(stillBuilding);
      setRoadmap(roadmapRes?.data ? roadmapRes.data.roadmapData : null);
      setCompletedPhases(roadmapRes?.data?.completedPhases || []);
      setGoal(goalRes?.data || null);
      // Check back while it builds. A build is half a minute or so; the
      // server drops a build mark that has gone stale, so this cannot wait
      // for ever.
      if (stillBuilding) buildPoll.current.timer = setTimeout(() => fetchRoadmap({ quiet: true }), 4000);
    } catch (err) {
      setLoadError(err.response?.data?.message || 'We could not load your roadmap. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoadmap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only ever called from the empty state. Generating is destructive on the
  // server — it replaces the roadmap and everything built on it — so there is
  // no "regenerate" offered once a roadmap exists.
  const handleGenerateRoadmap = async () => {
    if (!(await ensureAiKey())) return;   // no Gemini key of their own: the key popup first
    try {
      setGenerating(true);
      setError(null);
      setAiBudget(null);
      const { data } = await api.post('/roadmap/generate');
      setRoadmap(data.roadmapData);
      setCompletedPhases(data.completedPhases || []);
    } catch (err) {
      // Cancelled at the wallet's price: nothing happened, nothing to say.
      if (isWalletCancel(err)) return;
      // A spent allowance is not a failure to report in red. It gets its own
      // notice, which says when it comes back and that nothing has been lost.
      const budget = readAiBudgetError(err);
      if (budget) {
        setAiBudget(budget);
      } else if (err.response?.status === 404) {
        setError('You need to complete onboarding first.');
      } else if (err.response?.data?.code === 'ROADMAP_EXISTS') {
        // There is a roadmap after all (built in another tab, or the first
        // read failed). Show it rather than offering to replace it — this
        // page never sends { rebuild: true }; only Settings does.
        fetchRoadmap();
      } else if (err.response?.data?.code === 'ROADMAP_BUILDING') {
        // One is already being built: wait for it rather than start another.
        setBuilding(true);
        fetchRoadmap({ quiet: true });
      } else {
        setError(err.response?.data?.message || 'Failed to generate roadmap');
      }
    } finally {
      setGenerating(false);
    }
  };

  /**
   * Fetch (or mint) this phase's milestone badge and open the share sheet.
   *
   * The badge is issued lazily rather than at the moment a phase is ticked:
   * most phases are completed by a student who is not thinking about posting
   * anything, and minting a public link nobody asked for is not something to
   * do on their behalf.
   */
  const shareBadge = async (index) => {
    setBadgeBusy(index);
    try {
      const { data } = await api.post('/milestones/badge', { index });
      setSharingBadge(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not prepare that badge. Please try again.');
    } finally {
      setBadgeBusy(null);
    }
  };

  const handleTogglePhase = async (index) => {
    // Optimistic: ticking a phase should feel instant. The server response is
    // authoritative and replaces this; a failure rolls it back.
    //
    // Mirrors the server's prefix rule — phases are sequential, so completing
    // one completes everything before it and reopening one reopens everything
    // after it. Toggling only the single index here would flash a contradictory
    // state (Class 12 done, Class 11 not) until the response landed.
    const previous = completedPhases;
    const next = previous.includes(index)
      ? Array.from({ length: index }, (_, i) => i)
      : Array.from({ length: index + 1 }, (_, i) => i);

    setCompletedPhases(next);
    setSaving(true);

    try {
      const { data } = await api.patch('/roadmap/phase', { index });
      setCompletedPhases(data.completedPhases);

      // Finishing a phase is the largest thing a student does in this section
      // — months of school, not one task — and it was being acknowledged by a
      // checkbox changing colour. Only on completion: reopening a phase is a
      // correction, and congratulating someone for it would be strange.
      if (!previous.includes(index)) {
        const total = roadmap?.educationRoadmap?.length || 0;
        const done = data.completedPhases?.length || 0;
        celebrate({
          kind: done === total && total > 0 ? 'day' : 'task',
          icon: Trophy,
          title: done === total && total > 0 ? 'Roadmap complete' : 'Phase complete',
          message:
            done === total && total > 0
              ? 'Every phase on your road is finished. That is the whole map.'
              : 'That phase is behind you. The next one is open.',
          progress: total ? `${done} / ${total} phases` : undefined
        });
        // A finished phase earns its milestone badge: once the card above is
        // dismissed, the mascot takes the student to the button that claims it.
        // The last phase finishes the whole path, which is its own moment.
        if (done === total && total > 0) mascot.pathCompleted();
        else mascot.phaseCompleted();
      }
    } catch {
      setCompletedPhases(previous);
      setError('Could not save your progress. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const showLoader = useMinimumLoading(loading);
  if (showLoader) return <YatiLoader label="Loading your roadmap" />;

  return (
    // fp-roadmap scopes roadmapMotion.css to this page and nothing else.
    <div className="fp-roadmap space-y-6">
      {/* The page title is the destination itself once a roadmap exists, and
          it is rendered inside the hero below. A generic "Your path, one step
          at a time" above it was a second heading saying less than the first. */}
      {!roadmap && !generating && !building && !loadError && (
        <PageHeader
          eyebrow="My Roadmap"
          title="Your path, one step at a time"
          subtitle="Everything between where you are now and the career you're aiming for."
        />
      )}

      {aiBudget && <AiBudgetNotice {...aiBudget} />}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Generation replaces the page while it runs, whether or not a roadmap
          is already there. It takes about half a minute, and a spinner on a
          button for that long reads as a stall — the one moment in this
          section that is genuinely worth watching deserves to be watched. */}
      {generating ? (
        <GeneratingRoadmap />
      ) : building && !roadmap ? (
        <div className="space-y-3">
          <p role="status" className="rounded-xl border border-journey-100 bg-journey-50/70 px-4 py-3 text-sm font-semibold text-journey-800">
            Your roadmap is still being built. It will appear here by itself in a moment — no need to start again.
          </p>
          <GeneratingRoadmap />
        </div>
      ) : loadError ? (
        <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800" role="alert">
          <h2 className="text-lg font-bold">Your roadmap did not load</h2>
          <p className="mt-1 text-sm">{loadError}</p>
          <div className="mt-4">
            <Button icon={RotateCw} onClick={fetchRoadmap}>
              Try again
            </Button>
          </div>
        </section>
      ) : roadmap ? (
        <RoadmapDisplay
          data={roadmap}
          goal={goal}
          completedPhases={completedPhases}
          onShareBadge={shareBadge}
          badgeBusy={badgeBusy}
          onTogglePhase={handleTogglePhase}
          saving={saving}
        />
      ) : (
        /* No roadmap yet: the first screen of the feature for most students, so it shows what they're about to get.
           Redesigned 2026-12-19 (the user: "redesign it"): a light card with a gradient top, then the four things the
           roadmap holds as stops on one path (down on a phone, across from sm), then the one action. */
        <section className="animate-fade-in-up overflow-hidden rounded-3xl border border-line-200/80 bg-surface shadow-float">
          <div className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-indigo-600 to-fuchsia-600 px-5 py-6 text-white sm:px-10 sm:py-9">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.12]"
              style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)', backgroundSize: '20px 20px' }}
            />
            <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
            <div className="relative">
              <div className="min-w-0">
                {/* A small compass beside the eyebrow, not a big icon on a line of its own (2026-12-19). */}
                <p className="flex items-center gap-2 text-[0.68rem] font-black tracking-[0.16em] text-white/80 uppercase">
                  <span className="animate-pop-in flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
                    <Compass className="h-4 w-4" />
                  </span>
                  {goal?.careerGoal ? 'Ready to map' : 'Step one'}
                </p>
                <h2 className="mt-3 text-xl leading-tight font-black sm:text-3xl">
                  {goal?.careerGoal ? `Your road to ${goal.careerGoal}` : 'Your career journey starts here'}
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                  {goal?.careerGoal
                    ? 'Your mentor lays out every stage from today to your goal.'
                    : 'Answer a few questions and your mentor maps every stage from today to your goal.'}
                </p>
              </div>
            </div>
          </div>

          <div className="px-5 py-6 sm:px-10 sm:py-8">
            <p className="mb-4 text-[0.68rem] font-black tracking-[0.14em] text-ink-400 uppercase">What your roadmap shows</p>
            {/* Each stop is something the generator really fills. */}
            <ol className="relative grid gap-4 sm:grid-cols-4 sm:gap-3">
              <span aria-hidden className="absolute top-5 bottom-5 left-5 w-0.5 bg-gradient-to-b from-brand-200 to-fuchsia-200 sm:top-5 sm:right-[12.5%] sm:bottom-auto sm:left-[12.5%] sm:h-0.5 sm:w-auto sm:bg-gradient-to-r" />
              {[
                { icon: Flag, title: 'From today', text: 'Starts where you are now' },
                { icon: Layers, title: 'Year by year', text: 'Classes, exams, degrees' },
                { icon: CircleCheck, title: 'Clear milestones', text: 'Know when a phase is done' },
                { icon: GitBranch, title: 'Other routes', text: 'Where each path can branch' }
              ].map(({ icon: Icon, title, text }, n) => (
                <li key={title} className="relative flex items-center gap-3 sm:flex-col sm:text-center">
                  <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-brand-600 ring-2 ring-brand-200">
                    <Icon className="h-[18px] w-[18px]" />
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-[0.6rem] font-black text-white">{n + 1}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-ink-900">{title}</span>
                    <span className="block text-xs text-ink-500">{text}</span>
                  </span>
                </li>
              ))}
            </ol>

            {/* Without a goal there is nothing to generate FROM (the server answers /roadmap/generate with a 404), so
                onboarding is the only action then. */}
            {/* Made more inviting 2026-12-19 (the user: "make it attractive"): the time and size as small chips, and
                the button in the header's gradient with a soft glow, a light sweep across it and an arrow. */}
            <div className="mt-7 flex flex-col gap-4 border-t border-line-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {(goal ? [[Clock, 'A minute or two'], [Sparkles, 'Built by your AI mentor']] : [[Clock, 'About 2 minutes'], [ListChecks, '5 short questions']]).map(([Icon, text]) => (
                  <span key={text} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 ring-1 ring-brand-100">
                    <Icon className="h-3.5 w-3.5" />
                    {text}
                  </span>
                ))}
              </div>
              {goal ? (
                <span className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateRoadmap}
                    className="roadmap-cta group relative inline-flex flex-1 items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-600 via-indigo-600 to-fuchsia-600 px-6 py-3.5 text-base font-black text-white shadow-[0_12px_28px_-10px_rgba(99,57,233,0.75)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:flex-none"
                  >
                    <Sparkles className="h-5 w-5" />
                    Map my journey
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                  <GeminiCreditTip side="right" />
                </span>
              ) : (
                <Link
                  to="/career/onboarding"
                  className="roadmap-cta group relative inline-flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-600 via-indigo-600 to-fuchsia-600 px-6 py-3.5 text-base font-black text-white shadow-[0_12px_28px_-10px_rgba(99,57,233,0.75)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:w-auto"
                >
                  <Sparkles className="h-5 w-5" />
                  Start onboarding
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {sharingBadge && (
        <ShareBadgeDialog badge={sharingBadge} onClose={() => setSharingBadge(null)} />
      )}
    </div>
  );
}
