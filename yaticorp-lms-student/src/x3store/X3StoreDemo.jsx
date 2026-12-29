/**
 * X3 Store, as a demo: at /x3-store in dev builds only.
 *
 * A store for the app's own sections. The list has every app with Install,
 * Open or Update beside it; each app has a page of its own (?app=games) with
 * what is new, its pictures, its parts and Uninstall. The dark panel is the
 * device: how much is on it, and the apps that are ready to open.
 *
 * Downloads are simulated (see useStoreDemo). Open goes to the real page.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    ArrowLeft, ArrowRight, Check, Download, Lock, Pause, Play, RefreshCw, RotateCcw, Search, Sparkles, Star, Trash2, WifiOff, X
} from 'lucide-react';
import useConfirmDialog from '../components/useConfirmDialog';
import { ACCENT, ICON } from './look';
import useStoreDemo from './useStoreDemo';


// No megabytes anywhere on the screen (2026-12-22, the user); the sizes stay in catalog.js for the real download.

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';
const primaryBtn = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98] ${focusRing}`;
const quietBtn = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold text-ink-700 ring-1 ring-line-200 transition hover:bg-surface-50 active:scale-[0.98] ${focusRing}`;
const pill = `inline-flex min-h-11 min-w-[5.75rem] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold transition active:scale-[0.97] ${focusRing}`;

function AppIcon({ app, big, small }) {
    const Icon = ICON[app.id];
    return (
        <span className={`flex shrink-0 items-center justify-center ${big ? 'h-20 w-20 rounded-[1.4rem]' : small ? 'h-11 w-11 rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl' : 'h-14 w-14 rounded-2xl'} ${ACCENT[app.accent].tile} shadow-sm`}>
            <Icon size={big ? 38 : small ? 22 : 26} strokeWidth={2.1} aria-hidden="true" />
        </span>
    );
}

/** One line under an app's name: where it stands right now. */
function statusOf(view) {
    const { job, percent, isInstalled, update } = view;
    if (job) return job.state === 'running' ? `${job.kind === 'update' ? 'Adding new content' : 'Adding'} · ${percent}%` : job.state === 'lost' ? 'Connection dropped' : `Paused at ${percent}%`;
    if (update) return 'New content';
    // No sizes anywhere on screen (2026-12-22, the user: "don't show MB here"), lists, slider, feature page and Home alike.
    if (isInstalled) return 'Active';
    return null;
}

/** The button beside an app in a list: the one thing to do next. */
function RowAction({ view, store, onOpen, onDark }) {
    const { app, job, percent, isInstalled, update } = view;
    if (job?.state === 'running') {
        return (
            <button type="button" className={`${pill} ${onDark ? 'bg-white/15 text-white ring-1 ring-white/30' : 'text-ink-800 ring-1 ring-line-200 hover:bg-surface-50'}`} onClick={() => store.pause(app.id)} aria-label={`Pause ${app.name}, ${percent}% done`}>
                <Pause size={14} aria-hidden="true" /><span className="tabular-nums">{percent}%</span>
            </button>
        );
    }
    if (job) return <button type="button" className={`${pill} bg-brand-600 text-white hover:bg-brand-700`} onClick={() => store.resume(app.id)} aria-label={`Resume ${app.name}`}><Play size={14} aria-hidden="true" />Resume</button>;
    if (update) return <button type="button" className={`${pill} bg-brand-600 text-white hover:bg-brand-700`} onClick={() => store.update(app.id)} aria-label={`Add new content to ${app.name}`}>Add new</button>;
    if (isInstalled) return <button type="button" className={`${pill} ${onDark ? 'bg-white text-slate-900 hover:bg-white/90' : 'text-ink-800 ring-1 ring-line-200 hover:bg-surface-50'}`} onClick={() => onOpen(app)} aria-label={`Open ${app.name}`}>Open</button>;
    return <button type="button" className={`${pill} ${onDark ? 'bg-white text-slate-900 hover:bg-white/90' : 'bg-brand-50 text-link hover:bg-brand-100'}`} onClick={() => store.get(app.id)} aria-label={`Activate ${app.name}`}>Activate</button>;
}

/* ------------------------------------------------------------------- lists */

// Small cards, not a long list (2026-12-23, the user: "show all this as small small cards", then "make it better"):
// each in its own colour, a soft tint at the top, the icon with a glow, a line about it and a full-width button.
function AppListRow({ view, store, onOpen, onDetails }) {
    const { app, job, percent } = view;
    const tint = ACCENT[app.accent].ring;
    const status = statusOf(view);
    return (
        <li
            className="group relative flex flex-col overflow-hidden rounded-[1.35rem] bg-surface p-2.5 text-center shadow-sm ring-1 ring-line-200 transition duration-200 hover:-translate-y-1 hover:shadow-lg sm:p-3.5"
            style={{ backgroundImage: `linear-gradient(180deg, ${tint}26 0%, ${tint}0d 38%, transparent 62%)` }}
        >
            {/* "Free" on every card, top right (2026-12-23, the user). */}
            <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200 sm:right-2.5 sm:top-2.5 sm:px-2 sm:text-[10px]">Free</span>
            <button type="button" onClick={() => onDetails(app.id)} className={`flex w-full min-w-0 flex-1 flex-col items-center rounded-xl pt-4 sm:pt-2 ${focusRing}`} aria-label={`${app.name}: details`}>
                <span className="relative rounded-2xl transition duration-200 group-hover:scale-105" style={{ boxShadow: `0 10px 22px -10px ${tint}` }}>
                    <AppIcon app={app} small />
                    {/* A small green tick on the icon marks an active feature (2026-12-23, the user: "give small sign"). */}
                    {view.isInstalled && !job && (
                        <span className="absolute -bottom-1 -right-1 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-surface" title="Active">
                            <Check size={11} strokeWidth={3.5} aria-hidden="true" /><span className="sr-only">Active</span>
                        </span>
                    )}
                </span>
                <span className="mt-2.5 line-clamp-2 block text-[13px] font-bold leading-tight text-ink-900 sm:text-sm">{app.name}</span>
                <span className={`mt-0.5 block w-full truncate text-[11px] font-semibold sm:uppercase sm:tracking-wide ${ACCENT[app.accent].label}`}>{job ? status : app.category}</span>
                <span className="mt-1.5 hidden w-full text-xs leading-snug text-ink-500 sm:block sm:truncate" title={app.tagline}>{app.tagline}</span>
            </button>
            {/* No Activate or Open button on the cards (2026-12-23, the user): a tap on the card opens its page,
                where both live. Only Update, Pause and Resume stay. */}
            {(job || view.update) && (
                <span className="mt-3 flex [&>button]:min-h-9 [&>button]:w-full [&>button]:min-w-0 [&>button]:px-2 [&>button]:text-[13px]">
                    <RowAction view={view} store={store} onOpen={onOpen} />
                </span>
            )}
            {job && (
                <span className="absolute inset-x-4 bottom-1 h-0.5 overflow-hidden rounded-full bg-surface-100" aria-hidden="true">
                    <span className={`block h-full transition-[width] duration-150 ${job.state === 'lost' ? 'bg-rose-400' : ACCENT[app.accent].bar}`} style={{ width: `${percent}%` }} />
                </span>
            )}
        </li>
    );
}

function AppList({ views, ...rest }) {
    return (
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-6">
            {views.map((v) => <AppListRow key={v.app.id} view={v} {...rest} />)}
        </ul>
    );
}

/**
 * The featured apps, one at a time (2026-12-22, the user: "sliding, one app after another, each with the picture from
 * its own section's hero"). Each slide is an app with its cover; from sm up the words sit on a dark panel at the left
 * so the art stays clear, on a phone a fade from the bottom. It moves on by itself every 6 s, stops while the pointer
 * or focus is on it (and for anyone who asks for reduced motion), and has arrows, dots and a swipe.
 */
const SLIDE_MS = 6000;
// The panel behind the words: dark, tinted with the app's colour.
const SLIDE_BG = {
    violet: 'bg-gradient-to-br from-[#1b0f3a] via-[#251050] to-[#3b1a78]',
    sky: 'bg-gradient-to-br from-[#0b1b33] via-[#0e2a4f] to-[#11427a]',
    rose: 'bg-gradient-to-br from-[#2a0c1a] via-[#3d0f24] to-[#5e1634]',
    emerald: 'bg-gradient-to-br from-[#0a1f1a] via-[#0d2e25] to-[#11443a]',
    amber: 'bg-gradient-to-br from-[#241405] via-[#3a1f07] to-[#5a300b]',
    indigo: 'bg-gradient-to-br from-[#0f1235] via-[#181c52] to-[#28307d]'
};

/** One card cut out of a page screenshot (585 px wide), shown at its own shape: x, y, w, h are the card's box in
 * the screenshot. The rest of the class places it on the slide. */
function ShotCard({ src, x, y, w, h, className = '' }) {
    return (
        <div className={`absolute overflow-hidden rounded-[1.1rem] bg-white shadow-2xl ring-1 ring-black/5 ${className}`} style={{ aspectRatio: `${w} / ${h}` }}>
            <img src={src} alt="" loading="lazy" className="absolute max-w-none" style={{ width: `${(585 / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }} />
        </div>
    );
}

/** IELTS has no artwork in the app, so the slide shows real cards from the IELTS page (2026-12-23, the user: "add
 * proper picture from ielts page", then "dont add inside phone photos"): Listening, Reading and Writing, stacked. */
function IeltsArt() {
    const shot = '/x3store/ielts-sections.jpg';
    return (
        <div className="relative h-full w-full overflow-hidden">
            <ShotCard src={shot} x={26} y={236} w={533} h={254} className="right-[34%] top-[7%] w-[46%] -rotate-[3deg] sm:right-[44%] sm:top-[6%] sm:w-[38%]" />
            <ShotCard src={shot} x={26} y={513} w={533} h={254} className="right-[18%] top-[34%] w-[46%] rotate-[1deg] sm:right-[30%] sm:top-[29%] sm:w-[38%]" />
            <ShotCard src={shot} x={26} y={791} w={533} h={252} className="right-[4%] top-[61%] w-[46%] rotate-[4deg] sm:right-[16%] sm:top-[52%] sm:w-[38%]" />
        </div>
    );
}

/** Tips & Tricks (2026-12-23, the user: "make this banner better, no need of AI tools"): what the section teaches,
 * drawn from its own content — a "Did you know?" fact and a study prompt (the Ctrl + C keys were "not needed"), floating and bobbing gently over the slide. No other companies' names or logos. */
function TipsArt() {
    const bob = 'motion-safe:animate-[tips-bob_4s_ease-in-out_infinite]';
    return (
        <div className="relative h-full w-full overflow-hidden">
            <div aria-hidden="true" className="pointer-events-none absolute right-[25%] top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-violet-500/25 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute right-[10%] top-[15%] h-32 w-32 rounded-full bg-amber-300/15 blur-3xl" />

            {/* Did you know? */}
            <div className={`absolute right-1/2 top-[22%] w-[15rem] translate-x-1/2 rotate-2 rounded-2xl bg-white/[0.09] p-3.5 ring-1 ring-white/15 backdrop-blur-md sm:right-[14%] sm:top-[12%] sm:translate-x-0 xl:w-[18rem] xl:p-4 ${bob}`} style={{ animationDelay: '-1.4s' }}>
                <span className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />
                <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_2px_rgba(252,211,77,0.6)]" /> Did you know?
                </p>
                <div className="mt-2 flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-lg shadow-md">🚀</span>
                    <p className="text-[12px] font-semibold leading-snug text-white xl:text-[13px]">Sunlight takes about 8 minutes to reach Earth, so you see the Sun as it was 8 minutes ago.</p>
                </div>
            </div>

            {/* A study prompt */}
            <div className={`absolute bottom-[12%] right-[34%] hidden w-[17rem] -rotate-2 rounded-2xl bg-white p-3 shadow-2xl xl:block ${bob}`} style={{ animationDelay: '-2.6s' }}>
                <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-500">
                    <Sparkles size={12} aria-hidden="true" /> Prompt
                </p>
                <p className="mt-1 text-[13px] font-bold text-slate-800">Explain it from the start</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">Explain [topic] to me as if I am new to it. Start with a simple example from daily life…</p>
            </div>
        </div>
    );
}

const ART = { ielts: IeltsArt, tips: TipsArt };

function FeaturedSlide({ view, store, onOpen, onDetails, active }) {
    const { app } = view;
    const parts = app.packs?.length || 0;
    const Icon = ICON[app.id];
    const Art = ART[app.id];
    return (
        <div aria-hidden={!active} className={`absolute inset-0 transition-opacity duration-700 ${active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {/* The picture on the right, at about its own shape so it stays sharp (2026-12-22: stretched over the whole
                card it was blurred), fading into the dark panel the words sit on. On a phone it fills the card. */}
            <div aria-hidden="true" className={`absolute inset-0 ${SLIDE_BG[app.accent] || SLIDE_BG.violet}`} />
            {/* Behind the words (2026-12-22, the user: "left side no background"): the same picture, blurred and dimmed,
                over the whole card, with a soft glow and fine dots, then darkened from the left so the words stay clear. */}
            <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                {app.cover
                    ? <img src={app.cover} alt="" className="h-full w-full scale-125 object-cover opacity-60 blur-2xl saturate-150" style={{ objectPosition: app.coverAt }} />
                    : Art && <div className="h-full w-full scale-125 opacity-50 blur-2xl"><Art /></div>}
                <div className="absolute -left-16 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
                <div className="absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-amber-300/10 blur-3xl" />
                <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:18px_18px]" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/55 to-slate-950/10 sm:bg-gradient-to-r sm:from-slate-950/75 sm:via-slate-950/45 sm:to-transparent" />
            </div>
            {/* The whole picture from top to bottom (2026-12-22, the user: Yati's head was cut off at the top): full
                height, as wide as its own shape allows (up to 62% of the card), against the right edge; its own left
                edge fades into the panel, so there is no hard line. */}
            {/* Phone (2026-12-22, "make the mobile view slider better"): the picture sits in the top part of the card
                and fades into the panel, so the words below never sit on top of a busy picture. */}
            <div aria-hidden="true" className="absolute inset-x-0 top-0 flex h-[56%] justify-end [mask-image:linear-gradient(to_bottom,black_62%,transparent)] sm:inset-y-0 sm:h-full sm:[mask-image:none]">
                {app.cover
                    ? <img src={app.cover} alt="" className="h-full w-full object-cover sm:w-auto sm:max-w-[62%] sm:[mask-image:linear-gradient(to_right,transparent,black_28%)]" style={{ objectPosition: app.coverAt }} />
                    : Art
                        ? <div className="h-full w-full sm:w-[62%] sm:[mask-image:linear-gradient(to_right,transparent,black_20%)]"><Art /></div>
                        : <Icon strokeWidth={1.4} className="mx-auto h-32 w-32 self-center text-white/20 sm:mr-10 sm:ml-0 sm:h-56 sm:w-56" />}
            </div>

            <div className="relative flex h-full flex-col justify-end gap-3 p-5 pb-11 sm:max-w-[60%] sm:justify-center sm:gap-3.5 sm:p-8 sm:pb-12">
                <span className="absolute left-4 top-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 sm:static sm:bg-white/10 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300 ring-1 ring-white/15 backdrop-blur-sm">
                    <Star size={12} className="fill-amber-300" aria-hidden="true" /> Featured
                </span>
                <div className="flex items-center gap-3.5">
                    <AppIcon app={app} />
                    <div className="min-w-0 text-white">
                        <h2 className="truncate text-xl font-black tracking-tight sm:text-3xl">{app.name}</h2>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-white/70">
                            <span>{app.category}</span>
                            {statusOf(view) && <><span aria-hidden="true">·</span><span>{statusOf(view)}</span></>}
                            {parts > 1 && <><span aria-hidden="true" className="hidden sm:inline">·</span><span className="hidden sm:inline">{parts} parts, pick what you need</span></>}
                        </p>
                    </div>
                </div>
                <p className="line-clamp-2 max-w-md text-[13px] leading-snug text-white/85 sm:text-[15px] sm:leading-relaxed">{app.tagline}</p>
                <div className="grid grid-cols-2 gap-2.5 [&>button]:w-full [&>button]:justify-center sm:flex sm:flex-wrap sm:items-center [&>button]:sm:w-auto">
                    <RowAction view={view} store={store} onOpen={onOpen} onDark />
                    <button type="button" onClick={() => onDetails(app.id)} tabIndex={active ? 0 : -1}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/5 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/30 backdrop-blur-sm transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                        Details <ArrowRight size={15} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>
    );
}

function Featured({ views, ...rest }) {
    const [at, setAt] = useState(0);
    const [held, setHeld] = useState(false);
    const touch = useRef(null);
    const count = views.length;
    const i = count ? at % count : 0;
    const go = (n) => setAt((n + count) % count);
    useEffect(() => {
        if (count < 2 || held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
        const t = setTimeout(() => setAt((a) => (a + 1) % count), SLIDE_MS);
        return () => clearTimeout(t);
    }, [at, count, held]);
    if (!count) return null;
    // Bottom right, side by side (2026-12-22: in the middle of the left edge the arrow covered the app's icon and words).
    const arrow = 'flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
    return (
        <section aria-roledescription="carousel" aria-label="Featured"
            onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
            onTouchStart={(e) => { touch.current = e.touches[0].clientX; setHeld(true); }}
            onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - (touch.current ?? 0); if (Math.abs(d) > 40) go(i + (d < 0 ? 1 : -1)); touch.current = null; setHeld(false); }}
            className="group relative isolate h-[24rem] overflow-hidden rounded-[1.75rem] bg-slate-950 shadow-lg shadow-slate-900/15 ring-1 ring-black/5 sm:h-[17.5rem]">
            {views.map((v, n) => <FeaturedSlide key={v.app.id} view={v} active={n === i} {...rest} />)}
            {count > 1 && (
                <>
                    <div className="absolute bottom-3 right-4 z-10 hidden items-center gap-2 sm:flex">
                        <button type="button" onClick={() => go(i - 1)} aria-label="Previous" className={arrow}><ArrowLeft size={17} aria-hidden="true" /></button>
                        <button type="button" onClick={() => go(i + 1)} aria-label="Next" className={arrow}><ArrowRight size={17} aria-hidden="true" /></button>
                    </div>
                    <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 sm:left-8 sm:translate-x-0">
                        {views.map((v, n) => (
                            <button key={v.app.id} type="button" onClick={() => go(n)} aria-label={`Show ${v.app.name}`} aria-current={n === i ? 'true' : undefined}
                                className={`h-1.5 rounded-full transition-all duration-300 ${n === i ? 'w-7 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'}`} />
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}

function Empty({ title, children }) {
    return (
        <div className="rounded-[1.5rem] border border-dashed border-line-300 px-6 py-12 text-center">
            <p className="text-base font-bold text-ink-900">{title}</p>
            <div className="mt-1 text-sm text-ink-500">{children}</div>
        </div>
    );
}

/* ------------------------------------------------------------ an app's page */

function PackList({ view, onToggle }) {
    const { app, installed, pick, job } = view;
    return (
        <ul className="divide-y divide-line-100 rounded-2xl bg-surface-50 ring-1 ring-line-200">
            {app.packs.map((p) => {
                const onDevice = installed.includes(p.id);
                const locked = p.required || onDevice || Boolean(job);
                return (
                    <li key={p.id}>
                        <label className={`flex min-h-12 items-center gap-3 px-3.5 py-2 ${locked ? '' : 'cursor-pointer hover:bg-surface-100'}`}>
                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand-600" checked={onDevice || pick.includes(p.id)} disabled={locked} onChange={() => onToggle(app.id, p.id)} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-ink-800">{p.name}</span>
                                {(p.note || p.required) && <span className="block truncate text-xs text-ink-500">{p.required ? 'Always included' : p.note}</span>}
                            </span>
                            {onDevice
                                ? <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><Check size={13} strokeWidth={3} aria-hidden="true" />Added</span>
                                : p.required && <Lock size={13} className="text-ink-400" aria-hidden="true" />}
                        </label>
                    </li>
                );
            })}
        </ul>
    );
}

function Progress({ view, store }) {
    const { app, job, current, percent } = view;
    const lost = job.state === 'lost';
    const running = job.state === 'running';
    const title = lost ? 'Connection dropped'
        : !running ? 'Paused'
            : job.kind === 'update' ? 'Adding new content' : `Adding ${current?.name || app.name}`;
    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
                <p className={`flex min-w-0 items-center gap-1.5 font-bold ${lost ? 'text-rose-700' : 'text-ink-800'}`}>
                    {lost && <WifiOff size={15} className="shrink-0" aria-hidden="true" />}
                    <span className="truncate">{title}</span>
                </p>
                <p className="shrink-0 font-semibold tabular-nums text-ink-500">{percent}%</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${app.name} download`}>
                <div className={`h-full rounded-full transition-[width] duration-150 ${lost ? 'bg-rose-400' : ACCENT[app.accent].bar}`} style={{ width: `${percent}%` }} />
            </div>
            {lost && <p className="mt-2 text-xs text-ink-500">Nothing is lost. What is already added is kept, and it carries on from there.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
                {running
                    ? <button type="button" className={quietBtn} onClick={() => store.pause(app.id)}><Pause size={16} aria-hidden="true" />Pause</button>
                    : <button type="button" className={primaryBtn} onClick={() => store.resume(app.id)}><Play size={16} aria-hidden="true" />Resume</button>}
                <button type="button" className={quietBtn} onClick={() => store.cancel(app.id)}><X size={16} aria-hidden="true" />Cancel</button>
            </div>
        </div>
    );
}

function Fact({ label, children }) {
    return (
        // Labels wrap instead of being cut ("Download..." on a phone, 2026-12-22).
        <div className="min-w-0 flex-1 px-1.5 text-center first:pl-0 last:pr-0 sm:px-3">
            <dd className="whitespace-nowrap text-sm font-black tabular-nums text-ink-900">{children}</dd>
            <dt className="mt-0.5 text-[11px] font-semibold leading-tight text-ink-500">{label}</dt>
        </div>
    );
}

function AppPage({ view, store, onBack, onOpen, onUninstall }) {
    const { app, isInstalled, job, update, pendingMb, installed } = view;
    const news = update || view.version === app.update.version
        // No version numbers on screen (2026-12-22, the user): when it was updated, and what changed.
        ? { date: app.update.date, notes: app.update.notes }
        : { date: app.released, notes: 'Everything in this feature is ready to use.' };

    return (
        <article aria-labelledby="x3-app-name" className="space-y-7">
            <button type="button" onClick={onBack} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-ink-600 hover:text-ink-900 ${focusRing}`}>
                <ArrowLeft size={16} aria-hidden="true" />X3 Features
            </button>

            <header className="flex items-center gap-4 sm:gap-5">
                <AppIcon app={app} big />
                <div className="min-w-0">
                    <h1 id="x3-app-name" className="truncate text-2xl font-black tracking-tight text-ink-900 sm:text-3xl">{app.name}</h1>
                    <p className="mt-0.5 text-sm font-semibold text-link">{app.category}</p>
                    <p className="mt-1 text-sm text-ink-500">{app.tagline}</p>
                </div>
            </header>

            <dl className="flex divide-x divide-line-200 border-y border-line-200 py-3">
                <Fact label="Updated">{view.version === app.update.version ? app.update.date : app.released}</Fact>
                <Fact label="Parts">{isInstalled ? `${installed.length} of ${app.packs.length}` : app.packs.length}</Fact>
                <Fact label="Offline">Yes</Fact>
            </dl>

            <div>
                {job ? <Progress view={view} store={store} /> : isInstalled ? (
                    <div className="flex flex-wrap gap-2.5">
                        <button type="button" className={`${quietBtn} flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => onUninstall(view)}><Trash2 size={16} aria-hidden="true" />Deactivate</button>
                        {update
                            ? <button type="button" className={`${primaryBtn} flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => store.update(app.id)}><RefreshCw size={16} aria-hidden="true" />Add new content</button>
                            : <button type="button" className={`${primaryBtn} animate-pop-in flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => onOpen(app)}>Open<ArrowRight size={16} aria-hidden="true" /></button>}
                        {update && <button type="button" className={`${quietBtn} w-full sm:w-auto`} onClick={() => onOpen(app)}>Open<ArrowRight size={16} aria-hidden="true" /></button>}
                    </div>
                ) : (
                    <>
                        <button type="button" className={`${primaryBtn} w-full sm:w-auto sm:min-w-[14rem]`} onClick={() => store.get(app.id)}><Download size={16} aria-hidden="true" />Activate</button>
                        <p className="mt-2.5 text-xs text-ink-500">Adds every part. Untick any you do not need under "What gets added".</p>
                    </>
                )}
            </div>

            {app.shots.length > 0 && (
                <ul aria-label={`${app.name} pictures`} className="-mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 sm:mx-0 sm:snap-none sm:px-0">
                    {app.shots.map((src) => (
                        <li key={src} className="shrink-0 snap-start">
                            {app.phoneShots
                                ? <img src={src} alt="" loading="lazy" className="h-96 w-auto rounded-[1.5rem] object-cover shadow-sm ring-1 ring-line-200 sm:h-[26rem]" />
                                : <img src={src} alt="" loading="lazy" className="h-auto max-h-56 w-[86vw] rounded-2xl bg-surface object-contain ring-1 ring-line-200 sm:h-48 sm:max-h-none sm:w-auto sm:max-w-[80vw] sm:object-cover" />}
                        </li>
                    ))}
                </ul>
            )}

            <section aria-labelledby="x3-new">
                <h2 id="x3-new" className="text-lg font-bold text-ink-900">What's new</h2>
                <p className="mt-0.5 text-xs font-semibold text-ink-500">{update ? `New content · ${news.date}` : `Content updated ${news.date}`}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{news.notes}</p>
            </section>

            <section aria-labelledby="x3-about">
                <h2 id="x3-about" className="text-lg font-bold text-ink-900">About this feature</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{app.about}</p>
            </section>

            <section aria-labelledby="x3-parts">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 id="x3-parts" className="text-lg font-bold text-ink-900">What gets added</h2>
                        <p className="mt-0.5 text-sm text-ink-500">Untick a part you do not need. You can add it later.</p>
                    </div>
                    {isInstalled && !job && pendingMb > 0 && (
                        <button type="button" className={quietBtn} onClick={() => store.get(app.id)}><Download size={16} aria-hidden="true" />Add parts</button>
                    )}
                </div>
                <PackList view={view} onToggle={store.toggle} />
            </section>
        </article>
    );
}

/* ----------------------------------------------------------- demo controls */

function Switch({ on, onChange, children }) {
    return (
        <button type="button" role="switch" aria-checked={on} onClick={onChange} className={`inline-flex min-h-11 items-center gap-2.5 rounded-xl px-2 text-sm font-semibold text-ink-700 ${focusRing}`}>
            <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-brand-600' : 'bg-line-300'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
            </span>
            {children}
        </button>
    );
}

/* -------------------------------------------------------------------- page */

export default function X3StoreDemo() {
    const store = useStoreDemo();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [confirm, confirmDialog] = useConfirmDialog();
    const [tab, setTab] = useState('apps');
    const [query, setQuery] = useState('');
    const top = useRef(null);

    const openId = params.get('app');
    const openView = store.views.find((v) => v.app.id === openId) || null;
    const installedViews = store.views.filter((v) => v.isInstalled || v.job);
    const updateViews = store.views.filter((v) => v.update);
    const anyInstalled = store.views.some((v) => v.isInstalled && !v.job);

    const q = query.trim().toLowerCase();
    const found = q ? store.views.filter(({ app }) => `${app.name} ${app.category} ${app.tagline}`.toLowerCase().includes(q)) : store.views;
    // Every app, one slide each: not installed first, then the rest.
    const featured = [...store.views.filter((v) => !v.isInstalled), ...store.views.filter((v) => v.isInstalled)];

    // An app's page starts at its top, and so does the list on the way back.
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [openId]);

    const details = (id) => setParams({ app: id });
    const open = (app) => navigate(app.route);
    const uninstall = async (view) => {
        const yes = await confirm({
            title: `Deactivate ${view.app.name}?`,
            message: `This frees space on this device. Your progress and scores stay on your account, and you can activate it again whenever you like.`,
            confirmLabel: 'Deactivate',
            destructive: true
        });
        if (yes) store.remove(view.app.id);
    };
    const lists = { store, onOpen: open, onDetails: details };
    const tabs = [['apps', 'All', 0], ['installed', 'Active', installedViews.length], ['updates', 'New content', updateViews.length]];

    return (
        <div ref={top} className="animate-fade-in scroll-mt-24 pb-12">
            {/* The "On this device" panel was removed (2026-12-22, the user): the store is one column. */}
            <div>
                <div className="min-w-0">
                    {openView ? (
                        <AppPage view={openView} store={store} onBack={() => setParams({})} onOpen={open} onUninstall={uninstall} />
                    ) : (
                        <div className="space-y-5">
                            <header>
                                {/* The X3 mark from the Yaticorp X3 logo, then "Store" (2026-12-22, the user: "make use of X3 logo … just x3"). */}
                                {/* "STORE" drawn like the logo's own letters (2026-12-22, the user: the heavy "Store" looked odd next to
                                    the mark): capitals, the logo's navy, the letters as tall as the 3 and standing on the same line as the mark. */}
                                <h1 className="flex items-baseline gap-2 text-[21px] font-semibold uppercase leading-none tracking-[0.12em] text-[#162135] sm:gap-2.5 sm:text-[25px]">
                                    <img src="/assets/x3-mark.svg" alt="X3" className="h-5 w-auto sm:h-6" />
                                    <span>Features</span>
                                </h1>
                                <p className="mt-2.5 text-sm text-ink-600 sm:text-base">Activate only the features you use. They open right here in Yaticorp X3 and their content is added to your device. Deactivate them any time.</p>
                            </header>

                            <div className="relative">
                                <label htmlFor="x3-search" className="sr-only">Search features</label>
                                <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                                <input id="x3-search" type="search" value={query} placeholder="Search features" autoComplete="off"
                                    onChange={(e) => { setQuery(e.target.value); setTab('apps'); }}
                                    className="h-12 w-full rounded-full bg-surface pl-11 pr-12 text-sm font-semibold text-ink-900 shadow-sm ring-1 ring-line-200 placeholder:font-medium placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 [&::-webkit-search-cancel-button]:hidden" />
                                {query && (
                                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className={`absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-ink-500 hover:bg-surface-100 ${focusRing}`}>
                                        <X size={16} aria-hidden="true" />
                                    </button>
                                )}
                            </div>

                            <div className="flex gap-1 border-b border-line-200" role="group" aria-label="Feature lists">
                                {tabs.map(([key, label, count]) => {
                                    const on = tab === key;
                                    return (
                                        <button key={key} type="button" aria-pressed={on} onClick={() => setTab(key)}
                                            className={`relative -mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-bold transition-colors sm:px-4 ${on ? 'border-brand-600 text-link' : 'border-transparent text-ink-500 hover:text-ink-800'} ${focusRing}`}>
                                            {label}
                                            {count > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${key === 'updates' ? 'bg-brand-600 text-white' : 'bg-surface-100 text-ink-600'}`}>{count}</span>}
                                        </button>
                                    );
                                })}
                            </div>

                            {tab === 'apps' && (
                                <div className="space-y-5">
                                    {!q && featured.length > 0 && <Featured views={featured} {...lists} />}
                                    {found.length ? (
                                        <section aria-labelledby="x3-all">
                                            <h2 id="x3-all" className="mb-3 text-lg font-bold text-ink-900">{q ? `Results for "${query.trim()}"` : 'All features'}</h2>
                                            <AppList views={found} {...lists} />
                                        </section>
                                    ) : (
                                        <Empty title={`No features match "${query.trim()}"`}>
                                            <button type="button" className={`${quietBtn} mt-3`} onClick={() => setQuery('')}>Clear search</button>
                                        </Empty>
                                    )}
                                </div>
                            )}

                            {tab === 'installed' && (
                                <div className="space-y-5">
                                    {installedViews.length ? <AppList views={installedViews} {...lists} /> : (
                                        <Empty title="Nothing active yet">
                                            <p>Features you activate appear here, with the space each one uses.</p>
                                            <button type="button" className={`${primaryBtn} mt-4`} onClick={() => setTab('apps')}>See all features</button>
                                        </Empty>
                                    )}
                                </div>
                            )}

                            {tab === 'updates' && (updateViews.length ? (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-sm font-bold text-ink-800">{updateViews.length === 1 ? 'New content for 1 feature' : `New content for ${updateViews.length} features`}</p>
                                        <button type="button" className={primaryBtn} onClick={store.updateAll}><RefreshCw size={16} aria-hidden="true" />Add all</button>
                                    </div>
                                    <AppList views={updateViews} {...lists} />
                                </div>
                            ) : (
                                <Empty title="All content is up to date">
                                    <p>New lessons and questions appear here. In this demo, publish one from the demo controls below.</p>
                                </Empty>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <aside aria-labelledby="x3-demo" className="mt-10 rounded-2xl border border-dashed border-line-300 p-4 sm:p-5">
                <h2 id="x3-demo" className="text-sm font-bold text-ink-800">Demo controls <span className="font-semibold text-ink-500">· not part of the real screen</span></h2>
                <p className="mt-1 text-xs text-ink-500">Downloads on this page are simulated. Nothing is fetched or deleted, and Open goes to the real page.</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Switch on={store.slow} onChange={() => store.flag('slow')}>Slow network</Switch>
                    <Switch on={store.drop} onChange={() => store.flag('drop')}>Drop the connection mid-download</Switch>
                    <button type="button" className={`${quietBtn} disabled:cursor-not-allowed disabled:opacity-50`} disabled={!anyInstalled} title={anyInstalled ? undefined : 'Activate a feature first'} onClick={() => { store.publish(); setTab('updates'); setParams({}); }}>
                        <RefreshCw size={16} aria-hidden="true" />Publish an update
                    </button>
                    <button type="button" className={quietBtn} onClick={store.reset}><RotateCcw size={16} aria-hidden="true" />Reset demo</button>
                </div>
            </aside>

            <p aria-live="polite" className="sr-only">{store.notice}</p>
            {confirmDialog}
        </div>
    );
}
