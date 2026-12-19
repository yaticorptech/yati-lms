import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Sparkles, ArrowRight, RotateCw } from 'lucide-react';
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
        /* No roadmap. Not a failure to report — for most students who see this
           it is simply the first screen of the feature — so it opens with what
           they are about to get rather than with what is missing. */
        <section className="animate-fade-in-up relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 via-brand-900 to-slate-900 p-6 text-white shadow-float sm:p-12">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)',
              backgroundSize: '22px 22px'
            }}
          />
          <div
            aria-hidden
            className="futurepath-orb pointer-events-none absolute -right-20 -bottom-24 h-64 w-64 rounded-full bg-brand-400/20 blur-3xl"
          />

          <div className="relative max-w-xl">
            <span className="animate-pop-in mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
              <Compass className="h-6 w-6 text-white" />
            </span>

            <h2 className="text-2xl leading-tight font-black sm:text-3xl">
              Your career journey starts here
            </h2>
            <p className="mt-3 leading-relaxed text-brand-200">
              {goal?.careerGoal
                ? `Tell us to map it and your mentor will lay out every stage between where you are now and ${goal.careerGoal} — the classes, exams, degrees, internships and the first role itself.`
                : 'Tell us where you want to go, and your mentor will map every stage between here and there — the classes, exams, degrees, internships and the first role itself.'}
            </p>

            {/* What the roadmap actually contains, so the button below is a
                known quantity rather than a leap. Each of these is a field the
                generator genuinely fills. */}
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {[
                'Year-by-year phases from today',
                'The steps inside each one',
                'How you will know a phase is done',
                'Where each route can branch'
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5 text-sm font-medium text-brand-100">
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-brand-300" />
                  {line}
                </li>
              ))}
            </ul>

            {/* Without a goal there is nothing to generate FROM — the server
                answers /roadmap/generate with a 404 telling the student to
                finish onboarding. So onboarding is the only action offered
                here; generating is what the button becomes once there is
                something to build on. */}
            <div className="mt-8 flex flex-wrap gap-3">
              {goal ? (
                <span className="inline-flex items-center gap-2"><Button icon={Sparkles} onClick={handleGenerateRoadmap} size="lg">
                  Map my journey
                </Button><GeminiCreditTip /></span>
              ) : (
                <Link to="/career/onboarding">
                  <Button icon={Sparkles} size="lg">
                    Start onboarding
                  </Button>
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
