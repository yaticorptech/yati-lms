/**
 * Scholarships: a list of real, named scholarships the student can apply
 * for, built by the AI from their goal, stage and country, with who each is
 * for, what it is worth and when it closes.
 *
 * The list is kept on the server and only changes when the student asks for
 * a fresh one, so the page opens instantly.
 */
import { useEffect, useMemo, useState } from 'react';
import scholarshipView from './scholarshipView';
import ScholarshipProfileForm from '../components/ScholarshipProfileForm';
import { Link } from 'react-router-dom';
import {
  GraduationCap, Search, X, ExternalLink, ArrowRight, CalendarDays, BadgeCheck, Sparkles, Coins, ShieldCheck, Compass, Loader2, RotateCw
} from 'lucide-react';
import api from '../career/services/api';
import AiBudgetNotice from '../career/components/AiBudgetNotice';
import { readAiBudgetError } from '../career/utils/aiBudget';
import { SearchFundingArt } from '../components/ScholarshipArt';
import YatiLoader from '../components/YatiLoader';
import useMinimumLoading from '../hooks/useMinimumLoading';
import { isWalletCancel } from '../utils/walletCharge';
import './scholarships.css';
import GeminiCreditTip from '../components/GeminiCreditTip';

// "₹10,000 for Class 9-10 (Note: check guidelines)" → main text plus the
// bracketed aside, shown smaller underneath so the fact itself reads first.
const splitNote = (text) => {
  const t = (text || '').trim();
  if (!t) return null;
  const m = t.match(/^(.*?)\s*\((.+)\)\s*\.?$/);
  if (m && m[1]) return { main: m[1], note: m[2].replace(/^note:\s*/i, '') };
  return { main: t, note: null };
};

// Prose into short points: one per sentence or semicolon-separated clause.
const toPoints = (text) =>
  (text || '')
    .split(/(?<=[.!?])\s+(?=[A-Z₹])|;\s*/)
    .map((p) => p.trim().replace(/\.$/, ''))
    .filter(Boolean);

// A deadline that reads as a real date gets a "soon" flag when it is inside a
// month; anything the mentor wrote as prose ("Rolling", "Every March") is
// shown as it came.
const daysUntil = (text) => {
  const t = Date.parse(text);
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 86400000);
};

export default function Scholarships() {
  const [data, setData] = useState({ items: [], hasGoal: false, hasProfile: false, generatedAt: null });
  const [loading, setLoading] = useState(true);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState(null);
  const [aiBudget, setAiBudget] = useState(null);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);

  // Why the first read failed, when it did: 'locked' for the Career Path
  // switch being off, 'error' for anything else. Every failure used to be
  // read as hasGoal:false, which sent a student who already had a goal and a
  // list off to set up Career Path again because of one dropped request.
  // Only the server saying hasGoal:false means there is no goal.
  const [loadFailure, setLoadFailure] = useState(null);

  const load = () => {
    setLoading(true);
    setLoadFailure(null);
    api
      .get('/scholarships')
      .then((res) => setData(res.data))
      .catch((err) => {
        const locked = err.response?.status === 403 && err.response?.data?.code === 'CAREER_PATH_LOCKED';
        setLoadFailure(locked ? 'locked' : 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const find = async () => {
    setFinding(true);
    setError(null);
    setAiBudget(null);
    try {
      const res = await api.post('/scholarships/generate');
      // Merged, not replaced. Any endpoint that answers with fewer fields than
      // the page holds would otherwise silently unset one, and unsetting
      // `hasProfile` puts the eligibility form back in front of a student who
      // has just filled it in.
      setData((prev) => ({ ...prev, ...res.data }));
      setQuery('');
    } catch (err) {
      const budget = readAiBudgetError(err);
      if (budget) setAiBudget(budget);
      else if (!isWalletCancel(err)) setError(err.response?.data?.message || 'Could not find scholarships right now. Please try again.');
    } finally {
      setFinding(false);
    }
  };

  const showLoader = useMinimumLoading(loading);

  const all = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const q = query.trim().toLowerCase();
  const shown = q ? all.filter((s) => JSON.stringify(s).toLowerCase().includes(q)) : all;

  if (showLoader) return <YatiLoader label="Finding scholarships for you" />;

  if (loadFailure) {
    const locked = loadFailure === 'locked';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div
          role="alert"
          className={`rounded-2xl border p-6 ${locked ? 'border-slate-200 bg-slate-50 text-slate-700' : 'border-rose-200 bg-rose-50 text-rose-800'}`}
        >
          <h1 className="text-lg font-black">
            {locked ? 'Scholarships are unavailable right now' : 'Your scholarships did not load'}
          </h1>
          <p className="mt-1 text-sm">
            {locked
              ? 'Career Path has been switched off for the moment. Please check back later.'
              : 'Check your connection and try again. Your saved list has not changed.'}
          </p>
          {!locked && (
            <button
              type="button"
              onClick={load}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-rose-700 shadow-sm ring-1 ring-rose-200 transition-colors hover:bg-rose-100"
            >
              <RotateCw size={16} />
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  /*
   * Which screen to show. The rule lives in scholarshipView.js and is covered
   * by tests, because the important half of it is a negative: a list must
   * never reach a student who has not answered the eligibility questions, and
   * a negative like that is easy to break by accident and hard to notice.
   */
  const view = scholarshipView({
    loading,
    hasGoal: data.hasGoal,
    hasProfile: data.hasProfile,
    asking
  });
  // True when the page is insisting rather than the student choosing.
  const mustAnswer = view === 'form' && !asking;

  if (view === 'form') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {mustAnswer && (
          <div className="mb-4 text-center">
            <h1 className="text-2xl font-black text-slate-900">Before we find your scholarships</h1>
            <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-500">
              A few questions the schemes themselves ask. They decide which awards you are actually
              eligible for, and most of the best ones are reserved.
            </p>
          </div>
        )}
        <ScholarshipProfileForm
          gated={mustAnswer}
          onClose={() => setAsking(false)}
          onSaved={() => {
            setAsking(false);
            // Reload so the gate lifts, then build a list against the answers.
            api
              .get('/scholarships')
              .then(({ data: fresh }) => setData((prev) => ({ ...prev, ...fresh })))
              .catch(() => {})
              .finally(find);
          }}
        />
      </div>
    );
  }


  return (
    <div className="lms-stagger w-full space-y-6 pb-12">
      {aiBudget && <AiBudgetNotice {...aiBudget} />}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">{error}</div>
      )}

      {/* ---- Search, with the eligibility form on its right ---------------
          The banner that stood above went on 2026-10-27; the one action it
          carried sits here, small, beside the search. */}
      {/* The whole row goes when it would be empty (no goal, nothing found yet): the card below has the button. */}
      {(data.hasGoal || all.length > 0) && <div className="flex items-center gap-2.5">
        {all.length > 0 ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search scholarships…"
              aria-label="Search scholarships"
              className="min-h-12 w-full rounded-2xl border border-slate-200 bg-white py-3 pr-10 pl-11 text-sm text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(30,27,75,0.18)] transition-all placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100 focus:outline-none"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : <div className="flex-1" />}
        {data.hasGoal ? (
            <button
              type="button"
              onClick={() => setAsking(true)}
              disabled={finding}
              className="group inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-violet-600 px-4 text-sm font-black whitespace-nowrap text-white shadow-md shadow-violet-500/25 transition-all hover:-translate-y-0.5 hover:bg-violet-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {finding ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} className="transition-transform group-hover:scale-110" />}
              {finding ? 'Finding…' : <>Eligibility<span className="hidden sm:inline">&nbsp;form</span></>}
            </button>
          ) : all.length === 0 ? null : (
            // Not while the empty card below already offers "Go to Career Path": the same button twice (2026-12-19).
            <Link
              to="/career"
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-violet-600 px-4 text-sm font-black whitespace-nowrap text-white shadow-md shadow-violet-500/25 transition-all hover:-translate-y-0.5 hover:bg-violet-700"
            >
              <Compass size={16} /> Set up goal
            </Link>
          )}
      </div>}

      {/* ---- The list ---------------------------------------------------- */}
      {all.length === 0 ? (
        <div className="relative overflow-hidden rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-8 text-center sm:p-12">
          <div aria-hidden className="pointer-events-none absolute -top-20 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-violet-200/50 blur-3xl" />
          <div className="relative mx-auto flex h-40 w-44 items-end justify-center" aria-hidden>
            <span className="absolute bottom-1 left-1/2 h-5 w-28 -translate-x-1/2 rounded-full bg-violet-400/30 blur-lg" />
            <SearchFundingArt className="relative h-36 w-36" />
          </div>
          <h3 className="relative mt-3 text-2xl font-black text-slate-900">
            {data.hasGoal ? 'Let’s find your scholarships' : 'Tell us your goal first'}
          </h3>
          <p className="relative mx-auto mt-2 max-w-md text-slate-500">
            {data.hasGoal
              ? 'One tap builds a list of real scholarships that fit your stage, stream and career goal, with who they are for and when to apply.'
              : 'Scholarships are matched to your stage and career goal. Set up your Career Path and this page fills itself.'}
          </p>
          {data.hasGoal ? (
            <span className="inline-flex items-center gap-2"><button
              type="button"
              onClick={find}
              disabled={finding}
              className="lms-pop relative mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-violet-500/30 transition-all hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
              style={{ animationDelay: '0.3s' }}
            >
              {finding ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {finding ? 'Finding scholarships…' : 'Find scholarships for me'}
            </button><GeminiCreditTip /></span>
          ) : (
            <Link
              to="/career"
              className="lms-pop relative mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-violet-500/30 transition-all hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl active:scale-[0.98]"
              style={{ animationDelay: '0.3s' }}
            >
              <Compass size={16} />
              Go to Career Path
            </Link>
          )}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-black text-slate-900">Nothing matches “{query}”</p>
          <p className="mt-1 text-sm text-slate-500">Try a shorter or more general term.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Clear search
          </button>
        </div>
      ) : (
        <ul className="lms-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((s, i) => {
            const days = daysUntil(s.deadline);
            const soon = days !== null && days >= 0 && days <= 30;
            const passed = days !== null && days < 0;
            const amount = splitNote(s.amount);
            const deadline = splitNote(s.deadline);
            const who = toPoints(s.eligibility);
            const why = toPoints(s.why);
            return (
              <li
                key={`${s.name}-${i}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-500/10"
              >
                {/* Head: a tinted band with the icon, name and provider. */}
                <div className="flex items-start gap-3 bg-gradient-to-br from-indigo-50 via-violet-50 to-white px-5 pt-5 pb-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30">
                    <GraduationCap size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[0.95rem] leading-snug font-bold text-indigo-950">{s.name}</h3>
                    {s.provider && (
                      <p className="mt-1 inline-flex max-w-full rounded-md bg-white/80 px-2 py-0.5 text-[0.7rem] font-medium text-indigo-700 ring-1 ring-indigo-100" title={s.provider}>
                        <span className="truncate">{s.provider}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col px-5 pb-5">
                  {/* Key facts, each in its own coloured tile. */}
                  {(amount || deadline) && (
                    <dl className="mt-4 space-y-2">
                      {amount && (
                        <div className="flex gap-3 rounded-xl border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2.5">
                          <Coins size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                          <div className="min-w-0">
                            <dt className="text-[0.68rem] font-bold tracking-wide text-emerald-600 uppercase">Amount</dt>
                            <dd className="text-sm leading-snug font-semibold text-emerald-900">{amount.main}</dd>
                            {amount.note && <dd className="mt-0.5 text-xs text-emerald-700/70">{amount.note}</dd>}
                          </div>
                        </div>
                      )}
                      {deadline && (
                        <div className={`flex gap-3 rounded-xl border-l-4 px-3 py-2.5 ${passed ? 'border-slate-300 bg-slate-50' : soon ? 'border-rose-500 bg-rose-50' : 'border-amber-500 bg-amber-50'}`}>
                          <CalendarDays size={16} className={`mt-0.5 shrink-0 ${passed ? 'text-slate-400' : soon ? 'text-rose-600' : 'text-amber-600'}`} />
                          <div className="min-w-0 flex-1">
                            <dt className={`flex flex-wrap items-center gap-2 text-[0.68rem] font-bold tracking-wide uppercase ${passed ? 'text-slate-400' : soon ? 'text-rose-600' : 'text-amber-600'}`}>
                              Deadline
                              {(soon || passed) && (
                                <span className={`rounded-full px-2 py-px text-[0.62rem] tracking-normal normal-case ${passed ? 'bg-slate-200 text-slate-600' : 'bg-rose-600 text-white'}`}>
                                  {passed ? 'Passed' : `Closes in ${days} ${days === 1 ? 'day' : 'days'}`}
                                </span>
                              )}
                            </dt>
                            <dd className={`text-sm leading-snug font-semibold ${passed ? 'text-slate-400 line-through' : 'text-amber-950'}`}>{deadline.main}</dd>
                            {deadline.note && <dd className="mt-0.5 text-xs text-amber-800/60">{deadline.note}</dd>}
                          </div>
                        </div>
                      )}
                    </dl>
                  )}

                  {who.length > 0 && (
                    <section className="mt-4">
                      <h4 className="flex items-center gap-2 text-[0.8rem] font-bold text-sky-800">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-sky-100 text-sky-600"><BadgeCheck size={13} /></span>
                        Who can apply
                      </h4>
                      <ul className="mt-2 space-y-1.5 pl-1">
                        {who.map((pt, k) => (
                          <li key={k} className="flex gap-2.5 text-[0.82rem] leading-relaxed text-slate-700">
                            <span aria-hidden className="mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {why.length > 0 && (
                    <section className="mt-4 rounded-xl bg-gradient-to-br from-violet-50 to-fuchsia-50 px-3.5 py-3 ring-1 ring-violet-100">
                      <h4 className="flex items-center gap-2 text-[0.8rem] font-bold text-violet-800">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-violet-600 text-white"><Sparkles size={12} /></span>
                        Why it fits you
                      </h4>
                      <ul className="mt-2 space-y-1.5">
                        {why.map((pt, k) => (
                          <li key={k} className="flex gap-2.5 text-[0.82rem] leading-relaxed text-violet-950/80">
                            <span aria-hidden className="mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Every entry that reaches this page has an application link
                      that answered: the server drops the rest. */}
                  <div className="mt-auto pt-5">
                    <a
                      href={s.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group/btn inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition-all hover:shadow-lg hover:brightness-110 active:scale-[0.99]"
                    >
                      Apply
                      <ExternalLink size={14} className="transition-transform group-hover/btn:translate-x-0.5" />
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
