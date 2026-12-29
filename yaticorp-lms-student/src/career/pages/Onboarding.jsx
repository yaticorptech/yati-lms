import { useState, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Search, Sparkles, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import Input from '../components/common/Input';
import Button from '../components/ui/Button';
import api from '../services/api';
import SuggestField from '../components/common/SuggestField';
import { useHideLoop } from '../../components/loopVisibility';
import GeneratingRoadmap from '../components/journey/GeneratingRoadmap';
import {
  CAREER_GOALS,
  CAREER_GOALS_BY_FIELD,
  CAREER_OTHER,
  COMPANIES,
  COUNTRIES,
  EXPERIENCE_YEARS,
  JOB_TITLES,
  SEMESTERS,
  SPECIALISATIONS,
  YEARS,
  classesFor,
  coursesFor,
  statesFor
} from '../utils/profileOptions';
import { isWalletCancel } from '../../utils/walletCharge';
import GeminiCreditTip from '../../components/GeminiCreditTip';
import { ensureAiKey } from '../../utils/ensureAiKey';

const EDUCATION_LEVELS = [
  'Primary School (Class 1–5)',
  'Middle School (Class 6–8)',
  'High School (Class 9–10)',
  'Higher Secondary (Class 11–12)',
  'Diploma',
  'Undergraduate',
  'Postgraduate',
  'Working Professional'
];

/**
 * The five steps, named.
 *
 * They were "Step 3 of 5" and a bar — which says how much is left but never
 * what any of it asks, so the student cannot tell whether they are two
 * questions from the end or two sections. The labels are only a description of
 * the steps that already exist; nothing was added, merged or reordered.
 */
/**
 * A visual anchor per career field.
 *
 * `CAREER_GOALS_BY_FIELD` already groups all 170 careers; this only puts a face
 * on each group so the most important question in onboarding can be browsed
 * rather than typed at. Every key below is a field that already exists — a
 * field with no entry here simply shows no emoji.
 */
const FIELD_EMOJI = {
  'Software & IT': '💻',
  'Data & AI': '📊',
  'Security': '🔐',
  'Design & Product': '🎨',
  'Medicine & Health': '🩺',
  'Core Engineering': '⚙️',
  'Science & Research': '🔬',
  'Agriculture & Environment': '🌾',
  'Finance & Commerce': '💰',
  'Business & Management': '📈',
  'Law & Government': '⚖️',
  'Defence & Aviation': '✈️',
  'Education': '🎓',
  'Architecture & Planning': '🏛️',
  'Media & Creative': '🎬',
  'Service & Social': '🍳'
};

const STEPS = [
  { label: 'You', emoji: '👤' },
  { label: 'Your stage', emoji: '🎓' },
  { label: 'Your goal', emoji: '🎯' },
  { label: 'Dream company', emoji: '🏢' },
  { label: 'Location', emoji: '📍' }
];

/** The heading and the line under it for each step. */
const PROMPTS = {
  1: {
    title: 'Where are you right now?',
    hint: 'Everything else is built on this — the roadmap starts at your stage, not at the beginning.'
  },
  2: {
    title: 'Tell us a bit more',
    hint: 'The specifics decide which routes are actually open to you.'
  },
  3: {
    title: 'What do you want to become?',
    hint: "Pick the closest match. Your whole path is mapped backwards from this."
  },
  4: {
    title: 'Anywhere you dream of working?',
    hint: 'Optional — but if you name one, your roadmap aims at what it actually hires for.'
  },
  5: {
    title: 'Where are you based?',
    hint: 'Optional — this is what lets us name real colleges, exams and employers near you.'
  }
};


/**
 * No Gemini key added at the end of the questions (2026-12-18, the user: "if they answer the questions and did not
 * add the Gemini key, give a popup: you can't create the Career Path; in Overview, Start onboarding will be shown").
 * Nothing was saved, so the Overview shows Start onboarding again.
 */
function NoKeyPopup({ onAddKey, onOverview }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onOverview(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before; };
  }, [onOverview]);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 p-4 backdrop-blur-sm" data-no-key-popup>
      <div role="alertdialog" aria-modal="true" aria-labelledby="no-key-title" aria-describedby="no-key-text"
        className="animate-scale-in w-full max-w-md rounded-3xl bg-surface p-6 text-center shadow-2xl sm:p-7">
        <span aria-hidden className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 ring-inset">
          <AlertCircle className="h-7 w-7" />
        </span>
        <h2 id="no-key-title" className="mt-4 text-xl font-black text-ink-900">You can&apos;t create your Career Path yet</h2>
        <p id="no-key-text" className="mt-2 text-sm leading-relaxed text-ink-500">
          Career Path is built with AI, so it needs your own free Gemini key. Add one, then press Start onboarding on the Overview.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button type="button" onClick={onAddKey} className="fp-press flex-1 rounded-2xl bg-journey-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-journey-600/25 hover:bg-journey-700">
            Add Gemini key
          </button>
          <button type="button" onClick={onOverview} className="flex-1 rounded-2xl border border-line-200 bg-white px-5 py-3 text-sm font-bold text-ink-600 hover:bg-line-50">
            Go to Overview
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** The careers of one field, in a popup over the page: pick one, or close it with ×, Esc or a click outside. */
function CareersPopup({ field, onClose, onPick }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before; };
  }, [onClose]);
  const careers = CAREER_GOALS_BY_FIELD[field] || [];
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 p-4 backdrop-blur-sm" onClick={onClose} data-career-popup={field}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="career-popup-title"
        onClick={(e) => e.stopPropagation()}
        className="animate-scale-in relative flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-surface shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-line-200 px-5 py-4 pr-14 sm:px-6">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-journey-50 text-xl ring-1 ring-journey-100 ring-inset">
            {FIELD_EMOJI[field]}
          </span>
          <div className="min-w-0">
            <h2 id="career-popup-title" className="text-lg font-black text-ink-900">{field}</h2>
            <p className="text-xs font-semibold text-ink-400">Pick the career closest to yours</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className="absolute top-3.5 right-3.5 flex h-9 w-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-surface-100 hover:text-ink-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid gap-2 overflow-y-auto p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          {careers.map((career) => (
            <button
              key={career}
              type="button"
              onClick={() => { onPick(career); onClose(); }}
              data-mascot-card
              className="fp-press flex min-h-12 items-center gap-3 rounded-xl border border-line-200 bg-surface px-3.5 py-2.5 text-left text-sm font-bold text-ink-800 transition-colors hover:border-journey-300 hover:bg-journey-50"
            >
              <span className="min-w-0 flex-1">{career}</span>
              <span aria-hidden className="text-ink-300">›</span>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Onboarding() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  
  const [step, setStep] = useState(1);

  // Back from the first step leaves the wizard: to wherever the student came
  // from (the Overview, Settings, the Roadmap, Jobs), or to Career Path when
  // the page was opened directly. The router counts its own steps in
  // history.state.idx.
  const leave = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate('/career');
  };

  const [formData, setFormData] = useState({
    educationLevel: '',
    currentClass: '',
    degree: '',
    specialization: '',
    currentYear: '',
    semester: '',
    currentJob: '',
    experience: '',
    careerGoal: '',
    dreamCompany: '',
    country: '',
    state: ''
  });
  const [error, setError] = useState(null);
  const [noKey, setNoKey] = useState(false);
  // Set when the student picks "Other" and types their own. Kept apart from
  // formData.careerGoal so switching back to a listed career discards it
  // rather than leaving a stale answer behind.
  const [careerIsOther, setCareerIsOther] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  // Which career field's cards are open. Purely presentational — the answer
  // saved is still whatever `formData.careerGoal` holds.
  const [openField, setOpenField] = useState(null);
  // Generation finished. The old flow navigated away the instant the request
  // resolved, so the one genuinely triumphant moment in the product — five
  // questions answered and a whole roadmap built — was a page transition the
  // student never saw.
  const [done, setDone] = useState(false);
  // Yati, the mascot, steps aside on a form, as on the scholarship form: on a
  // phone it stood over the last step's fields. Back for the finished roadmap.
  useHideLoop(!done);

  useEffect(() => {
    // Check if user already has a goal
    const checkExistingGoal = async () => {
      try {
        const { data: saved } = await api.get('/goals');
        // A roadmap made, or one being built: replace, so Back does not return to a form they cannot submit, and
        // to the roadmap, where the build in progress is shown and waited for (the server marks it; see RoadmapPage).
        const built = await api.get('/roadmap').then(() => true, (e) => e.response?.data?.code === 'ROADMAP_BUILDING' || e.response?.status !== 404);
        if (built) { navigate('/career/roadmap', { replace: true }); return; }
        // A goal with no roadmap (2026-12-18: the build failed, or no Gemini key was added): the questions again,
        // with the answers already given, and saved over that goal when they build.
        if (saved && typeof saved === 'object') {
          setFormData((f) => Object.fromEntries(Object.keys(f).map((k) => [k, saved[k] ?? f[k]])));
          setGoalSaved(true);
        }
      } catch {
        // 404 means no goal, which is expected
      }
    };
    if (user) checkExistingGoal();
  }, [user, navigate]);

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  /**
   * A class only means something under the level it belongs to, so an answer
   * the new level does not contain is dropped rather than carried forward.
   */
  const chooseLevel = (value) => {
    const isSchool = value.includes('School') || value.includes('Secondary');
    const isCourse = ['Undergraduate', 'Postgraduate', 'Diploma'].includes(value);
    const isJob = value === 'Working Professional';
    const keep = (condition, current) => (condition ? current : '');

    setFormData(prev => ({
      ...prev,
      educationLevel: value,
      // Only a class the new level actually contains.
      currentClass: keep(isSchool && classesFor(value).includes(prev.currentClass), prev.currentClass),
      // Course details belong to a course, job details to a job. Going back a
      // step and switching level otherwise leaves the roadmap prompt holding a
      // degree that the student never claimed under this level.
      degree: keep(isCourse && coursesFor(value).includes(prev.degree), prev.degree),
      specialization: keep(isCourse, prev.specialization),
      currentYear: keep(isCourse, prev.currentYear),
      semester: keep(isCourse, prev.semester),
      currentJob: keep(isJob, prev.currentJob),
      experience: keep(isJob, prev.experience)
    }));
  };

  /** A state belongs to a country, so changing the country drops a stale one. */
  const chooseCountry = (value) => {
    setFormData(prev => ({
      ...prev,
      country: value,
      state: statesFor(value).includes(prev.state) ? prev.state : ''
    }));
  };

  /**
   * Choosing from the list, or opening the free-text escape hatch.
   *
   * The sentinel is never stored as the answer — picking it clears the goal and
   * waits for the student to say what they mean.
   */
  const handleCareerSelect = (value) => {
    if (value === CAREER_OTHER) {
      setCareerIsOther(true);
      handleInputChange('careerGoal', '');
      return;
    }
    setCareerIsOther(false);
    handleInputChange('careerGoal', value);
  };


  const nextStep = () => {
    // Basic validation per step
    setError(null);
    if (step === 1 && !formData.educationLevel) return setError('Please select an education level.');
    if (step === 2) {
      const ed = formData.educationLevel;
      if ((ed.includes('School') || ed.includes('Secondary')) && !formData.currentClass) return setError('Please select your class.');
      if ((ed === 'Undergraduate' || ed === 'Postgraduate') && (!formData.degree || !formData.specialization || !formData.currentYear)) {
        return setError('Please fill all required details.');
      }
      // The goal record requires a year for a diploma too; without this the
      // student answered every step and was refused on the last one.
      if (ed === 'Diploma' && !formData.currentYear) return setError('Please select your current year.');
      // Experience can be 0, saved as the number 0: only an empty answer is missing (2026-12-22, reopening was stuck).
      if (ed === 'Working Professional' && (!formData.currentJob || String(formData.experience ?? '').trim() === '')) {
        return setError('Please enter your job details.');
      }
    }
    if (step === 3 && !formData.careerGoal) {
      return setError(
        careerIsOther
          ? 'Please tell us which career you want.'
          : 'Please pick your career goal from the list.'
      );
    }

    if (step < 5) setStep(s => s + 1);
  };
  const prevStep = () => setStep(s => Math.max(1, s - 1));

  /**
   * Save the goal, then build the roadmap from it.
   *
   * Two requests, and the second can fail on its own (the AI's daily quota, a
   * timeout). The goal is saved by then, so retrying used to POST it again
   * and get "You already have an active career goal" — a student stuck on the
   * last step with no way forward. On a retry the saved goal is updated with
   * whatever they have changed since, and only the roadmap is asked for again.
   */
  const [goalSaved, setGoalSaved] = useState(false);

  const saveGoal = async () => {
    if (goalSaved) {
      await api.put('/goals', formData);
      return;
    }
    try {
      await api.post('/goals', formData);
    } catch (err) {
      // Saved by an earlier attempt this page no longer remembers (a reload,
      // another tab): update it with these answers instead.
      if (err.response?.status === 400 && /already have an active career goal/i.test(err.response?.data?.message || '')) {
        await api.put('/goals', formData);
      } else {
        throw err;
      }
    }
    setGoalSaved(true);
  };

  const handleSubmit = async () => {
    // No Gemini key of their own: the key popup first; closed, nothing is saved or built, and they are told (2026-12-18).
    if (!(await ensureAiKey())) { setNoKey(true); return; }
    setNoKey(false);
    try {
      setError(null);
      setIsGenerating(true);
      await saveGoal();
      try {
        await api.post('/roadmap/generate');
      } catch (err) {
        // One is already being built (this form sent twice, another tab):
        // the roadmap page shows that build and waits for it, rather than
        // this step starting a second one.
        if (err.response?.data?.code === 'ROADMAP_BUILDING') {
          navigate('/career/roadmap', { replace: true });
          return;
        }
        // A roadmap already exists (built in another tab): that is the
        // outcome this step wanted. Onboarding never asks for a rebuild.
        if (err.response?.data?.code !== 'ROADMAP_EXISTS') throw err;
      }
      setIsGenerating(false);
      setDone(true);
    } catch (err) {
      if (!isWalletCancel(err)) setError(err.response?.data?.message || "We couldn't save your answers. Please try again.");
      setIsGenerating(false);
    }
  };

  // 🎉 The payoff. Five questions in, a whole roadmap out — worth one screen
  // before the student is dropped into it. Uses the existing navigation; the
  // roadmap is already saved by the time this renders.
  if (done) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="fp-journey-gradient animate-pop-in relative w-full overflow-hidden rounded-3xl p-8 text-center text-white shadow-float sm:p-12">
          <div aria-hidden className="fp-stars pointer-events-none absolute inset-0" />
          <div
            aria-hidden
            className="fp-float pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-fuchsia-500/30 blur-3xl"
          />
          <div
            aria-hidden
            className="fp-float-slow pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-cyan-400/25 blur-3xl"
          />

          <div className="relative">
            <p className="animate-badge-burst text-6xl" aria-hidden>🎉</p>
            <h1 className="mt-5 text-3xl leading-tight font-black sm:text-4xl">
              Your career path is ready!
            </h1>
            <p className="mt-3 leading-relaxed text-journey-100">
              Every stage between where you are now and{' '}
              <span className="font-black text-white">{formData.careerGoal}</span> is mapped —
              the classes, the exams, the steps inside each one.
            </p>

            <button
              type="button"
              onClick={() => navigate('/career/roadmap', { replace: true })}
              className="fp-sweep fp-press group relative mt-8 inline-flex items-center gap-2 overflow-hidden rounded-2xl bg-white px-7 py-3.5 text-sm font-black text-journey-800 shadow-lg shadow-journey-900/30 transition-transform hover:scale-[1.03]"
            >
              🗺️ Explore my roadmap
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Generation takes about half a minute and is the payoff for the five steps
  // just answered. It takes the whole panel rather than shrinking to a spinner
  // inside a button the student has stopped looking at.
  if (isGenerating) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full">
          <GeneratingRoadmap />
        </div>
      </div>
    );
  }

  const prompt = PROMPTS[step];
  // Steps that show one field only: the school class step, the Company Name step, and the goal step once a goal is
  // chosen (the field tiles are hidden then).
  // Location (two short fields) too, side by side from sm up.
  const oneField = step === 4 || step === 5
    || (step === 3 && (Boolean(formData.careerGoal) || careerIsOther))
    || (step === 2 && (formData.educationLevel.includes('School') || formData.educationLevel.includes('Secondary')));

  return (
    // The whole width of the page (2026-11-12): every step, with its choices spread over more columns.
    <div className="flex flex-1 flex-col px-4 py-6 sm:px-8 sm:py-8">
      {noKey && <NoKeyPopup onAddKey={() => { setNoKey(false); handleSubmit(); }} onOverview={() => navigate('/career', { replace: true })} />}
      <div className="w-full">
        <div className="fp-journey-gradient relative mb-5 overflow-hidden rounded-3xl p-6 text-center text-white shadow-float sm:p-8">
          <div aria-hidden className="fp-stars pointer-events-none absolute inset-0" />
          <div
            aria-hidden
            className="fp-float pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-fuchsia-500/25 blur-3xl"
          />
          <div className="relative">
            <p className="text-[0.68rem] font-black tracking-[0.18em] text-journey-300 uppercase">
              Build your future
            </p>
            <h1 className="mt-2 text-2xl leading-tight font-black sm:text-4xl">
              🚀 Five questions, then your roadmap
            </h1>
            <p className="mt-2.5 text-sm text-journey-100">
              Answer these and your mentor maps every stage to your goal.
            </p>
          </div>
        </div>

        {/* ---- The five steps, named and walked through ----
            Numbers alone said how far along the student was; the labels say
            what is actually being asked, so "two to go" stops being a guess.
            Compressed to the current step's name on a phone, where five labels
            in a row do not fit and would wrap into a paragraph. ---- */}
        <ol
          // Centred, lined up with the smaller middle card (2026-12-19).
          className="mb-6 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 sm:gap-x-2"
          aria-label={`Step ${step} of 5: ${STEPS[step - 1].label}`}
        >
          {STEPS.map((entry, index) => {
            const number = index + 1;
            const isDone = number < step;
            const active = number === step;

            return (
              <li key={entry.label} className="flex shrink-0 items-center gap-2">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black tabular-nums transition-all ${
                    isDone
                      ? 'fp-done-gradient text-white shadow-sm shadow-emerald-500/30'
                      : active
                        ? 'bg-gradient-to-br from-journey-600 to-indigo-600 text-white shadow-md shadow-journey-600/30'
                        : 'bg-surface-100 text-ink-400'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : active ? (
                    <span className="text-base" aria-hidden>{entry.emoji}</span>
                  ) : (
                    `0${number}`
                  )}
                </span>

                {/* The name shows for the step being answered on every screen,
                    and for the rest only where there is room. */}
                <span
                  className={`text-xs font-black tracking-wide whitespace-nowrap uppercase ${
                    active ? 'text-journey-700' : 'hidden text-ink-400 lg:inline'
                  }`}
                >
                  {entry.label}
                </span>

                {number < STEPS.length && (
                  <span
                    aria-hidden
                    className={`hidden h-0.5 w-3 shrink-0 rounded-full sm:block ${
                      isDone ? 'bg-emerald-400' : 'bg-line-200'
                    }`}
                  />
                )}
              </li>
            );
          })}
        </ol>

      {/* One-field steps (school "Current Class", Company Name, a chosen goal, Location) get a smaller card in the middle of the page, so
          there's no big empty space on the right (2026-12-19). */}
      <div className={`animate-fade-in-up w-full rounded-2xl border border-line-200/80 bg-surface p-5 shadow-float sm:p-8 ${
        oneField ? 'mx-auto max-w-2xl' : ''
      }`}>
        <div className="mb-7">
          <h2 className="text-xl leading-snug font-black text-ink-900 sm:text-2xl">
            {prompt.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{prompt.hint}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="animate-scale-in mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1 — the eight levels as things to pick rather than a dropdown
            to open. Same eight values, same handler; a select hides every
            option behind a click and makes the first question of the product
            feel like a form to fill in. Radios under the hood, so keyboard and
            screen reader behaviour is the native one. */}
        {step === 1 && (
          <fieldset className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <legend className="sr-only">Current education level</legend>
            {EDUCATION_LEVELS.map((lvl) => {
              const selected = formData.educationLevel === lvl;
              return (
                <label
                  key={lvl}
                  className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm font-semibold transition-all ${
                    selected
                      ? 'border-brand-500 bg-brand-50 text-link-strong ring-1 ring-brand-200'
                      : 'border-line-200 bg-surface text-ink-700 hover:border-brand-300 hover:bg-surface-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="educationLevel"
                    value={lvl}
                    checked={selected}
                    onChange={() => chooseLevel(lvl)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      selected ? 'border-brand-600 bg-brand-600' : 'border-line-300'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3 text-white" strokeWidth={3.5} />}
                  </span>
                  <span className="min-w-0">{lvl}</span>
                </label>
              );
            })}
          </fieldset>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <div className={`grid gap-4 ${oneField ? '' : 'lg:grid-cols-2'}`}>
            {(formData.educationLevel.includes('School') || formData.educationLevel.includes('Secondary')) && (
              /* Picked from a list rather than typed, for the same reason as the
                 career goal below: "10th", "Class X" and "class 10" all reached
                 the roadmap prompt as different answers. Only the classes the
                 chosen level actually contains are offered — a Middle School
                 student could otherwise say Class 12. */
              <SuggestField
                label="Current Class"
                value={formData.currentClass}
                onChange={(value) => handleInputChange('currentClass', value)}
                options={classesFor(formData.educationLevel)}
                placeholder={`e.g. ${classesFor(formData.educationLevel)[0]}`}
                required
              />
            )}
            
            {(formData.educationLevel === 'Undergraduate' || formData.educationLevel === 'Postgraduate' || formData.educationLevel === 'Diploma') && (
              <>
                {/* The course list follows the level: diplomas for Diploma,
                    master's for Postgraduate, bachelor's otherwise. */}
                <SuggestField
                  label="Degree / Diploma Name"
                  value={formData.degree}
                  onChange={(value) => handleInputChange('degree', value)}
                  options={coursesFor(formData.educationLevel)}
                  placeholder={`e.g. ${coursesFor(formData.educationLevel)[0]}`}
                  required
                />
                <SuggestField
                  label="Branch / Specialization"
                  value={formData.specialization}
                  onChange={(value) => handleInputChange('specialization', value)}
                  options={SPECIALISATIONS}
                  placeholder="e.g. Computer Science"
                  required
                />
                <SuggestField
                  label="Current Year"
                  value={formData.currentYear}
                  onChange={(value) => handleInputChange('currentYear', value)}
                  options={YEARS}
                  placeholder="e.g. 3rd Year"
                  required
                />
                <SuggestField
                  label="Semester (Optional)"
                  value={formData.semester}
                  onChange={(value) => handleInputChange('semester', value)}
                  options={SEMESTERS}
                  placeholder="e.g. 5th Semester"
                />
              </>
            )}

            {formData.educationLevel === 'Working Professional' && (
              <>
                <SuggestField
                  label="Current Job Title"
                  value={formData.currentJob}
                  onChange={(value) => handleInputChange('currentJob', value)}
                  options={JOB_TITLES}
                  placeholder="e.g. Frontend Developer"
                  required
                />
                {/* Left as text, not number: the list is what should be typed
                    into, and a number input rejects the keystrokes that filter
                    it. The value is still a plain year count. */}
                <SuggestField
                  label="Years of Experience"
                  value={formData.experience}
                  onChange={(value) => handleInputChange('experience', value)}
                  options={EXPERIENCE_YEARS}
                  placeholder="e.g. 3"
                  required
                />
              </>
            )}
          </div>
        )}

        {/* Step 3 — the most important answer in the product, so it stops
            being a text box.

            All 170 careers are already grouped by field in profileOptions;
            this puts a face on each group and lets a student browse to theirs
            instead of having to know its exact name first. Nothing is invented
            — every chip is an existing field and every card an existing
            career. The search box stays, because browsing sixteen fields is
            slower than typing when you already know the answer, and "Other"
            still lives inside it. */}
        {step === 3 && (
          <div className="space-y-5">
            {/* What they have picked, if anything. A choice this important
                should be visible without scrolling back to find it. */}
            {formData.careerGoal && !careerIsOther && (
              <div className="fp-journey-gradient animate-scale-in flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-white sm:p-5">
                <div className="min-w-0">
                  <p className="text-[0.68rem] font-black tracking-[0.16em] text-journey-200 uppercase">
                    Your goal
                  </p>
                  <p className="mt-1 text-lg font-black sm:text-xl">🎯 {formData.careerGoal}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInputChange('careerGoal', '')}
                  className="fp-press shrink-0 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-black ring-1 ring-white/20 ring-inset transition-colors hover:bg-white/25"
                >
                  Change
                </button>
              </div>
            )}

            {/* Redesigned 2026-11-12 ("clean and organised"): the search first — the quickest way for anyone who
                knows the answer — then the sixteen fields as even tiles, four to a row (two on a phone), each with
                its icon and how many careers it holds; the chosen field's careers open in a panel under them. */}
            <div className="rounded-2xl border border-line-200 bg-surface-50/60 p-4 sm:p-5">
              <p className="mb-2.5 flex items-center gap-1.5 text-[0.68rem] font-black tracking-[0.14em] text-ink-400 uppercase">
                <Search className="h-3.5 w-3.5" />
                {formData.careerGoal && !careerIsOther
                  ? 'Or pick a different one'
                  : `Search all ${CAREER_GOALS.length} careers`}
              </p>
              <SuggestField
                label="Search or select your career"
                value={careerIsOther ? CAREER_OTHER : formData.careerGoal}
                onChange={handleCareerSelect}
                options={[...CAREER_GOALS, CAREER_OTHER]}
                placeholder="Start typing, or pick from the list"
                required
              />
            </div>

            {!formData.careerGoal && !careerIsOther && (
              <section aria-labelledby="browse-fields">
                <div className="mb-3 flex items-center gap-3">
                  <span className="h-px flex-1 bg-line-200" />
                  <h3 id="browse-fields" className="text-[0.68rem] font-black tracking-[0.14em] text-ink-400 uppercase">
                    Or browse by field
                  </h3>
                  <span className="h-px flex-1 bg-line-200" />
                </div>
                {/* Small tiles (2026-11-12, "make those cards small"): the icon and the name only, four to a row. */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-career-fields>
                  {Object.keys(CAREER_GOALS_BY_FIELD).map((field) => {
                    const open = openField === field;
                    return (
                      <button
                        key={field}
                        type="button"
                        onClick={() => setOpenField(field)}
                        aria-haspopup="dialog"
                        className={`fp-press flex h-full w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm leading-tight font-bold transition-all ${
                          open
                            ? 'bg-gradient-to-r from-journey-600 to-indigo-600 text-white shadow-md shadow-journey-600/25'
                            : 'bg-surface text-ink-800 ring-1 ring-line-200 ring-inset hover:bg-journey-50 hover:ring-journey-200'
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base ${
                            open ? 'bg-white/20' : 'bg-journey-50 ring-1 ring-journey-100 ring-inset'
                          }`}
                        >
                          {FIELD_EMOJI[field]}
                        </span>
                        <span className="min-w-0">{field}</span>
                      </button>
                    );
                  })}
                </div>

                {/* A field's careers in a popup (2026-11-12): × in its corner, Esc or a click outside closes it. */}
                {openField && <CareersPopup field={openField} onClose={() => setOpenField(null)} onPick={handleCareerSelect} />}
              </section>
            )}

            {careerIsOther && (
              <Input
                label="What would you like to become?"
                value={formData.careerGoal}
                onChange={(e) => handleInputChange('careerGoal', e.target.value)}
                placeholder="e.g. Sommelier"
                hint="We will build your roadmap around this."
                required
                autoFocus
              />
            )}
          </div>
        )}

        {/* Step 4 */}
        {step === 4 && (
          // In the smaller middle card, like the Current Class field (2026-12-19, the user: "this long dropdown is
          // not needed, make it small").
          <div className="space-y-4">
            <SuggestField
              label="Company Name"
              value={formData.dreamCompany}
              onChange={(value) => handleInputChange('dreamCompany', value)}
              options={COMPANIES}
              placeholder="e.g. Google, ISRO, Indian Army"
            />
          </div>
        )}

        {/* Step 5 */}
        {step === 5 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SuggestField
              label="Country"
              value={formData.country}
              onChange={chooseCountry}
              options={COUNTRIES}
              placeholder="e.g. India"
            />
            <SuggestField
              label="State"
              value={formData.state}
              onChange={(value) => handleInputChange('state', value)}
              // Only India has a list. Elsewhere the field stays a plain text
              // box rather than showing an empty dropdown, which would read as
              // "no valid answers" instead of "type yours".
              options={statesFor(formData.country)}
              placeholder="e.g. Maharashtra"
            />
          </div>
        )}

        {/* A phone: the main action full width on top, Back under it. From sm: one row, Back at the left, Next at the
            right-hand corner (2026-12-19, the user: "place the Next button at the right side corner"). */}
        <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* On the first step it leaves the wizard instead: a student who
              came to change their goal had no way out but the menu. */}
          <Button variant="secondary" icon={ArrowLeft} onClick={step > 1 ? prevStep : leave} className="w-full shrink-0 sm:w-auto">
            Back
          </Button>

          {step < 5 ? (
            <Button
              onClick={nextStep}
              data-mascot-target="enroll"
              className="w-full shrink-0 bg-gradient-to-r from-journey-600 to-indigo-600 hover:from-journey-700 hover:to-indigo-700 sm:w-auto"
            >
              Next
            </Button>
          ) : (
            /* Takes the rest of the row beside Back, on one line; the AI-credits note sits just before it. */
            <span className="flex w-full min-w-0 items-center gap-2.5 sm:w-auto">
              <Button
                variant="accent"
                icon={Sparkles}
                onClick={handleSubmit}
                data-mascot-target="enroll"
                loading={isGenerating}
                loadingText="Building your roadmap…"
                className="min-w-0 flex-1 whitespace-nowrap bg-gradient-to-r from-journey-600 via-fuchsia-600 to-indigo-600 sm:flex-none"
              >
                Build my roadmap
              </Button>
              {/* After the button, opening to the right, away from it (2026-12-19, the user: it hid the button). Where
                  there's no room on the right (a phone), the tip opens below the icon instead, never over the button. */}
              <GeminiCreditTip side="right" />
            </span>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
