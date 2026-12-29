/**
 * What the admin panel's competition pages share: the games, status labels,
 * dates, and the create / edit form.
 */
import { useCallback, useEffect, useState } from 'react';
import { X, Save, Loader2, Rocket, ImagePlus, Trash2, ChessKnight, Dices, Target, Spade, Gamepad2, Zap, CodeXml, Puzzle, Brain, Pencil, CheckCircle2, AlertCircle, Library, Code2, Plus, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { INPUT, LABEL, BTN, BTN2 } from '../components/orgUi';
import { GAMES, RETIRED_GAMES, CHALLENGES, STATUS, ORDINAL, ARENA_NOTE, notePoints, toLocalInput, errorOf, scheduleProblems, addDays, today, datesRelaxed } from './constants';
import api from '../utils/api';
import { arenaApi, arenaPath, ROUND_NAMES } from '../arena/shared';
import QuestionBankDialog from '../arena/QuestionBankDialog';
import { DateTimeInput, TimeInput } from '../components/DateTimeInput';

/**
 * A game's icon, on its own colour: a knight for chess, a bolt, code brackets
 * and a puzzle piece for the brain games, a brain for a quiz, code for a
 * hackathon (and dice for Ludo, the
 * board's centre ring for carrom and a card for UNO, for a competition made
 * before they were removed). Drawn from the icon library
 * rather than the emoji the server sends, which every phone and computer drew
 * differently (and some as an empty box).
 */
const GAME_ICONS = {
    chess: [ChessKnight, 'bg-indigo-50 text-indigo-600'],
    rapidfire: [Zap, 'bg-rose-50 text-rose-600'],
    codeclash: [CodeXml, 'bg-emerald-50 text-emerald-600'],
    brainsprint: [Puzzle, 'bg-sky-50 text-sky-600'],
    quizarena: [Brain, 'bg-violet-50 text-violet-600'],
    ludo: [Dices, 'bg-amber-50 text-amber-600'],
    carrom: [Target, 'bg-orange-50 text-orange-600'],
    uno: [Spade, 'bg-rose-50 text-rose-600'],
    quiz: [Brain, 'bg-fuchsia-50 text-fuchsia-600'],
    hackathon: [Code2, 'bg-teal-50 text-teal-600']
};
export const GameIcon = ({ game, size = 22, className = 'h-11 w-11 rounded-xl' }) => {
    const [Icon, tone] = GAME_ICONS[game] || [Gamepad2, 'bg-slate-100 text-slate-600'];
    return <span aria-hidden className={`flex shrink-0 items-center justify-center ${tone} ${className}`}><Icon size={size} /></span>;
};

export const Chip = ({ status }) => {
    const [label, cls] = STATUS[status] || [status, 'bg-slate-100 text-slate-600'];
    return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
};

/**
 * The prizes (XP and reward points for 1st, 2nd and 3rd), XP for taking part,
 * and which certificates go out — the same for every game and Quiz Arena.
 * `value`: { prizes, participationXp, winnersCert, participantsCert }.
 */
/**
 * The entry fee: off, or an amount in ₹ each approved student pays
 * online (Razorpay) before they can join. The same for every game and Quiz Arena.
 */
export const EntryFeeField = ({ value = { enabled: false, amount: 100 }, onChange, locked = false }) => (
    <fieldset disabled={locked} className={`space-y-3 rounded-2xl border border-slate-200 p-4 ${locked ? 'bg-slate-50' : ''}`} data-entry-fee data-fee-locked={locked || undefined}>
        <legend className="px-1 text-sm font-bold text-slate-700">Entry fee</legend>
        {/* Once anyone has paid, the server refuses a change (409): fixed here too. */}
        {locked && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">Players have already paid — the fee can&apos;t be changed.</p>}
        <label className="flex items-center justify-between gap-3">
            <span>
                <span className="block text-sm font-semibold text-slate-800">Take an entry fee</span>
                <span className="block text-xs text-slate-500">Each approved student pays it online (Razorpay: UPI, card or net banking) before they can join. Until then they get no joining code.</span>
            </span>
            <button type="button" role="switch" aria-checked={!!value.enabled} disabled={locked} onClick={() => onChange({ ...value, enabled: !value.enabled, amount: value.amount || 100 })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${value.enabled ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${value.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
        </label>
        {value.enabled && (
            <label className="block sm:w-1/2"><span className={LABEL}>Amount (₹ per student)</span>
                <input type="number" min={1} max={100000} required disabled={locked} value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} className={`${INPUT} disabled:bg-slate-100 disabled:text-slate-500`} /></label>
        )}
    </fieldset>
);

/** The saved certificates (Certificate 1, 2, …) a competition can pick, from this panel's Certificate Builder. */
const certificatesApi = () => (window.location.pathname.startsWith('/organization') ? '/competitions/org/certificates' : '/competitions/admin/certificates');
const useSavedCertificates = () => {
    const [list, setList] = useState(null);
    useEffect(() => { api.get(`${certificatesApi()}/designs`).then((r) => setList(r.data.designs || [])).catch(() => setList([])); }, []);
    return list;
};

/**
 * A hosting college's reward limits (the server's routes/admin.js HOST_CAPS): each prize place at most 1000 XP and
 * 500 reward points, taking part at most 100 XP. The platform admin keeps the higher limits.
 */
const HOST_CAPS = { xp: 1000, rewardPoints: 500, participationXp: 100 };
const hostingCollege = () => window.location.pathname.startsWith('/organization');

export const RewardsFields = ({ value, onChange, team = true, capped = hostingCollege() }) => {
    const saved = useSavedCertificates();
    const cap = capped ? HOST_CAPS : { xp: 100000, rewardPoints: 100000, participationXp: 10000 };
    const setPrize = (place, patch) => onChange({ prizes: value.prizes.map((p) => (p.place === place ? { ...p, ...patch } : p)) });
    return (
        <>
                        <fieldset className="rounded-2xl border border-slate-200 p-4">
                            <legend className="px-1 text-sm font-bold text-slate-700">Reward points {team ? '(for every player of the team)' : '(for each student)'}</legend>
                            <div className="space-y-3">
                                {value.prizes.map((p) => (
                                    <div key={p.place} className="grid items-end gap-2 sm:grid-cols-[3rem_1fr_7rem_8rem]">
                                        <span className="pb-2.5 text-sm font-black text-slate-700">{ORDINAL[p.place]}</span>
                                        <label><span className={LABEL}>Title</span><input value={p.title} maxLength={120} onChange={(e) => setPrize(p.place, { title: e.target.value })} className={INPUT} /></label>
                                        <label><span className={LABEL}>XP</span><input type="number" min={0} max={cap.xp} value={p.xp} onChange={(e) => setPrize(p.place, { xp: e.target.value })} className={INPUT} /></label>
                                        <label><span className={LABEL}>Reward points</span><input type="number" min={0} max={cap.rewardPoints} value={p.rewardPoints} onChange={(e) => setPrize(p.place, { rewardPoints: e.target.value })} className={INPUT} /></label>
                                    </div>
                                ))}
                            </div>
                            {capped && <p className="mt-2 text-xs text-slate-500" data-host-caps>As a hosting college: up to {HOST_CAPS.xp} XP and {HOST_CAPS.rewardPoints} reward points per place.</p>}
                            <label className="mt-4 block sm:w-1/2"><span className={LABEL}>XP for taking part {team ? '(every player)' : '(every student who answers)'}</span>
                                <input type="number" min={0} max={cap.participationXp} value={value.participationXp} onChange={(e) => onChange({ participationXp: e.target.value })} className={INPUT} />
                                {capped && <span className="mt-1 block text-xs text-slate-500">Up to {HOST_CAPS.participationXp} XP.</span>}</label>
                        </fieldset>

                        <fieldset className="space-y-2 rounded-2xl border border-slate-200 p-4">
                            <legend className="px-1 text-sm font-bold text-slate-700">Certificates</legend>
                            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                                <input type="checkbox" checked={value.winnersCert} onChange={(e) => onChange({ winnersCert: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                                Winner, Runner-up and Third Place certificates
                            </label>
                            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                                <input type="checkbox" checked={value.participantsCert} onChange={(e) => onChange({ participantsCert: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                                Participation certificates for everyone else
                            </label>
                            {(value.winnersCert || value.participantsCert) && (
                                <label className="block pt-2 sm:w-1/2"><span className={LABEL}>Certificate</span>
                                    <select value={value.designId || ''} onChange={(e) => onChange({ designId: e.target.value })} className={INPUT} data-certificate-design>
                                        <option value="">Standard certificate</option>
                                        {(saved || []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                                    </select>
                                    <span className="mt-1 block text-xs text-slate-500">
                                        {saved && !saved.length ? 'No saved certificates yet: make one in the Certificate Builder.' : 'The winners and participants get it with their own name, place, and this competition’s name and date.'}
                                    </span>
                                </label>
                            )}
                        </fieldset>
        </>
    );
};

/** "2026-10-25T10:00" → ["2026-10-25", "10:00"], for a date and a time field. */
const split = (local) => (local ? [local.slice(0, 10), local.slice(11, 16)] : ['', '']);

const blankQuestion = () => ({ prompt: '', options: ['', '', '', ''], answer: 0, points: 1 });
/** When a quiz or hackathon closes by default: two hours after a quiz opens, two days after a hackathon starts. */
const defaultEnd = (game, startDate, startTime) => {
    const start = startDate ? new Date(`${startDate}T${startTime || '10:00'}`) : new Date(Date.now() + 7 * 86400e3);
    return toLocalInput(new Date(start.getTime() + (game === 'quiz' ? 2 * 3600e3 : 2 * 86400e3)));
};

const blank = (organizer) => {
    const start = new Date(Date.now() + 7 * 86400e3); start.setHours(10, 0, 0, 0);
    const deadline = new Date(start.getTime() - 2 * 86400e3);
    const [startDate, startTime] = split(toLocalInput(start));
    return {
        name: '', organizedBy: organizer, description: '', game: 'chess',
        startDate, startTime, registrationOpensAt: '', registrationDeadline: toLocalInput(deadline),
        maxTeams: 16, playersPerTeam: 2, playersPerSide: 1, teamsPerMatch: 4,
        entry: 'team', endsAt: '', quiz: { minutes: 15, questions: [blankQuestion()] }, hackathon: { problem: '', criteria: '' },
        gameOptions: { clockMinutes: 10, turnSeconds: 30, tokensPerPlayer: 4 },
        rules: '', prizeDetails: '', bannerUrl: '', participationXp: 20, certificates: true, participationCertificates: true, certificateDesignId: '', entryFee: { enabled: false, amount: 100 },
        prizes: [{ place: 1, title: 'Winner', xp: 300, rewardPoints: 100 }, { place: 2, title: 'Runner-up', xp: 200, rewardPoints: 50 }, { place: 3, title: 'Third place', xp: 100, rewardPoints: 25 }],
        // Quiz Arena's own settings, used when it is the game chosen.
        arena: { maxParticipants: 500, playersPerCollege: 10, counts: { 1: 10, 2: 5, 3: 10 }, secondsPerQuestion: 20, pointsPerQuestion: 100, useBank: false }
    };
};

/** How many approved questions each round of the bank has: { 1: n, 2: n, 3: n }. */
const useBankCounts = (on) => {
    const [counts, setCounts] = useState(null);
    const load = useCallback(() => api.get(`${arenaApi()}/questions`, { params: { status: 'approved', round: 1 } })
        .then((res) => setCounts(Object.fromEntries([1, 2, 3].map((k) => [k, res.data.counts?.[k]?.approved || 0])))).catch(() => setCounts(null)), []);
    useEffect(() => { if (on) load(); }, [on, load]);
    return [counts, load];
};

const fromCompetition = (c) => ({
    ...c,
    startDate: split(toLocalInput(c.startsAt))[0],
    startTime: split(toLocalInput(c.startsAt))[1],
    registrationOpensAt: toLocalInput(c.registrationOpensAt),
    registrationDeadline: toLocalInput(c.registrationDeadline),
    entry: c.entry || 'team',
    endsAt: toLocalInput(c.endsAt),
    quiz: { minutes: c.quiz?.minutes || 15, questions: c.quiz?.questions?.length ? c.quiz.questions.map((q) => ({ ...q, options: [...q.options, '', '', '', ''].slice(0, Math.max(4, q.options.length)) })) : [blankQuestion()] },
    hackathon: { problem: c.hackathon?.problem || '', criteria: c.hackathon?.criteria || '' },
    participationCertificates: c.participationCertificates !== false,
    entryFee: c.entryFee?.enabled ? { enabled: true, amount: c.entryFee.amount } : { enabled: false, amount: 100 },
    gameOptions: { clockMinutes: 10, turnSeconds: 30, tokensPerPlayer: 4, ...(c.gameOptions || {}) },
    prizes: [1, 2, 3].map((place) => c.prizes.find((p) => p.place === place) || { place, title: '', xp: 0, rewardPoints: 0 })
});

/**
 * Create or edit a competition. `locked` once the matches are drawn: the game
 * and the team format can no longer change. `uploadBanner(file)` resolves to
 * the uploaded image's address. `organizer` fills "Organized by" for a new one.
 * `hosted`: a college's own competition — for its students only, with teams
 * the college makes, so it counts teams, not colleges. `hostName`: that
 * college, when someone else (the platform admin) has the form open.
 * `arena`: Quiz Arena is offered among the games (the platform's new
 * competitions). Chosen, the form asks for its own settings in place and
 * saves through `onSaveArena(body, publish)`.
 */
export const CompetitionForm = ({ competition = null, locked = false, hosted = false, hostName = null, organizer = 'YATICORPX3', uploadBanner, onCancel, onSave, arena = false, onSaveArena = null }) => {
    const [f, setF] = useState(() => ({ ...(competition ? fromCompetition(competition) : blank(organizer)), interCollege: Boolean(competition?.interCollege) }));
    // A hosting college the platform admin lets open its competitions to other colleges (2026-12-23).
    const [canInter, setCanInter] = useState(false);
    useEffect(() => {
        if (!hosted || hostName) return undefined;
        let alive = true;
        api.get('/competitions/org/hosting').then((r) => { if (alive) setCanInter(Boolean(r.data.canHostInterCollege)); }).catch(() => {});
        return () => { alive = false; };
    }, [hosted, hostName]);
    const inter = hosted && f.interCollege;
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const pickBanner = (file) => {
        if (!file || !uploadBanner) return;
        setBusy('banner'); setError('');
        uploadBanner(file).then((url) => set({ bannerUrl: url })).catch((err) => setError(errorOf(err))).finally(() => setBusy(''));
    };
    const set = (patch) => setF((x) => ({ ...x, ...patch }));
    const setOpt = (k, v) => setF((x) => ({ ...x, gameOptions: { ...x.gameOptions, [k]: v } }));
    // A quiz's questions, and a hackathon's problem.
    const setQuiz = (patch) => setF((x) => ({ ...x, quiz: { ...x.quiz, ...patch } }));
    const setQuestion = (i, patch) => setF((x) => ({ ...x, quiz: { ...x.quiz, questions: x.quiz.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) } }));
    const setHack = (patch) => setF((x) => ({ ...x, hackathon: { ...x.hackathon, ...patch } }));
    const challenge = CHALLENGES.includes(f.game);
    const solo = challenge && f.entry === 'individual';

    const isArena = f.game === 'quizarena';
    const A = f.arena || blank(organizer).arena;
    const setA = (patch) => setF((x) => ({ ...x, arena: { ...(x.arena || blank(organizer).arena), ...patch } }));
    const [bankCounts, reloadBank] = useBankCounts(isArena);
    const [bankOpen, setBankOpen] = useState(false);
    const [bankUpdated, setBankUpdated] = useState(false);
    // The dates, checked as they are set (and again on submit).
    const bad = scheduleProblems({ registrationOpensAt: f.registrationOpensAt, registrationDeadline: f.registrationDeadline, startsAt: f.startDate ? `${f.startDate}T${f.startTime || '10:00'}` : '', endsAt: challenge ? f.endsAt : '', isNew: !competition });
    const submit = (open) => {
        const firstBad = Object.values(bad)[0];
        if (firstBad) { setError(firstBad); return; }
        if (isArena) {
            if (!A.useBank) { setError('Choose the question bank for the Quiz Arena questions.'); return; }
            setBusy(open ? 'open' : 'save'); setError('');
            const { startDate, startTime } = f;
            onSaveArena({
                title: f.name, organizedBy: f.organizedBy, description: f.description, instructions: f.rules, bannerUrl: f.bannerUrl,
                startsAt: startDate ? new Date(`${startDate}T${startTime || '10:00'}`).toISOString() : '',
                registrationDeadline: f.registrationDeadline ? new Date(f.registrationDeadline).toISOString() : '',
                registrationOpensAt: f.registrationOpensAt ? new Date(f.registrationOpensAt).toISOString() : '',
                maxParticipants: A.maxParticipants, playersPerCollege: A.playersPerCollege, counts: A.counts,
                secondsPerQuestion: A.secondsPerQuestion, pointsPerQuestion: A.pointsPerQuestion,
                prizes: f.prizes, participationXp: f.participationXp,
                certificates: { winners: f.certificates, participants: f.participationCertificates, designId: f.certificateDesignId || null },
                entryFee: f.entryFee,
                ...(hosted ? { interCollege: Boolean(f.interCollege) } : {})
            }, open).catch((err) => setError(errorOf(err))).finally(() => setBusy(''));
            return;
        }
        setBusy(open ? 'open' : 'save'); setError('');
        const { startDate, startTime, ...rest } = f;
        const body = {
            ...rest,
            startsAt: startDate ? new Date(`${startDate}T${startTime || '10:00'}`).toISOString() : '',
            registrationOpensAt: f.registrationOpensAt ? new Date(f.registrationOpensAt).toISOString() : null,
            registrationDeadline: f.registrationDeadline ? new Date(f.registrationDeadline).toISOString() : '',
            endsAt: challenge && f.endsAt ? new Date(f.endsAt).toISOString() : null,
            // Empty choices left out, the right one's place counted among those kept.
            quiz: f.game === 'quiz' ? {
                minutes: Number(f.quiz.minutes) || 15,
                questions: f.quiz.questions.map((q) => {
                    const kept = q.options.map((o, k) => [String(o).trim(), k]).filter(([o]) => o);
                    return { id: q.id, prompt: q.prompt, points: Number(q.points) || 1, options: kept.map(([o]) => o), answer: kept.findIndex(([, k]) => k === Number(q.answer)) };
                })
            } : undefined,
            hackathon: f.game === 'hackathon' ? f.hackathon : undefined,
            prizes: f.prizes.filter((p) => p.title || Number(p.xp) || Number(p.rewardPoints)),
            open
        };
        onSave(body).catch((err) => setError(errorOf(err))).finally(() => setBusy(''));
    };
    const brain = GAMES[f.game]?.brain ? GAMES[f.game] : null;
    const multi = f.game === 'ludo' || !!brain;

    // One popup that fits the screen: the title and the Save / Publish buttons
    // stay put and the form scrolls between them. It used to be as tall as the
    // form, running off the bottom of a phone, with the page scrolling behind.
    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm sm:p-6" onClick={onCancel}>
            <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); submit(false); }}
                className="flex max-h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[90dvh]" aria-labelledby="comp-form-title">
                <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
                    <h2 id="comp-form-title" className="font-bold text-slate-800">{competition ? 'Edit competition' : hosted && !f.interCollege ? 'New competition for your students' : 'New inter-college competition'}</h2>
                    <button type="button" onClick={onCancel} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"><X size={18} /></button>
                </div>
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="sm:col-span-2"><span className={LABEL}>Competition name</span>
                            <input required maxLength={140} value={f.name} onChange={(e) => set({ name: e.target.value })} className={INPUT} placeholder="e.g. Inter-College Chess Championship 2026" /></label>
                        <label><span className={LABEL}>Organized by</span>
                            <input maxLength={140} value={f.organizedBy} onChange={(e) => set({ organizedBy: e.target.value })} className={INPUT} /></label>
                        <div><span className={LABEL}>Competition type</span>
                            {hosted && !hostName && (canInter || f.interCollege) ? (
                                <select value={f.interCollege ? 'inter' : 'own'} onChange={(e) => set({ interCollege: e.target.value === 'inter' })} className={INPUT}>
                                    <option value="own">Your college only</option>
                                    <option value="inter">Inter-College</option>
                                </select>
                            ) : (
                                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700">{!hosted || inter ? 'Inter-College' : hostName ? `${hostName} only` : 'Your college only'}</p>
                            )}
                            {hosted && <span className="mt-1 block text-xs text-slate-500">{inter
                                ? (hostName ? `Other colleges register teams; ${hostName} approves them and makes its own teams.` : 'Other colleges register their teams and you approve them. You make your own teams from your students.')
                                : hostName ? `Only ${hostName}'s students see it. The college makes the teams from them.` : 'Only your students see it. You make the teams from them.'}</span>}</div>
                        {/* The games as small cards in a row; the chosen one opens a few
                            lines about it right under the cards. */}
                        <div className="sm:col-span-2"><span className={LABEL}>Game</span>
                            <div role="radiogroup" aria-label="Game" className={`grid grid-cols-3 gap-2 ${arena && !competition ? 'sm:grid-cols-4 md:grid-cols-7' : 'sm:grid-cols-3 md:grid-cols-6'}`}>
                                {/* The games and the challenges (quiz, hackathon); a competition made before a game was retired keeps it. */}
                                {[...Object.entries({ ...GAMES, ...(RETIRED_GAMES[f.game] ? { [f.game]: RETIRED_GAMES[f.game] } : {}) }), ...(arena && !competition ? [['quizarena', { label: 'Quiz Arena' }]] : [])].map(([id, g]) => (
                                    <button key={id} type="button" role="radio" aria-checked={f.game === id} disabled={locked} data-game-card={id}
                                        onClick={() => setF((x) => ({
                                            ...x, game: id, teamsPerMatch: id === 'ludo' ? 4 : 2, playersPerSide: 1,
                                            // Each brain game starts from its own question count and time.
                                            gameOptions: g.brain ? { ...x.gameOptions, questionCount: g.questions[2], questionSeconds: g.seconds[2] } : x.gameOptions,
                                            // A quiz or hackathon closes by itself: two hours, or two days, on.
                                            ...(CHALLENGES.includes(id) && !x.endsAt ? { endsAt: defaultEnd(id, x.startDate, x.startTime) } : {})
                                        }))}
                                        className={`relative flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${f.game === id ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                                        <GameIcon game={id} size={16} className="h-8 w-8 rounded-lg" />{g.label}
                                        {f.game === id && <span aria-hidden className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-indigo-500 bg-indigo-50" />}
                                    </button>
                                ))}
                            </div>
                            {/* The chosen game's note, as points. */}
                            <ul key={f.game} className="mt-2 space-y-1 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-slate-500 animate-fade-in" data-game-about={f.game}>
                                {notePoints(f.game === 'quizarena' ? ARENA_NOTE : (GAMES[f.game] || RETIRED_GAMES[f.game])?.note).map((line) => <li key={line} className="flex gap-2"><span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />{line}</li>)}
                            </ul>
                        </div>
                        {/* A quiz or a hackathon: college teams, or students on their own (each signs up themselves). */}
                        {challenge && (
                            <div className="sm:col-span-2"><span className={LABEL}>Who enters</span>
                                <div role="radiogroup" aria-label="Who enters" className="grid gap-2 sm:grid-cols-2">
                                    {[['team', hosted ? 'Teams of your students' : 'College teams', hosted ? 'You make the teams from your students.' : 'Each college\'s coordinator enters a team; you approve it.'],
                                        ['individual', 'Students on their own', hosted ? 'Your students sign up themselves.' : 'Any student signs up themselves, from the student app.']].map(([v, label, note]) => (
                                        <button key={v} type="button" role="radio" aria-checked={f.entry === v} onClick={() => set({ entry: v })} data-entry={v}
                                            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${f.entry === v ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                                            <span className="block text-sm font-bold text-slate-800">{label}</span>
                                            <span className="block text-xs text-slate-500">{note}</span>
                                        </button>
                                    ))}
                                </div></div>
                        )}
                        <label className="sm:col-span-2"><span className={LABEL}>Competition description <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span></span>
                            <textarea rows={2} maxLength={2000} value={f.description} onChange={(e) => set({ description: e.target.value })} className={INPUT} /></label>
                        <label><span className={LABEL}>Registration start <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span></span>
                            <DateTimeInput value={f.registrationOpensAt} onChange={(v) => set({ registrationOpensAt: v })} label="Registration start" min={competition ? undefined : today()} invalid={!!bad.registrationOpensAt} />
                            {bad.registrationOpensAt ? <span className="mt-1 block text-xs font-semibold text-rose-600" data-date-error>{bad.registrationOpensAt}</span> : <span className="mt-1 block text-xs text-slate-500">Empty: registration opens when you publish.</span>}</label>
                        <label><span className={LABEL}>Registration end</span>
                            <DateTimeInput required value={f.registrationDeadline} onChange={(v) => set({ registrationDeadline: v })} label="Registration end" min={(f.registrationOpensAt || '').slice(0, 10) || (competition ? undefined : today())} invalid={!!bad.registrationDeadline} />
                            {bad.registrationDeadline && <span className="mt-1 block text-xs font-semibold text-rose-600" data-date-error>{bad.registrationDeadline}</span>}</label>
                        <label><span className={LABEL}>{f.game === 'quiz' ? 'Quiz opens on' : 'Competition date'}</span>
                            <input type="date" required value={f.startDate} min={datesRelaxed() ? undefined : addDays((f.registrationDeadline || '').slice(0, 10), 1) || undefined} onChange={(e) => set({ startDate: e.target.value })} className={`${INPUT} ${bad.startsAt ? '!border-rose-400' : ''}`} />
                            {bad.startsAt && <span className="mt-1 block text-xs font-semibold text-rose-600" data-date-error>{bad.startsAt}</span>}</label>
                        <label><span className={LABEL}>Start time</span>
                            <TimeInput required value={f.startTime} onChange={(v) => set({ startTime: v })} label="Start time" /></label>
                        {challenge && (
                            <label className="sm:col-span-2"><span className={LABEL}>{f.game === 'quiz' ? 'Quiz closes' : 'Projects due by'}</span>
                                <input type="datetime-local" required value={f.endsAt} onChange={(e) => set({ endsAt: e.target.value })} className={INPUT} data-ends-at />
                                {bad.endsAt && <span className="mt-1 block text-xs font-semibold text-rose-600" data-date-error>{bad.endsAt}</span>}
                                <span className="mt-1 block text-xs text-slate-500">{f.game === 'quiz' ? 'Players can start any time before this; it is decided by itself when it closes.' : 'Teams can hand in and change their project until then. You mark the projects after.'}</span></label>
                        )}
                    </div>

                    <div>
                        <span className={LABEL}>Competition banner / image <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span></span>
                        {f.bannerUrl ? (
                            <div className="relative overflow-hidden rounded-xl border border-slate-200">
                                <img src={f.bannerUrl} alt="Banner" className="h-32 w-full object-cover" />
                                <button type="button" onClick={() => set({ bannerUrl: '' })} className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-rose-700 shadow"><Trash2 size={13} /> Remove</button>
                            </div>
                        ) : (
                            <label className={`flex min-h-20 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 text-sm font-semibold text-slate-500 hover:border-indigo-300 hover:text-indigo-700 ${uploadBanner ? '' : 'pointer-events-none opacity-50'}`}>
                                {busy === 'banner' ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />} Upload an image (wide works best)
                                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickBanner(e.target.files?.[0])} />
                            </label>
                        )}
                    </div>

                    {isArena && (
                        <>
                            <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
                                <legend className="px-1 text-sm font-bold text-slate-700">Students, rounds, timer and marks</legend>
                                {/* Eight equal boxes, four to a row, each label one line high so the boxes line up. */}
                                {[
                                    ['Seats (all colleges)', 'maxParticipants', 1, 100000],
                                    ['Students per college', 'playersPerCollege', 1, 500],
                                    ['Seconds per question', 'secondsPerQuestion', 5, 120],
                                    ['Points per correct', 'pointsPerQuestion', 1, 1000]
                                ].map(([label, key, min, max]) => (
                                    <label key={key} className="min-w-0"><span className={`${LABEL} truncate`} title={label}>{label}</span>
                                        <input type="number" min={min} max={max} value={A[key]} onChange={(e) => setA({ [key]: e.target.value })} className={INPUT} /></label>
                                ))}
                                {[1, 2, 3].map((r) => (
                                    <label key={r} className="min-w-0"><span className={`${LABEL} truncate`} title={`Round ${r} · ${ROUND_NAMES[r]} questions`}>R{r} · {ROUND_NAMES[r]}</span>
                                        <input type="number" min={0} max={50} value={A.counts[r]} onChange={(e) => setA({ counts: { ...A.counts, [r]: e.target.value } })} className={INPUT} /></label>
                                ))}
                                <div className="min-w-0"><span className={`${LABEL} truncate`}>Total</span>
                                    <p className={`${INPUT} truncate bg-slate-50 text-slate-600`} data-arena-total>{[1, 2, 3].reduce((n, r) => n + (Number(A.counts[r]) || 0), 0)} questions · {[1, 2, 3].reduce((n, r) => n + (Number(A.counts[r]) || 0), 0) * (Number(A.pointsPerQuestion) || 0)} pts</p></div>
                            </fieldset>

                            <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4" data-question-bank>
                                <legend className="px-1 text-sm font-bold text-slate-700">Questions</legend>
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800">
                                        <input type="radio" name="arena-questions" checked={!!A.useBank} onChange={() => setA({ useBank: true })} className="h-4 w-4 text-indigo-600" />
                                        Question bank (the questions already prepared and approved)
                                    </label>
                                    <span className="flex items-center gap-2">
                                    <button type="button" onClick={() => setBankOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"><Pencil size={13} /> Edit</button>
                                    <Link to={arenaPath(`/competitions/question-bank?counts=${[1, 2, 3].map((r) => Number(A.counts[r]) || 0).join(',')}`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"><Library size={13} /> Question bank</Link>
                                    </span>
                                </div>
                                {A.useBank && bankCounts && (
                                    <ul className="grid gap-2 sm:grid-cols-3">
                                        {[1, 2, 3].map((r) => {
                                            const need = Number(A.counts[r]) || 0;
                                            const ok = bankCounts[r] >= need;
                                            return (
                                                <li key={r} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                                                    {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                                                    <span><b>R{r}</b> {bankCounts[r]} approved · needs {need}</span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                {bankUpdated && <p className="text-xs font-bold text-emerald-600" role="status">Question bank updated</p>}
                                <p className="text-xs text-slate-500">On publishing, each round takes its questions from the approved ones. A round short of approved questions cannot be published: add and approve more with Edit.</p>
                            </fieldset>
                        </>
                    )}

                    {f.game === 'quiz' && (
                        <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4" data-quiz-editor>
                            <legend className="px-1 text-sm font-bold text-slate-700">Questions</legend>
                            <label className="block sm:w-1/2"><span className={LABEL}>Time for each player (minutes)</span>
                                <input type="number" min={1} max={180} value={f.quiz.minutes} onChange={(e) => setQuiz({ minutes: e.target.value })} className={INPUT} /></label>
                            {f.quiz.questions.map((q, i) => (
                                <div key={i} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3" data-question={i}>
                                    <div className="flex items-start gap-2">
                                        <label className="min-w-0 flex-1"><span className={LABEL}>Question {i + 1}</span>
                                            <textarea rows={2} maxLength={1000} required value={q.prompt} onChange={(e) => setQuestion(i, { prompt: e.target.value })} className={INPUT} /></label>
                                        <label className="w-20"><span className={LABEL}>Points</span>
                                            <input type="number" min={1} max={10} value={q.points} onChange={(e) => setQuestion(i, { points: e.target.value })} className={INPUT} /></label>
                                        {f.quiz.questions.length > 1 && <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => setQuiz({ questions: f.quiz.questions.filter((_, k) => k !== i) })} className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-600"><Trash2 size={16} /></button>}
                                    </div>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        {q.options.map((o, k) => (
                                            <div key={k} className="flex items-center gap-2">
                                                <button type="button" role="radio" aria-checked={Number(q.answer) === k} aria-label={`Choice ${k + 1} is right`} onClick={() => setQuestion(i, { answer: k })}
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${Number(q.answer) === k ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-emerald-400'}`}><Check size={15} /></button>
                                                <input value={o} maxLength={300} placeholder={`Choice ${k + 1}${k > 1 ? ' (optional)' : ''}`} onChange={(e) => setQuestion(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} className={INPUT} />
                                            </div>
                                        ))}
                                    </div>
                                    <p className="text-xs text-slate-500">Tick the right choice. Empty choices are left out.</p>
                                </div>
                            ))}
                            <button type="button" className={BTN2} onClick={() => setQuiz({ questions: [...f.quiz.questions, blankQuestion()] })}><Plus size={15} /> Add a question</button>
                        </fieldset>
                    )}
                    {f.game === 'hackathon' && (
                        <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4" data-hackathon-editor>
                            <legend className="px-1 text-sm font-bold text-slate-700">The challenge</legend>
                            <label className="block"><span className={LABEL}>Problem statement</span>
                                <textarea rows={5} maxLength={8000} required value={f.hackathon.problem} onChange={(e) => setHack({ problem: e.target.value })} className={INPUT} placeholder="What should the teams build? Who is it for, and what must it do?" />
                                <span className="mt-1 block text-xs text-slate-500">Shown to the teams when the hackathon starts.</span></label>
                            <label className="block"><span className={LABEL}>How projects are judged <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span></span>
                                <textarea rows={2} maxLength={2000} value={f.hackathon.criteria} onChange={(e) => setHack({ criteria: e.target.value })} className={INPUT} placeholder="e.g. Idea 30 · Working demo 40 · Code quality 30" /></label>
                        </fieldset>
                    )}

                    {!isArena && (
                    <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4 [&>label]:flex [&>label]:flex-col [&>label]:justify-end [&_input]:h-11 [&_select]:h-11">
                        <legend className="px-1 text-sm font-bold text-slate-700">{solo ? 'Entry limit' : 'Player / team limit'}</legend>
                        {/* Every box the same height, lined up along the bottom however long its label. */}
                        <label><span className={LABEL}>{solo ? 'Number of students allowed' : hosted ? 'Number of teams allowed' : 'Number of colleges allowed'}</span>
                            <input type="number" min={2} max={solo ? 5000 : 256} value={f.maxTeams} onChange={(e) => set({ maxTeams: e.target.value })} className={INPUT} /></label>
                        {!solo && (
                            <label><span className={LABEL}>Players per team</span>
                                <input type="number" min={1} max={10} disabled={locked} value={f.playersPerTeam} onChange={(e) => set({ playersPerTeam: e.target.value })} className={INPUT} /></label>
                        )}
                        {f.game === 'carrom' && (
                            <label><span className={LABEL}>At the board</span>
                                <select disabled={locked} value={f.playersPerSide} onChange={(e) => set({ playersPerSide: Number(e.target.value) })} className={INPUT}>
                                    <option value={1}>Singles (1)</option><option value={2}>Doubles (2)</option>
                                </select></label>
                        )}
                        {multi && (
                            <label><span className={LABEL}>Teams per match</span>
                                <select disabled={locked} value={f.teamsPerMatch} onChange={(e) => set({ teamsPerMatch: Number(e.target.value) })} className={INPUT}>
                                    <option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
                                </select></label>
                        )}
                        {f.game === 'chess' && (
                            <label><span className={LABEL}>Clock</span>
                                <input type="number" min={1} max={60} value={f.gameOptions.clockMinutes} onChange={(e) => setOpt('clockMinutes', e.target.value)} className={INPUT} /></label>
                        )}
                        {brain && (
                            <>
                                <label><span className={LABEL}>{f.game === 'codeclash' ? 'Challenges' : f.game === 'brainsprint' ? 'Puzzles' : 'Questions'}</span>
                                    <input type="number" min={brain.questions[0]} max={brain.questions[1]} value={f.gameOptions.questionCount ?? brain.questions[2]} onChange={(e) => setOpt('questionCount', e.target.value)} className={INPUT} /></label>
                                <label><span className={LABEL}>Seconds each</span>
                                    <input type="number" min={brain.seconds[0]} max={brain.seconds[1]} value={f.gameOptions.questionSeconds ?? brain.seconds[2]} onChange={(e) => setOpt('questionSeconds', e.target.value)} className={INPUT} /></label>
                            </>
                        )}
                        {['ludo', 'carrom', 'uno'].includes(f.game) && (
                            <label><span className={LABEL}>Seconds per turn</span>
                                <input type="number" min={10} max={120} value={f.gameOptions.turnSeconds} onChange={(e) => setOpt('turnSeconds', e.target.value)} className={INPUT} /></label>
                        )}
                        {f.game === 'ludo' && (
                            <label><span className={LABEL}>Tokens each</span>
                                <select value={f.gameOptions.tokensPerPlayer} onChange={(e) => setOpt('tokensPerPlayer', Number(e.target.value))} className={INPUT}>
                                    <option value={2}>2 (quick)</option><option value={3}>3</option><option value={4}>4 (classic)</option>
                                </select></label>
                        )}
                    </fieldset>
                    )}

                    <label className="block"><span className={LABEL}>{isArena ? 'Instructions for students' : 'Competition rules'}</span>
                        <textarea rows={4} maxLength={isArena ? 3000 : 5000} value={f.rules} onChange={(e) => set({ rules: e.target.value })} className={INPUT} placeholder={isArena ? 'Anything students should know, on top of the standard Quiz Arena rules…' : 'Fair play, timing, what happens if a player does not join…'} /></label>

                    {!isArena && (<>
                    <label className="block"><span className={LABEL}>Prize details</span>
                        <textarea rows={2} maxLength={600} value={f.prizeDetails} onChange={(e) => set({ prizeDetails: e.target.value })} className={INPUT} placeholder="e.g. Winner: trophy and ₹5,000 · Runner-up: medals" /></label>

                    </>)}

                    <EntryFeeField value={f.entryFee} onChange={(entryFee) => set({ entryFee })} locked={!!competition?.feeLocked} />

                    <RewardsFields team={!isArena} value={{ prizes: f.prizes, participationXp: f.participationXp, winnersCert: f.certificates, participantsCert: f.participationCertificates, designId: f.certificateDesignId }}
                        onChange={(p) => set({ ...('prizes' in p && { prizes: p.prizes }), ...('participationXp' in p && { participationXp: p.participationXp }), ...('winnersCert' in p && { certificates: p.winnersCert }), ...('participantsCert' in p && { participationCertificates: p.participantsCert }), ...('designId' in p && { certificateDesignId: p.designId }) })} />

                    {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
                </div>
                {bankOpen && <QuestionBankDialog counts={A.counts} onClose={(changed) => { setBankOpen(false); if (changed) { setBankUpdated(true); reloadBank(); } }} />}
                <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
                    <button type="button" onClick={onCancel} className={BTN2}>Cancel</button>
                    <button type="submit" disabled={!!busy} className={BTN2}>{busy === 'save' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {competition ? 'Save changes' : 'Save Draft'}</button>
                    {!competition && (
                        <button type="button" disabled={!!busy} onClick={() => submit(true)} className={BTN}>{busy === 'open' ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />} Publish Competition</button>
                    )}
                </div>
            </form>
        </div>
    );
};
