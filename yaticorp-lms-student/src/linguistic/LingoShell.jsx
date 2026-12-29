/**
 * Linguistic Ability — the section around its tabs (redesigned 2026-10-22 to
 * work like Duolingo): Learn (the path), Practice, Badges and Writing, with
 * the student's level, streak and XP, and — on a wide screen — today's quests
 * and the mistakes waiting beside the page. The dashboard is loaded here once
 * and handed to the tabs.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { linguisticApi } from './api';
import { COLORS, deviceLanguage, languageAsked, markLanguageAsked, soundOn, setSoundOn } from './meta';
import { Loading, Problem } from './ui';
import LanguagePicker from './LanguagePicker';
import Onboarding from './Onboarding';
import { KnowsSheet } from './Dashboard';
import PlanQuestion from './PlanQuestion';
import { PLAN_ON } from './parts/plan';
import { Stats } from './Rail';
import useGoBack from '../hooks/useGoBack';
import './lingo.css';



export default function LingoShell() {
    const [dash, setDash] = useState(undefined);
    const [error, setError] = useState(null);
    const [picking, setPicking] = useState(null);       // 'learn' (the course) | 'speak' (their language) | null
    // The voice on or off, on the learning path (2026-12-21, the user: "an on/off button for the language's voice"):
    // the lessons' own switch (meta.js soundOn), so a lesson opens as it was left here.
    const [sound, setSound] = useState(soundOn);
    const toggleSound = () => { setSoundOn(!sound); setSound(!sound); if (sound) { try { window.speechSynthesis?.cancel(); } catch { /* no voices */ } } };
    // The dashboard takes the whole width, like the profile dashboard (2026-10-26). The tabs are its own (none
    // lit: it is not one of them), in its top row with the language, level, streak and XP (2026-10-27); a page
    // they open has only its ✕ back to the dashboard (2026-10-27, "remove the nav bar from this page"). The side
    // panel that stood beside every tab (level, roadmap, quests, mistakes) is on the dashboard only (2026-10-26).
    const { pathname } = useLocation();
    const wide = pathname === '/linguistic/dashboard';
    // The learning path's Back goes to the dashboard (2026-10-31): the page before it is often a lesson just ended.
    const onPath = pathname.replace(/\/$/, '') === '/linguistic';
    // IELTS opens from the main menu (2026-12-21), so it has no Back to this dashboard.
    const ownSection = pathname.replace(/\/$/, '') === '/linguistic/ielts';
    // Back: the page before (the browser's history); opened straight here, the dashboard.
    const goBack = useGoBack();
    const load = useCallback(() => linguisticApi.dashboard().then((d) => {
        setDash(d); setError(null);
        // A device set to Hindi, Japanese, French or Korean is offered that language, once.
        const offered = deviceLanguage((d.languages || []).filter((l) => !l.locked).map((l) => l.code));
        // (Not before the start screens, which ask it themselves.)
        if (d.started && !d.languageChosen && offered && offered !== 'kn' && !languageAsked()) setPicking('speak');
    }).catch((e) => { setError(e); setDash((cur) => cur || null); }), []);
    useEffect(() => { load(); }, [load]);
    const closePicker = useCallback(() => { markLanguageAsked(); setPicking(null); }, []);

    // No more "tap the empty page to go back" (2026-11-19, the user: "when click on empty place it taking me to back"): only Back leaves.

    if (dash === undefined) return <Loading label="Opening your lessons…" />;
    if (!dash) return <Problem error={error} onRetry={load} />;
    // No level yet: the start screens first (the placement test, or a level chosen), Duolingo-style.
    if (!dash.started) return <Onboarding dash={dash} onDone={load} />;
    // Started, but no learning plan in this course yet (2026-10-26): it is made, its days set by itself (2026-11-04), before the path.
    if (PLAN_ON && !dash.plan) return <PlanQuestion dash={dash} onDone={load} />;
    // The languages they speak, write and read (2026-12-17, the user: "don't show the dashboard first — ask the questions,
    // then show the dashboard"): asked here, with no page behind it; the dashboard comes once they are saved.
    if (!dash.knows) return <KnowsSheet dash={dash} required alone onSaved={load} />;

    return (
        // Every page of the section is full width (2026-10-26, "make it full screen"), as the dashboard is.
        <div className="lingo flex items-start pb-6" data-lingo-shell data-wide={wide || undefined}>
            <div className="w-full min-w-0 flex-1">
                {/* On the dashboard: the language, level, streak and XP, on the right (its ✕ went 2026-10-29: the
                    sidebar's menu leaves the section). A page inside: its ✕, back to the dashboard. */}
                <div className={`flex items-center gap-2 ${wide ? 'mb-5 justify-center sm:justify-end' : '-mt-4 mb-0.5 sidebar:-mt-8'}`}>
                    {!wide && !ownSection && (
                        <Link to="/linguistic/dashboard" onClick={onPath ? undefined : goBack} data-lingo-close="dashboard" aria-label="Back" title="Back"
                            className="-ml-1 inline-flex min-h-9 items-center gap-1.5 px-1 text-[15px] font-extrabold text-[#1F2A44] transition-opacity hover:opacity-70">
                            <ArrowLeft size={20} strokeWidth={2.8} aria-hidden="true" /> Back
                        </Link>
                    )}
                    {onPath && (
                        <button type="button" role="switch" aria-checked={sound} onClick={toggleSound} data-voice-switch={sound ? 'on' : 'off'} title={sound ? 'Voice is on' : 'Voice is off'}
                            className="ml-auto inline-flex min-h-9 items-center gap-2 text-[14px] font-extrabold text-[#1F2A44]">
                            {sound ? <Volume2 size={19} strokeWidth={2.6} aria-hidden="true" /> : <VolumeX size={19} strokeWidth={2.6} className="text-[#AFAFAF]" aria-hidden="true" />}
                            Voice
                            <span className="relative h-6 w-11 rounded-full transition-colors" style={{ background: sound ? COLORS.green.face : '#D5D8DE' }}>
                                <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: sound ? 22 : 2 }} />
                            </span>
                        </button>
                    )}
                    {/* The language, level, streak and XP: on the dashboard only (2026-10-26, "not inside"). */}
                    {wide && <Stats dash={dash} onLanguage={() => setPicking('learn')} className="min-w-0 sm:gap-3" />}
                    {/* The tabs went (2026-10-29): the dashboard's four doors — Learn, Practice, Badges, Writing — open those pages. */}
                </div>
                {/* A new language or course redraws a page inside (its lessons are another course's). The dashboard
                    stays as it is (2026-10-29): it is drawn from `dash`, so only what changed changes, no reload. */}
                <Outlet key={wide ? 'dashboard' : `${dash.language?.code || 'kn'}:${dash.course?.code || 'en'}`} context={{ dash, reload: load }} />
            </div>
            {picking && (
                <LanguagePicker languages={dash.languages || []} courses={dash.courses || []} current={dash.language?.code || 'kn'} course={dash.course} mode={picking} locked={!!dash.started && !dash.courseDone && !dash.freeCourse} finished={!!dash.started && !!dash.courseDone}
                    suggested={deviceLanguage((dash.languages || []).filter((l) => !l.locked).map((l) => l.code))} onClose={closePicker} onDone={() => { closePicker(); load(); }} />
            )}
        </div>
    );
}
