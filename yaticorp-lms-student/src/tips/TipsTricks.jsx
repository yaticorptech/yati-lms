/**
 * Tips & Tricks (2026-12-07, the user: "tips and tricks about everything — AI tools and AI apps with a link to each,
 * keyboard shortcuts — make it productive and useful"). Three tabs (?tab=ai | shortcuts | tips): AI tools by what they
 * are for, each opening its own site; keyboard shortcuts for Windows or Mac (the student's computer is guessed, and
 * can be switched); and short tips — using AI well, studying, getting things done, searching, careers, staying safe —
 * with prompts and searches to copy. One search box looks through all three. A tip of the day heads the page.
 * More tabs (2026-12-07, "add more features here, useful and informative"): Prompts (ready AI prompts to fill in and
 * copy) and Saved (a star on any tool, tip or prompt keeps it there; kept on
 * this device only). Facts (2026-12-07): a did-you-know fact in the hero, with Surprise me (the Facts tab was taken out the same day; saved facts still show in Saved). A Templates tab and an AI words glossary were tried and taken out the same day (the user: not needed).
 * The content is in tipsData.js; nothing is fetched.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lightbulb, Search, Sparkles, Keyboard, BookOpenCheck, ExternalLink, Copy, Check, X, MessageSquareText, Star, Shuffle, Zap, ChevronDown, Monitor, Apple, MousePointerClick, Globe, FileText, Table2, Code2, Presentation, Video } from 'lucide-react';
import { AI_GROUPS, SHORTCUT_GROUPS, TIP_GROUPS, ALL_TIPS, PROMPT_GROUPS, FACT_GROUPS, AI_LINKS, AI_PICKS, HACK_GROUPS, ALL_HACKS } from './tipsData';

const TABS = [
    { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
    { id: 'ai', label: 'AI tools', icon: Sparkles },
    { id: 'tips', label: 'Tips', icon: BookOpenCheck },
    { id: 'hacks', label: 'Hacks', icon: Zap },
    { id: 'prompts', label: 'Prompts', icon: MessageSquareText },
    { id: 'saved', label: 'Saved', icon: Star }
];
// What can be saved, by key: 'tool:<name>', 'tip:<title>', 'prompt:<title>', 'fact:<text>', 'hack:<title>'.
const FACTS = FACT_GROUPS.flatMap((g) => g.facts.map((text) => ({ text, group: g.title, emoji: g.emoji })));
const TOOLS = AI_GROUPS.flatMap((g) => g.tools);
const PROMPTS = PROMPT_GROUPS.flatMap((g) => g.prompts.map((x) => ({ ...x, group: g.title })));
const SAVED_KEY = 'yati-tips-saved';
const readSaved = () => { try { const v = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
/** The student's saved items, kept on this device. */
const useSaved = () => {
    const [saved, setSaved] = useState(readSaved);
    const toggle = useCallback((key) => setSaved((list) => {
        const next = list.includes(key) ? list.filter((k) => k !== key) : [key, ...list];
        try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* private window: this visit only */ }
        return next;
    }), []);
    return [saved, toggle];
};
/** Slides a sideways-scrolling strip so its selected item (and a bit of its neighbours) is in view. */
function useCenterSelected(dep) {
    const ref = useRef(null);
    useEffect(() => {
        const bar = ref.current;
        const btn = bar?.querySelector('[aria-selected="true"]');
        if (!bar || !btn || bar.scrollWidth <= bar.clientWidth) return;
        const left = btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2;
        bar.scrollTo({ left: Math.max(0, Math.min(left, bar.scrollWidth - bar.clientWidth)), behavior: 'smooth' });
    }, [dep]);
    return ref;
}

const STRIP = 'relative flex gap-2 overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

function SaveButton({ id, label, saved, toggle }) {
    const on = saved.includes(id);
    return (
        <button type="button" onClick={() => toggle(id)} aria-pressed={on} aria-label={on ? `Remove ${label} from Saved` : `Save ${label}`} title={on ? 'Saved' : 'Save'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${on ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:bg-slate-100 hover:text-slate-500'}`}>
            <Star size={18} fill={on ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
    );
}
const FREE_LOOK = { Free: 'bg-emerald-50 text-emerald-700 ring-emerald-200', 'Free plan': 'bg-sky-50 text-sky-700 ring-sky-200', Paid: 'bg-amber-50 text-amber-700 ring-amber-200' };
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
const has = (q, ...texts) => !q || texts.some((t) => String(t || '').toLowerCase().includes(q));
// The same tip all day, a new one tomorrow.

function CopyButton({ text, label = 'Copy', className = 'rounded-lg px-2 py-1 text-xs font-bold text-indigo-600 hover:bg-indigo-50' }) {
    const [done, setDone] = useState(false);
    const copy = () => {
        navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {});
    };
    return (
        <button type="button" onClick={copy} className={`inline-flex shrink-0 items-center gap-1 ${className}`} aria-label={`${label}: ${text}`}>
            {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : label}
        </button>
    );
}

/** Something to copy and use: an AI prompt or a search. */

/**
 * Tools whose web link can carry the prompt, so it is already in their box on arrival.
 * `sends`: the tool runs it at once, so a prompt still holding [blanks] is only copied for those.
 * Every other tool cannot be filled from outside: the prompt is copied and the student pastes it.
 */
const PREFILL = {
    Claude: { url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`, sends: false },
    ChatGPT: { url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`, sends: true },
    Perplexity: { url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`, sends: true },
    'Google Search': { url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`, sends: true }
};
const hasBlanks = (q) => /\[[^\]]+\]|…/.test(q);
const pasteKeys = () => (isMac() ? '⌘ + V' : 'Ctrl + V');

/** Which AI tools to use it in, best first. Opens the tool with the prompt filled in where the tool allows it, and copies it always. */
const UseIn = ({ title, text, career = false }) => {
    const [note, setNote] = useState('');
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const tools = (AI_PICKS[title] || []).filter((n) => AI_LINKS[n]);
    if (!tools.length) return null;
    const plan = (n) => {
        const pf = text && PREFILL[n];
        return pf && !(pf.sends && hasBlanks(text)) ? pf.url(text) : null;
    };
    const go = (n) => {
        if (text) navigator.clipboard?.writeText(text).catch(() => {});
        const filled = !!plan(n);
        setNote(!text ? '' : filled ? `Opening ${n} with your prompt filled in.` : `Prompt copied. In ${n}, click the message box and press ${pasteKeys()} (or long-press → Paste).`);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setNote(''), 7000);
    };
    return (
        <div className="mt-3" data-use-in>
            <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500">Use in:</span>
                {tools.map((n, i) => (
                    <a key={n} href={plan(n) || AI_LINKS[n]} target="_blank" rel="noopener noreferrer" onClick={() => go(n)}
                        className={career
                            // Career Path's buttons: primary brand blue, then secondary white with a hairline border (2026-12-29).
                            ? `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${i === 0 ? 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 hover:shadow-md' : 'border border-line-300 bg-surface text-ink-700 hover:border-slate-400 hover:bg-surface-50'}`
                            : `inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 transition ${i === 0 ? 'bg-indigo-600 text-white ring-indigo-600 hover:bg-indigo-700' : 'bg-white text-indigo-700 ring-indigo-200 hover:bg-indigo-50'}`}>
                        {n}{i === 0 && <span className={`font-semibold ${career ? 'text-brand-100' : 'text-indigo-100'}`}>· best</span>} <ExternalLink size={11} aria-hidden="true" />
                    </a>
                ))}
            </div>
            {note && <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200" role="status"><Check size={14} className="mt-px shrink-0" aria-hidden="true" />{note}</p>}
        </div>
    );
};

/**
 * Each shortcut card's colour and icon (2026-12-29, "for this card also add better design"). Written out in full:
 * Tailwind keeps only class names it can read in the source.
 */
const SHORTCUT_LOOK = {
    everyday: { Icon: MousePointerClick, chip: 'from-amber-400 to-orange-500 shadow-amber-500/30', band: 'from-amber-50', row: 'hover:bg-amber-50 hover:ring-amber-200' },
    system: { Icon: Monitor, chip: 'from-sky-400 to-blue-600 shadow-sky-500/30', band: 'from-sky-50', row: 'hover:bg-sky-50 hover:ring-sky-200' },
    browser: { Icon: Globe, chip: 'from-emerald-400 to-teal-600 shadow-emerald-500/30', band: 'from-emerald-50', row: 'hover:bg-emerald-50 hover:ring-emerald-200' },
    docs: { Icon: FileText, chip: 'from-indigo-400 to-indigo-600 shadow-indigo-500/30', band: 'from-indigo-50', row: 'hover:bg-indigo-50 hover:ring-indigo-200' },
    sheets: { Icon: Table2, chip: 'from-green-400 to-green-600 shadow-green-500/30', band: 'from-green-50', row: 'hover:bg-green-50 hover:ring-green-200' },
    code: { Icon: Code2, chip: 'from-violet-400 to-purple-600 shadow-violet-500/30', band: 'from-violet-50', row: 'hover:bg-violet-50 hover:ring-violet-200' },
    slides: { Icon: Presentation, chip: 'from-orange-400 to-red-500 shadow-orange-500/30', band: 'from-orange-50', row: 'hover:bg-orange-50 hover:ring-orange-200' },
    meet: { Icon: Video, chip: 'from-rose-400 to-pink-600 shadow-rose-500/30', band: 'from-rose-50', row: 'hover:bg-rose-50 hover:ring-rose-200' }
};
const SHORTCUT_PLAIN = { Icon: Keyboard, chip: 'from-slate-400 to-slate-600 shadow-slate-500/30', band: 'from-slate-50', row: 'hover:bg-slate-100 hover:ring-slate-200' };

/**
 * A shortcut's keys, each in its own key cap. A key written with a note in brackets ("N (in Finder)") shows the key
 * and the note in small grey words after the keys; words that are an instruction, not a key ("Press Fn twice"), show
 * as plain words, not a cap (2026-12-29).
 */
const splitKey = (k) => {
    const m = k.match(/^(.*?)\s*\((.+)\)$/);
    const key = (m ? m[1] : k).trim();
    // Words, not a key: three or more words with no "/" between them ("Press Fn twice", "Type the number").
    return { key, note: m ? m[2] : '', words: !key.includes('/') && key.split(/\s+/).length > 2 };
};
const Keys = ({ combo, align = 'justify-end' }) => {
    // A note in brackets that itself has keys ("⌘ + M (PowerPoint: ⌘ + Shift + N)") belongs to the whole combo.
    const whole = combo.match(/^(.*?)\s*\(([^()]*\+[^()]*)\)$/);
    const parts = (whole ? whole[1] : combo).split(' + ').map(splitKey);
    const notes = [...parts.map((p) => p.note), whole ? whole[2] : ''].filter(Boolean);
    return (
        <span className={`flex flex-wrap items-center gap-1 ${align}`}>
            {parts.map((p, i) => (
                <span key={i} className="flex items-center gap-1">
                    {i > 0 && <span className="text-xs font-bold text-slate-400">+</span>}
                    {p.words
                        ? <span className="text-xs font-semibold text-slate-700">{p.key}</span>
                        : <kbd className="min-w-[1.75rem] rounded-lg border border-slate-200 border-b-[3px] border-b-slate-300 bg-gradient-to-b from-white to-slate-50 px-2 py-0.5 text-center font-sans text-xs font-bold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.08)]">{p.key}</kbd>}
                </span>
            ))}
            {notes.length > 0 && <span className="text-[11px] italic text-slate-400">{notes.join(', ')}</span>}
        </span>
    );
};

// The AI tool card (2026-12-29, "make it attractive … dont use different different colors", then "minimal"): one
// colour, indigo; no logo or letter tile; the tip as a quiet line, and a light Open button at the card's foot so the
// buttons line up along a row.
function ToolCard({ t, saved, toggle }) {
    return (
        <article className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition duration-300 hover:border-indigo-200 hover:shadow-[0_12px_32px_-16px_rgba(79,70,229,0.3)]">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold tracking-tight text-slate-900">{t.name}</h3>
                    <p className="mt-0.5 text-xs font-medium text-indigo-600">{t.free}</p>
                </div>
                <SaveButton id={`tool:${t.name}`} label={t.name} saved={saved} toggle={toggle} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{t.use}</p>
            <p className="mt-3 border-l-2 border-indigo-200 pl-3 text-[13px] leading-relaxed text-slate-500">{t.tip}</p>
            <div className="mt-auto pt-5">
                <a href={t.url} target="_blank" rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-600 hover:text-white">
                    Open {t.name}<ExternalLink size={14} aria-hidden="true" />
                </a>
            </div>
        </article>
    );
}
// The tip card, in the AI tool card's minimal look (2026-12-29, "make the tips cards better look"): white, one colour
// (indigo), the "try it" prompt in a soft box, and its "Use in" buttons at the card's foot.
function TipCard({ t, saved, toggle }) {
    return (
        <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition duration-300 hover:border-indigo-200 hover:shadow-[0_12px_32px_-16px_rgba(79,70,229,0.3)]">
            <div className="flex items-start gap-3">
                <h3 className="min-w-0 flex-1 text-base font-bold leading-snug tracking-tight text-slate-900">{t.title}</h3>
                <SaveButton id={`tip:${t.title}`} label={t.title} saved={saved} toggle={toggle} />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.body}</p>
            {t.try && (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-indigo-50/50 p-3 ring-1 ring-indigo-100">
                    <p className="min-w-0 flex-1 break-words text-[13px] leading-relaxed text-slate-700">{t.try}</p>
                    <CopyButton text={t.try} />
                </div>
            )}
            <div className="mt-auto">
                <UseIn title={t.title} text={t.try} />
            </div>
        </article>
    );
}
// The prompt card, in Career Path's theme (2026-12-29, "copy the theme from careerpath for this"): its Card (hairline
// border, soft blue shadow, lift on hover), its tinted icon chip, a recessed box for the prompt with the [blanks]
// picked out in brand blue, and its primary / secondary buttons.
const withBlanks = (text) => String(text).split(/(\[[^\]]+\])/).map((part, i) => (/^\[[^\]]+\]$/.test(part)
    ? <span key={i} className="rounded-md bg-brand-50 px-1.5 py-px font-semibold text-brand-700 ring-1 ring-inset ring-brand-100">{part.slice(1, -1)}</span>
    : part));
function PromptCard({ p, saved, toggle }) {
    return (
        <article className="flex flex-col rounded-2xl border border-line-200/80 bg-surface p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-300 hover:shadow-card-hover">
            <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-link ring-1 ring-inset ring-brand-100" aria-hidden="true">
                    <MessageSquareText className="h-[1.15rem] w-[1.15rem]" strokeWidth={2.2} />
                </span>
                <h3 className="min-w-0 flex-1 self-center font-semibold leading-snug tracking-tight text-ink-900">{p.title}</h3>
                <SaveButton id={`prompt:${p.title}`} label={p.title} saved={saved} toggle={toggle} />
            </div>
            <div className="mt-4 rounded-xl bg-surface-50 p-4 ring-1 ring-inset ring-line-200">
                <p className="break-words text-sm leading-7 text-ink-700">{withBlanks(p.text)}</p>
                <div className="mt-3 flex justify-end">
                    <CopyButton text={p.text} className="rounded-lg border border-line-300 bg-surface px-3 py-1.5 text-xs font-semibold text-ink-700 transition-all duration-150 hover:border-slate-400 hover:bg-surface-50 active:scale-[0.97]" />
                </div>
            </div>
            <div className="mt-auto">
                <UseIn title={p.title} text={p.text} career />
            </div>
        </article>
    );
}
function AiTools({ q, group, setGroup, saved, toggle }) {
    const stripRef = useCenterSelected(group);
    const groups = AI_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => has(q, t.name, t.use, t.tip, g.title)) }))
        .filter((g) => g.tools.length && (q || group === 'all' || g.id === group));
    return (
        <div className="space-y-6">
            {!q && (
                <div ref={stripRef} className={STRIP} role="tablist" aria-label="Kinds of AI tools">
                    {[{ id: 'all', title: 'All' }, ...AI_GROUPS].map((g) => (
                        <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)}
                            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${group === g.id ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
                            {g.title}
                        </button>
                    ))}
                </div>
            )}
            {groups.map((g) => (
                <section key={g.id}>
                    <h2 className="text-lg font-extrabold text-slate-900">{g.title}</h2>
                    <p className="mb-3 text-sm text-slate-500">{g.note}</p>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {g.tools.map((t) => <ToolCard key={t.name} t={t} saved={saved} toggle={toggle} />)}
                    </div>
                </section>
            ))}
            {!groups.length && <Nothing />}
            <p className="text-xs text-slate-400">These links open each tool&apos;s own website. Plans and prices are set by each company and can change. Check your college&apos;s rules on using AI for assignments.</p>
        </div>
    );
}

const OS_KEY = 'yati-tips-os';
const readOs = () => { try { const v = localStorage.getItem(OS_KEY); return v === 'mac' || v === 'win' ? v : null; } catch { return null; } };

/** First visit to the shortcuts: which computer do you use? (asked once on this device; the dropdown changes it later). */
function OsQuestion({ onPick }) {
    const guess = isMac() ? 'mac' : 'win';
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onPick(guess); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [guess, onPick]);
    const choices = [['win', 'Windows', Monitor, 'Laptops and PCs from Dell, HP, Lenovo, Asus, Acer…'], ['mac', 'Mac', Apple, 'MacBook, iMac or Mac mini']];
    return (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-labelledby="os-q" data-os-question>
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl motion-safe:animate-[panel-in_.25s_ease-out]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600"><Keyboard size={24} aria-hidden="true" /></span>
                <h2 id="os-q" className="mt-4 text-xl font-extrabold text-slate-900">Which computer do you use?</h2>
                <p className="mt-1 text-sm text-slate-500">We will show the keyboard shortcuts for it. You can change this any time.</p>
                <div className="mt-5 grid gap-3">
                    {choices.map(([id, label, Icon, hint]) => (
                        <button key={id} type="button" onClick={() => onPick(id)} data-os={id}
                            className="flex items-center gap-3 rounded-2xl border-2 border-slate-200 p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 focus-visible:border-indigo-500 focus-visible:outline-none">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Icon size={20} aria-hidden="true" /></span>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2 font-bold text-slate-900">{label}{guess === id && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Looks like this one</span>}</span>
                                <span className="block text-xs text-slate-500">{hint}</span>
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

function Shortcuts({ q }) {
    const [os, setOs] = useState(readOs);
    const pick = useCallback((v) => { setOs(v); try { localStorage.setItem(OS_KEY, v); } catch { /* private mode */ } }, []);
    const mac = (os || (isMac() ? 'mac' : 'win')) === 'mac';
    const groups = SHORTCUT_GROUPS.map((g) => ({ ...g, keys: g.keys.filter(([what, win, m]) => has(q, what, win, m, g.title)) })).filter((g) => g.keys.length);
    return (
        <div className="space-y-4">
            {!os && <OsQuestion onPick={pick} />}
            <label className="flex items-center gap-3">
                <span className="text-sm font-semibold text-slate-600">My computer:</span>
                <span className="relative">
                    <select value={mac ? 'mac' : 'win'} onChange={(e) => pick(e.target.value)} data-os-select
                        className="appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-3.5 pr-9 text-sm font-bold text-slate-800 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
                        <option value="win">Windows</option>
                        <option value="mac">Mac</option>
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                </span>
            </label>
            <div className="grid gap-4 lg:grid-cols-2">
                {groups.map((g) => {
                    const look = SHORTCUT_LOOK[g.id] || SHORTCUT_PLAIN;
                    return (
                        <section key={g.id} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
                            {/* A soft band of the card's colour behind its heading. */}
                            <span className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${look.band} to-transparent`} aria-hidden="true" />
                            <div className="relative flex items-center gap-3">
                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${look.chip}`} aria-hidden="true"><look.Icon size={18} /></span>
                                <h2 className="min-w-0 flex-1 font-extrabold text-slate-900">{g.title}</h2>
                            </div>
                            {/* Each shortcut a small tile (2026-12-29, "redesign it with better design"): the action, its keys under it. */}
                            <ul className="relative mt-3 grid gap-2 sm:grid-cols-2">
                                {g.keys.map(([what, win, m]) => {
                                    const combo = mac ? m : win;
                                    return (
                                        <li key={what} className={`flex flex-col justify-between gap-2 rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-100 transition-colors ${look.row}`}>
                                            <span className="text-sm font-semibold leading-snug text-slate-800">{what}</span>
                                            {combo === '—' ? <span className="text-xs italic text-slate-400">No shortcut on this computer</span> : <Keys combo={combo} align="justify-start" />}
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    );
                })}
            </div>
            {!groups.length && <Nothing />}
            <p className="text-xs text-slate-400">Tip: learn two new shortcuts a week and use them until they become a habit.</p>
        </div>
    );
}

function Tips({ q, saved, toggle }) {
    const groups = TIP_GROUPS.map((g) => ({ ...g, tips: g.tips.filter((t) => has(q, t.title, t.body, t.try, g.title)) })).filter((g) => g.tips.length);
    return (
        <div className="space-y-6">
            {groups.map((g) => (
                <section key={g.id}>
                    <h2 className="mb-3 text-lg font-extrabold text-slate-900">{g.title}</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {g.tips.map((t) => <TipCard key={t.title} t={t} saved={saved} toggle={toggle} />)}
                    </div>
                </section>
            ))}
            {!groups.length && <Nothing />}
        </div>
    );
}

const promptHit = (q, p) => has(q, p.title, p.text, p.group);
const factHit = (q, f) => has(q, f.text, f.group);

function FactCard({ f, saved, toggle }) {
    return (
        <article className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-2xl leading-none" aria-hidden="true">{f.emoji}</span>
            <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{f.group}</p>
                <p className="mt-1 text-sm text-slate-700">{f.text}</p>
            </div>
            <SaveButton id={`fact:${f.text}`} label="this fact" saved={saved} toggle={toggle} />
        </article>
    );
}

/** AI tools that turn in the hero, one at a time: what each is for, and a link to open it. */
const SPOTLIGHT = ['ChatGPT', 'Gemini', 'Claude', 'NotebookLM', 'Perplexity', 'Canva', 'Gamma', 'Grammarly', 'QuillBot', 'GitHub Copilot', 'Otter.ai', 'CapCut', 'Wolfram Alpha', 'Ideogram', 'Interview Warmup']
    .map((n) => TOOLS.find((t) => t.name === n)).filter(Boolean);
/** A tool's logo: its site icon, saved in the app under public/tips/ai-logos (2026-12-23: no call to Google's icon
 * service, so nothing about the student leaves the app), or its first letter if that will not load. */
function ToolLogo({ t }) {
    const [broken, setBroken] = useState(false);
    const host = (() => { try { return new URL(t.url).hostname; } catch { return ''; } })();
    if (broken || !host) return <span className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 text-xl font-black text-white">{t.name[0]}</span>;
    return <img src={`/tips/ai-logos/${host}.png`} alt="" loading="lazy" draggable="false" className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl object-contain" onError={() => setBroken(true)} />;
}

/** AI tool logos gliding past in a loop, each bobbing gently; pointing at one stops the row and shows its name. */
function ToolSpotlight() {
    const row = [...SPOTLIGHT, ...SPOTLIGHT];
    return (
        <div className="mt-5 lg:max-w-xl" data-tool-spotlight>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-200">
                <Sparkles size={13} className="text-amber-300 motion-safe:animate-pulse" aria-hidden="true" /> AI tools to try
            </p>
            <div className="group/row relative -mx-1 overflow-hidden px-1 pb-2 pt-3 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] sm:pb-7">
                <div className="flex w-max gap-3 pr-3 sm:gap-4 sm:pr-4 motion-safe:animate-[tips-marquee_45s_linear_infinite] group-hover/row:[animation-play-state:paused] group-focus-within/row:[animation-play-state:paused]">
                    {row.map((t, k) => (
                        <a key={`${t.name}-${k}`} href={t.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${t.name}`} tabIndex={k < SPOTLIGHT.length ? 0 : -1} aria-hidden={k >= SPOTLIGHT.length || undefined}
                            className="group/logo relative shrink-0 outline-none">
                            <span className="block motion-safe:animate-[tips-bob_3.6s_ease-in-out_infinite]" style={{ animationDelay: `${-(k % 6) * 0.6}s` }}>
                                <span className="block rounded-2xl p-1 ring-1 ring-white/10 transition duration-300 group-hover/logo:-translate-y-1 group-hover/logo:scale-110 group-hover/logo:ring-2 group-hover/logo:ring-amber-300/80 group-hover/logo:shadow-[0_0_24px_4px_rgba(252,211,77,0.35)] group-focus-visible/logo:ring-2 group-focus-visible/logo:ring-amber-300">
                                    <span className="block drop-shadow-[0_6px_12px_rgba(10,6,50,0.5)]"><ToolLogo t={t} /></span>
                                </span>
                            </span>
                            <span className="pointer-events-none absolute left-1/2 top-full mt-1.5 hidden -translate-x-1/2 sm:block whitespace-nowrap rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-800 opacity-0 shadow-md transition duration-200 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100">{t.name}</span>
                        </a>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** Did you know (hero): a random fact, with Surprise me for another. */
function DidYouKnow() {
    const [pick, setPick] = useState(() => Math.floor(Math.random() * FACTS.length));
    const surprise = () => setPick((n) => { let k = n; while (FACTS.length > 1 && k === n) k = Math.floor(Math.random() * FACTS.length); return k; });
    const shown = FACTS[pick];
    if (!shown) return null;
    return (
        <div
            className="relative w-full overflow-hidden rounded-2xl bg-white/[0.08] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] ring-1 ring-white/15 backdrop-blur-md sm:p-5 lg:w-[32rem]" data-fact-surprise>
            {/* Gold top line with a bright streak running along it. */}
            <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" aria-hidden="true">
                <span className="absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-transparent via-amber-200 to-transparent shadow-[0_0_10px_2px_rgba(252,211,77,0.7)] motion-safe:animate-[sheen-sweep_2.8s_ease-in-out_infinite]" />
            </span>
            <div className="flex items-center justify-between gap-3">
                <p className="flex min-w-0 items-start gap-1.5 text-[11px] font-extrabold uppercase leading-4 tracking-wider text-indigo-100">
                    <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300 shadow-[0_0_8px_2px_rgba(252,211,77,0.6)]" aria-hidden="true" />
                    <span className="min-w-0">Did you know? <span className="text-white/40">·</span> <span className="whitespace-nowrap text-amber-200">{shown.group}</span></span>
                </p>
                <button type="button" onClick={surprise} aria-label="Surprise me" title="Surprise me" className="group inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white p-2 sm:px-3.5 sm:py-1.5 text-xs font-extrabold text-indigo-700 shadow-sm transition hover:bg-amber-50 hover:shadow-md active:scale-95">
                    <Shuffle size={14} className="transition-transform duration-300 group-hover:rotate-180" aria-hidden="true" /> <span className="hidden sm:inline">Surprise me</span>
                </button>
            </div>
            <div key={pick} className="mt-3.5 flex items-start gap-3.5 motion-safe:animate-[panel-in_.35s_ease-out]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-white to-indigo-50 text-[22px] sm:h-12 sm:w-12 sm:rounded-2xl sm:text-[26px] shadow-lg shadow-indigo-950/30" aria-hidden="true">{shown.emoji}</span>
                <p className="pt-0.5 text-base font-bold leading-relaxed text-white sm:text-[17px]">{shown.text}</p>
            </div>
        </div>
    );
}

const hackHit = (q, h) => has(q, h.title, h.body, h.group);
const HACK_TINT = {
    study: 'from-sky-100 to-indigo-100', time: 'from-amber-100 to-orange-100', exams: 'from-rose-100 to-pink-100', money: 'from-emerald-100 to-lime-100',
    health: 'from-teal-100 to-cyan-100', food: 'from-orange-100 to-yellow-100', room: 'from-violet-100 to-fuchsia-100', travel: 'from-blue-100 to-sky-100',
    gadgets: 'from-slate-100 to-indigo-100', social: 'from-pink-100 to-rose-100', safety: 'from-red-100 to-orange-100', mind: 'from-purple-100 to-indigo-100',
    career: 'from-indigo-100 to-blue-100', online: 'from-cyan-100 to-sky-100', habits: 'from-lime-100 to-emerald-100'
};
const groupIdOf = (title) => HACK_GROUPS.find((g) => g.title === title)?.id;

function HackCard({ h, saved, toggle }) {
    return (
        <article className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${HACK_TINT[groupIdOf(h.group)] || 'from-slate-100 to-slate-200'} text-xl`} aria-hidden="true">{h.emoji}</span>
            <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 font-bold leading-snug text-slate-900">{h.title}</h3>
                    <SaveButton id={`hack:${h.title}`} label={h.title} saved={saved} toggle={toggle} />
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{h.body}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{h.group}</span>
                    {h.today && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200"><Zap size={11} aria-hidden="true" />Try today</span>}
                </div>
            </div>
        </article>
    );
}

/** Hacks: a hack of the day (another one on Shuffle), topics to choose, and every hack in them. */
function Hacks({ q, saved, toggle }) {
    const [topic, setTopic] = useState('all');
    const stripRef = useCenterSelected(topic);
    const [pick, setPick] = useState(() => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) % ALL_HACKS.length; });
    const shuffle = () => setPick((n) => { let k = n; while (ALL_HACKS.length > 1 && k === n) k = Math.floor(Math.random() * ALL_HACKS.length); return k; });
    const day = ALL_HACKS[pick];
    const list = ALL_HACKS.filter((h) => hackHit(q, h) && (q || topic === 'all' || groupIdOf(h.group) === topic));
    const todayCount = list.filter((h) => h.today).length;
    return (
        <div className="space-y-5">
            {!q && day && (
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 p-5 text-white shadow-lg shadow-teal-500/20" data-hack-of-day>
                    <span className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/15 blur-2xl" aria-hidden="true" />
                    <div className="relative flex items-start justify-between gap-3">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-50"><Zap size={13} aria-hidden="true" /> Hack of the day · {day.group}</p>
                        <button type="button" onClick={shuffle} aria-label="Another hack" title="Another hack"
                            className="group inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white p-2 text-xs font-extrabold text-teal-700 shadow-sm transition hover:bg-emerald-50 active:scale-95 sm:px-3.5 sm:py-1.5">
                            <Shuffle size={14} className="transition-transform duration-300 group-hover:rotate-180" aria-hidden="true" /> <span className="hidden sm:inline">Another</span>
                        </button>
                    </div>
                    <div key={pick} className="relative mt-3 flex items-start gap-3.5 motion-safe:animate-[panel-in_.35s_ease-out]">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-md" aria-hidden="true">{day.emoji}</span>
                        <div className="min-w-0">
                            <p className="text-lg font-extrabold leading-snug">{day.title}</p>
                            <p className="mt-1 text-sm leading-relaxed text-emerald-50">{day.body}</p>
                        </div>
                        <span className="ml-auto shrink-0"><SaveButton id={`hack:${day.title}`} label={day.title} saved={saved} toggle={toggle} /></span>
                    </div>
                </div>
            )}
            {!q && (
                <div ref={stripRef} className={STRIP} role="tablist" aria-label="Hack topics">
                    {[{ id: 'all', title: 'All', emoji: '✨' }, ...HACK_GROUPS].map((g) => (
                        <button key={g.id} type="button" role="tab" aria-selected={topic === g.id} onClick={() => setTopic(g.id)}
                            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${topic === g.id ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
                            <span aria-hidden="true">{g.emoji}</span> {g.title}
                        </button>
                    ))}
                </div>
            )}
            {list.length > 0 && <p className="text-xs font-semibold text-slate-500">{list.length} hacks{todayCount > 0 && <> · <span className="text-emerald-700">{todayCount} you can try today</span></>}</p>}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map((h) => <HackCard key={h.title} h={h} saved={saved} toggle={toggle} />)}</div>
            {!list.length && <Nothing />}
        </div>
    );
}

function Prompts({ q, saved, toggle }) {
    const groups = PROMPT_GROUPS.map((g) => ({ ...g, prompts: g.prompts.filter((p) => promptHit(q, { ...p, group: g.title })) })).filter((g) => g.prompts.length);
    return (
        <div className="space-y-6">
            <p className="rounded-2xl bg-indigo-50 p-3 text-sm text-indigo-900">Copy a prompt, open the AI tool shown under it (the first one works best), paste it, and replace the words in <b>[brackets]</b> with your own.</p>
            {groups.map((g) => (
                <section key={g.id}>
                    <h2 className="mb-3 text-lg font-extrabold text-slate-900">{g.title}</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {g.prompts.map((p) => <PromptCard key={p.title} p={p} saved={saved} toggle={toggle} />)}
                    </div>
                </section>
            ))}
            {!groups.length && <Nothing />}
        </div>
    );
}

function Saved({ q, saved, toggle, goTo }) {
    const tools = TOOLS.filter((t) => saved.includes(`tool:${t.name}`) && has(q, t.name, t.use, t.tip));
    const tips = ALL_TIPS.filter((t) => saved.includes(`tip:${t.title}`) && has(q, t.title, t.body, t.try));
    const prompts = PROMPTS.filter((p) => saved.includes(`prompt:${p.title}`) && promptHit(q, p));
    const facts = FACTS.filter((f) => saved.includes(`fact:${f.text}`) && factHit(q, f));
    const hacks = ALL_HACKS.filter((h) => saved.includes(`hack:${h.title}`) && hackHit(q, h));
    if (!saved.length) {
        return (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <Star size={28} className="mx-auto text-amber-400" aria-hidden="true" />
                <p className="mt-2 font-bold text-slate-800">Nothing saved yet</p>
                <p className="mt-1 text-sm text-slate-500">Tap the <Star size={14} className="inline align-[-2px]" aria-hidden="true" /> on any tool, hack, tip or prompt to keep it here.</p>
                <button type="button" onClick={() => goTo('ai')} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700">Browse AI tools</button>
            </div>
        );
    }
    const block = (title, items) => items.length > 0 && (
        <section key={title}>
            <h2 className="mb-3 text-lg font-extrabold text-slate-900">{title}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items}</div>
        </section>
    );
    const any = tools.length + tips.length + prompts.length + facts.length + hacks.length;
    return (
        <div className="space-y-6">
            {block('Tools and apps', tools.map((t) => <ToolCard key={t.name} t={t} saved={saved} toggle={toggle} />))}
            {block('Hacks', hacks.map((h) => <HackCard key={h.title} h={h} saved={saved} toggle={toggle} />))}
            {block('Tips', tips.map((t) => <TipCard key={t.title} t={t} saved={saved} toggle={toggle} />))}
            {block('Prompts', prompts.map((p) => <PromptCard key={p.title} p={p} saved={saved} toggle={toggle} />))}
            {block('Facts', facts.map((f) => <FactCard key={f.text} f={f} saved={saved} toggle={toggle} />))}
            {!any && <Nothing />}
            <p className="text-xs text-slate-400">Saved on this device only.</p>
        </div>
    );
}

const Nothing = () => <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Nothing matches your search. Try another word.</p>;

export default function TipsTricks() {
    const [params, setParams] = useSearchParams();
    const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : TABS[0].id;
    const setTab = (id) => setParams(id === TABS[0].id ? {} : { tab: id }, { replace: true });
    const [query, setQuery] = useState('');
    const [group, setGroup] = useState('all');
    const [saved, toggle] = useSaved();
    const tabsRef = useCenterSelected(tab);
    const q = query.trim().toLowerCase();
    // While searching, how many results each tab has.
    const counts = useMemo(() => (!q ? null : {
        ai: AI_GROUPS.reduce((n, g) => n + g.tools.filter((t) => has(q, t.name, t.use, t.tip, g.title)).length, 0),
        shortcuts: SHORTCUT_GROUPS.reduce((n, g) => n + g.keys.filter(([what, win, m]) => has(q, what, win, m, g.title)).length, 0),
        tips: TIP_GROUPS.reduce((n, g) => n + g.tips.filter((t) => has(q, t.title, t.body, t.try, g.title)).length, 0),
        hacks: ALL_HACKS.filter((h) => hackHit(q, h)).length,
        prompts: PROMPTS.filter((p) => promptHit(q, p)).length,
        saved: null
    }), [q]);

    return (
        <div className="mx-auto max-w-7xl space-y-6" translate="no">
            <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-800 to-violet-700 p-5 shadow-[0_20px_45px_-20px_rgba(67,56,202,0.65)] sm:px-8 sm:py-7">
                {/* Glows and a faint grid behind, for depth (looks only). */}
                <span className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-violet-500/40 blur-3xl" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-32 right-10 h-80 w-80 rounded-full bg-amber-400/20 blur-3xl" aria-hidden="true" />
                <span className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_at_left,black,transparent_70%)]" aria-hidden="true" />
                <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-3.5 sm:gap-5">
                        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-lg shadow-orange-500/40 ring-4 ring-white/15 sm:h-16 sm:w-16">
                            <Lightbulb size={26} strokeWidth={2.25} className="sm:h-[30px] sm:w-[30px]" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="text-2xl font-black tracking-tight text-white sm:text-[2.1rem] sm:leading-tight">Tips <span className="bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">&amp;</span> Tricks</h1>
                            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-indigo-100/90 sm:text-[15px]">AI tools worth knowing, keyboard shortcuts that save time, and quick tips for studying, careers and staying safe online.</p>
                        </div>
                    </div>
                    <ToolSpotlight />
                    </div>
                    <DidYouKnow />
                </div>
            </header>

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div ref={tabsRef} className="relative flex max-w-full gap-0.5 self-start overflow-x-auto rounded-2xl bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Tips & Tricks" data-tips-tabs>
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${tab === id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                            <Icon size={16} aria-hidden="true" /> {label}
                            {counts && counts[id] != null && <span className={`rounded-full px-1.5 text-[11px] ${counts[id] ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-500'}`}>{counts[id]}</span>}
                            {id === 'saved' && saved.length > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[11px] text-amber-700">{saved.length}</span>}
                        </button>
                    ))}
                </div>
                <label className="relative block md:w-80">
                    <span className="sr-only">Search tips and tools</span>
                    <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: Canva, screenshot, résumé…"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-sm outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-cancel-button]:hidden focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={16} /></button>}
                </label>
            </div>

            {tab === 'ai' && <AiTools q={q} group={group} setGroup={setGroup} saved={saved} toggle={toggle} />}
            {tab === 'shortcuts' && <Shortcuts q={q} />}
            {tab === 'hacks' && <Hacks q={q} saved={saved} toggle={toggle} />}
            {tab === 'tips' && <Tips q={q} saved={saved} toggle={toggle} />}
            {tab === 'prompts' && <Prompts q={q} saved={saved} toggle={toggle} />}
            {tab === 'saved' && <Saved q={q} saved={saved} toggle={toggle} goTo={setTab} />}
        </div>
    );
}
