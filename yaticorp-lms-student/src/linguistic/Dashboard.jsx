/**
 * Language Learning — the dashboard, where the section opens. Laid out as the picture the
 * student gave (2026-10-29, "exactly like the reference"): the greeting over the course's
 * scene with the level card, the four doors (Learn, Practice, Badges, Writing), then the
 * roadmap over its landscape beside the languages and the skills. The scene, the doors and
 * the landscape are cut from that picture (public/linguistic/dashboard/); every word and
 * number on them that changes is drawn live on top. The other cards follow underneath.
 * Every figure comes from the section's dashboard, loaded once by LingoShell.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { Target, ChevronRight, Download, Play, Mic, PenLine, BookOpen, X, BarChart3, Check, ArrowRight, Zap, Gift, Search } from 'lucide-react';
import { createPortal } from 'react-dom';
import { ensureDriveLinked, downloadWithDrive } from '../integrations/google/driveGate';
const CERT_DRIVE_REASON = 'So the certificates you earn here are kept in your own Google Drive.';
import { linguisticApi } from './api';
import { isWalletCancel } from '../utils/walletCharge';
import { COLORS, MODULES, MODULE_ORDER, levelOf, langOf, sectionsText } from './meta';
import { Chunky, Mascot, Loading } from './ui';
import { planLabel, planStatus, markedDays } from './parts/plan';

const ART = '/linguistic/dashboard';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/** The level card: in the scene on a wide screen (over the one drawn there), a card of its own on a phone. */
function LevelBadge({ dash, overlay }) {
    // The whole part it is named for, as the path's card counts it (2026-11-21, the user: "14 / 59 lessons" here, "14 of 275
    // Advanced lessons · Sections 4–10" on the path — "why is it different?"): Beginner is Sections 1–3, Advanced 4–10.
    const word = levelOf(dash.level).label;
    const part = (dash.levels || []).filter((l) => levelOf(l.level).label === word && l.total > 0);
    const row = part.length
        ? { completed: part.reduce((n, l) => n + l.completed, 0), total: part.reduce((n, l) => n + l.total, 0) }
        : (dash.levels || []).find((l) => l.level === dash.level) || dash.levels?.[0] || { completed: 0, total: 0 };
    const v = pct(row.completed, row.total);
    // In the scene everything is sized by its height (cqh), which stays put however much of it is cropped.
    const size = (px, cqh, max) => (overlay ? { fontSize: `clamp(${px}px, ${cqh}cqh, ${max}px)` } : undefined);
    return (
        <Link to="/linguistic/sections" data-lingo-level={dash.level}
            className={`group flex flex-col justify-center rounded-[18px] bg-white/95 shadow-[0_8px_24px_rgba(31,42,68,.14)] ring-1 ring-white backdrop-blur ${overlay ? 'absolute' : 'p-4'}`}
            style={overlay ? { right: '12.5cqh', top: '40.4%', width: '171.6cqh', height: '53.8%', padding: '0 15cqh' } : undefined}>
            <span className="flex items-center gap-[6%]">
                <span className={`flex shrink-0 items-center justify-center rounded-[22%] bg-gradient-to-b from-[#5cc8ff] to-[#1c8ff0] text-white shadow-[0_4px_10px_rgba(28,143,240,.35),inset_0_2px_0_rgba(255,255,255,.45)] ${overlay ? 'h-[17cqh] max-h-12 w-[17cqh] max-w-12' : 'h-11 w-11'}`}>
                    <BarChart3 className="h-[55%] w-[55%]" strokeWidth={3} />
                </span>
                <span className="min-w-0">
                    <span className="block font-black text-[#1F2A44]" style={size(13, 7, 18)}>{levelOf(dash.level).label}</span>
                    <span className="block font-semibold text-[#5B6478]" style={size(10, 5.5, 14)}>Keep going! You’re doing great.</span>
                </span>
            </span>
            <span className="mt-[4%] flex items-center gap-[4%]">
                <span className="h-[3.9cqh] max-h-2.5 min-h-2 flex-1 overflow-hidden rounded-full bg-[#E3E8F0]" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={`${row.completed} of ${row.total} lessons`}>
                    <span className="block h-full rounded-full bg-gradient-to-r from-[#3fb6ff] to-[#1c8ff0]" style={{ width: `${Math.max(v, 4)}%` }} />
                </span>
                <span className="shrink-0 font-extrabold tabular-nums text-[#1F2A44]" style={size(10, 5.8, 15)}>{row.completed} / {row.total} lessons</span>
                <span className={`flex shrink-0 items-center justify-center rounded-full bg-white text-[#1F2A44] shadow-[0_3px_8px_rgba(31,42,68,.2)] transition-transform group-hover:translate-x-0.5 ${overlay ? 'h-[13.5cqh] max-h-9 min-h-6 w-[13.5cqh] min-w-6 max-w-9' : 'h-8 w-8'}`}><ChevronRight className="h-[60%] w-[60%]" strokeWidth={3} /></span>
            </span>
        </Link>
    );
}

/** Hello in each course's language, in its own letters, for the bubble (asked 2026-10-31: it said こんにちは to everyone). */
const HELLO = {
    en: 'Hello!', kn: 'ನಮಸ್ಕಾರ!', hi: 'नमस्ते!', ta: 'வணக்கம்!', te: 'నమస్కారం!', ml: 'നമസ്കാരം!', mr: 'नमस्कार!', bn: 'নমস্কার!',
    gu: 'નમસ્તે!', pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ!', or: 'ନମସ୍କାର!', ur: 'السلام علیکم!', es: '¡Hola!', fr: 'Bonjour !', de: 'Hallo!', pt: 'Olá!',
    ru: 'Привет!', ar: 'مرحبًا!', zh: '你好！', ja: 'こんにちは！', ko: '안녕하세요!'
};

/**
 * The mascot's speech bubble, drawn sharp over the painted one (asked 2026-10-29: "its edges clearly visible"):
 * the scene fades in at its left edge, and on some widths the painted bubble sat in that fade. Placed from the
 * scene's right edge by its height (cqh), as the level card is, so it stays on the painted one. Its hello is in
 * the course's language, made smaller when a long one (ਸਤ ਸ੍ਰੀ ਅਕਾਲ!) would not fit on its line.
 */
function Bubble({ code, phone }) {
    const hello = HELLO[code] || HELLO.en;
    const line = useRef(null);
    useLayoutEffect(() => {
        const el = line.current;
        if (el && el.scrollWidth > el.clientWidth) el.style.fontSize = `calc(7.6cqh * ${(el.clientWidth / el.scrollWidth).toFixed(3)})`;
    }, [hello]);
    return (
        // On a phone or tablet (2026-11-03) the picture is cut to the bubble and the mascot (2:1, at 31% across): there the
        // painted bubble starts 39.4cqh from its left. Wider, it is placed from the picture's right edge, over the painted
        // one, sharp (only the picture fades at its left edge); where the picture is cut so far that the painted one is
        // cut, it stays whole at the picture's left edge (2026-11-03, "give the correct alignment"), never out over the
        // heading — and with the mascot's head cut off too (narrower than 2.7 times its height) it is not drawn.
        <span aria-hidden="true" className={`pointer-events-none absolute z-[1] flex flex-col justify-center rounded-[8cqh] bg-white shadow-[0_6px_18px_rgba(31,42,68,.14)] ${phone ? '' : '[@container(max-aspect-ratio:270/100)]:hidden'}`}
            style={{ ...(phone ? { left: '39.4cqh' } : { right: 'min(285.2cqh, calc(100cqw - 72cqh))' }), top: '15.2%', width: '70cqh', height: '32%', padding: '0 7cqh' }} data-lingo-hello={code}>
            <span key={hello} ref={line} className="block whitespace-nowrap font-black leading-tight text-[#1F2A44]" style={{ fontSize: '7.6cqh' }} lang={code} dir="auto">{hello}</span>
            <span className="block font-bold leading-tight text-[#1F2A44]" style={{ fontSize: '5.4cqh', marginTop: '2cqh' }}>Let’s learn together!</span>
            {/* The tail, toward the mascot. */}
            <span className="absolute bg-white" style={{ right: '9cqh', bottom: '-5cqh', width: '7cqh', height: '7cqh', clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }} />
            <span className="absolute leading-none" style={{ right: '-4cqh', top: '-5cqh', fontSize: '11cqh' }}>🌸</span>
        </span>
    );
}

/**
 * The course's scene with, on its left, the journey line and Continue Learning with the lesson it opens. No
 * name greeting (asked 2026-10-29, so the scene's "Let's learn together!" bubble shows clearly).
 */
function Hero({ dash }) {
    const course = dash.course?.name || 'English';
    const next = dash.resume || dash.plan?.today?.lessons?.find((l) => l.status !== 'completed' && l.open);
    const to = next ? `/linguistic?lesson=${next.id}` : '/linguistic';
    return (
        <section data-lingo-welcome aria-label="Welcome"
            className="relative flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(100deg,#fff6ee_0%,#fdeee4_28%,#f7eef1_48%,#eef1f8_70%)] shadow-[0_12px_32px_rgba(31,42,68,.12)] lg:block lg:h-[clamp(250px,16vw,300px)]">
            {/* The scene (cut from the picture), fading into the sky on its left; the level card on it. */}
            {/* Side by side from a laptop's width (2026-11-03: was from a tablet's, where the picture was cut to its right part and the bubble fell outside it). */}
            <div className="relative order-first aspect-[2/1] w-full overflow-hidden [container-type:size] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[min(70%,calc(clamp(250px,16vw,300px)*4.82))]">
                {/* A phone: a taller crop around the bubble and the mascot (not the drawn card), unfaded. Wider: the whole scene from the right, fading in at its left edge. */}
                <img src={`${ART}/hero-art.png?v=5`} alt="" draggable="false"
                    className="absolute inset-0 h-full w-full select-none object-cover object-[31%_50%] lg:object-right lg:[-webkit-mask-image:linear-gradient(90deg,transparent_0%,#000_7%)] lg:[mask-image:linear-gradient(90deg,transparent_0%,#000_7%)]" />
                <span className="lg:hidden"><Bubble code={dash.course?.code || 'en'} phone /></span>
                <span className="hidden lg:block"><Bubble code={dash.course?.code || 'en'} /><LevelBadge dash={dash} overlay /></span>
            </div>
            <div className="relative z-10 flex h-full flex-col justify-center p-5 sm:p-7 lg:max-w-[30%] lg:py-5 lg:pl-[3%] lg:pr-0">
                <h1 className="text-[clamp(1.35rem,2vw,2rem)] font-black leading-tight tracking-tight text-[#14213D]" data-lingo-welcome-line>
                    Let’s continue your <span className="text-[#F26B1D]">{course}</span> learning journey!
                </h1>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Link to={to} data-lingo-continue
                        className="group inline-flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl bg-gradient-to-b from-[#ff8a3d] to-[#f35b0f] py-2 pr-4 pl-2.5 text-base font-extrabold xl:min-h-14 xl:text-lg text-white shadow-[0_10px_22px_rgba(243,91,15,.35),inset_0_2px_0_rgba(255,255,255,.3)] transition-transform hover:-translate-y-0.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#f35b0f]"><Play size={18} fill="currentColor" className="ml-0.5" /></span>
                        Continue Learning
                        <ChevronRight size={20} strokeWidth={3} className="transition-transform group-hover:translate-x-0.5" />
                    </Link>
                </div>
            </div>
            <div className="relative px-5 pb-5 sm:px-7 lg:hidden"><LevelBadge dash={dash} /></div>
        </section>
    );
}

/*
 * The four doors (2026-11-05, as the user's picture: "make it like this"): soft cards in their colour — its picture
 * on the left, its name and what it is for, a round arrow in its colour on the right — four in a row on a laptop, two
 * by two on a tablet; on a phone, a row of four round buttons with the same pictures, each name under it. (Before:
 * picture cards hung from the scene by two strings, 2026-10-29; the Start door went 2026-11-05.)
 */
const DOORS = [
    { id: 'learn', to: '/linguistic', label: 'Learn: study new words and sentences', name: 'Learn', sub: 'Study new words & sentences', tint: ['#F1FBEA', '#E4F6D9'], edge: '#CDEDBB', ink: '#2FB52F', arrow: ['#46C746', '#22A322'] },
    { id: 'writing', to: '/linguistic/writing', label: 'Write: practise writing', name: 'Write', sub: 'Practice writing', tint: ['#EEF6FF', '#E1EFFE'], edge: '#C3DDF8', ink: '#1A84F0', arrow: ['#3B98F5', '#1477E0'] },
    { id: 'practice', to: '/linguistic/practice', label: 'Practice: solve exercises and improve', name: 'Practice', sub: 'Solve exercises & improve', tint: ['#FFF5EA', '#FFEBD8'], edge: '#F9D7B2', ink: '#F2994A', arrow: ['#FFA43A', '#F2861C'] },
    { id: 'badges', to: '/linguistic/badges', label: 'Certificates: view your progress and awards', name: 'Certificates', sub: 'View your progress & awards', tint: ['#F6F0FF', '#ECE2FE'], edge: '#DCCBFB', ink: '#9B4DFF', arrow: ['#A866FF', '#8A3BF0'] },
    // IELTS (2026-11-17, the user: "create the same button and add IELTS here"): its own page, like Learn.
    { id: 'ielts', to: '/linguistic/ielts', link: true, label: 'IELTS: mock tests and booking the real exam', name: 'IELTS', sub: 'Mock tests & band scores', tint: ['#FFF0F1', '#FFE2E5'], edge: '#F8C4CA', ink: '#E5484D', arrow: ['#F0636A', '#D63A41'] }
];
const line = { strokeLinecap: 'round', strokeLinejoin: 'round' };
/** Each door's picture, drawn: an open book with its ribbon, a notepad and pencil, a clipboard of ticks and a pencil, a certificate with its medal. */
const DOOR_PICS = {
    learn: (
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M6 18 Q19 13 32 19 Q45 13 58 18 L58 50 Q45 45 32 51 Q19 45 6 50 Z" fill="#E2752F" stroke="#1F3A68" strokeWidth="2.5" {...line} />
            <path d="M9 16 Q20 11 31 17 L31 47 Q20 42 9 46 Z" fill="#fff" stroke="#1F3A68" strokeWidth="2.2" {...line} />
            <path d="M33 17 Q44 11 55 16 L55 46 Q44 42 33 47 Z" fill="#fff" stroke="#1F3A68" strokeWidth="2.2" {...line} />
            {[22, 28, 34].map((y) => <path key={y} d={`M13 ${y} Q20 ${y - 3} 27 ${y}`} stroke="#9AA8BF" strokeWidth="2" fill="none" {...line} />)}
            {[22, 28, 34].map((y) => <path key={`r${y}`} d={`M37 ${y} Q44 ${y - 3} 51 ${y}`} stroke="#9AA8BF" strokeWidth="2" fill="none" {...line} />)}
            <path d="M44 12 L44 26 L47.5 23 L51 26 L51 13" fill="#F26B21" stroke="#1F3A68" strokeWidth="1.8" {...line} />
            <path d="M6 50 Q19 45 32 51 Q45 45 58 50 L58 54 Q45 49 32 55 Q19 49 6 54 Z" fill="#2E9E4F" stroke="#1F3A68" strokeWidth="2" {...line} />
        </svg>
    ),
    writing: (
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="9" y="10" width="38" height="46" rx="5" fill="#2F86E8" stroke="#1A4F9C" strokeWidth="2" />
            <rect x="13" y="15" width="30" height="37" rx="2.5" fill="#fff" />
            {[19, 25, 31, 37, 43].map((y, i) => <path key={y} d={`M17 ${y} H${i === 4 ? 30 : 39}`} stroke="#B8C7DC" strokeWidth="2.2" {...line} />)}
            <path d="M17 37 H25" stroke="#2F86E8" strokeWidth="2.6" {...line} />
            {[18, 28, 38].map((x) => <rect key={x} x={x} y="6" width="3.5" height="9" rx="1.7" fill="#5C6B80" />)}
            <g transform="rotate(40 46 34)"><rect x="41.5" y="10" width="9" height="34" rx="2" fill="#F7C531" stroke="#B5791A" strokeWidth="1.6" /><rect x="41.5" y="10" width="9" height="6" rx="2" fill="#F07A8B" /><path d="M41.5 44 L46 52 L50.5 44 Z" fill="#F4D7A8" stroke="#B5791A" strokeWidth="1.4" {...line} /><path d="M44.6 49 L46 52 L47.4 49 Z" fill="#3A3A3A" /></g>
        </svg>
    ),
    practice: (
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="9" y="11" width="38" height="47" rx="5" fill="#2F86E8" stroke="#1A4F9C" strokeWidth="2" />
            <rect x="13" y="16" width="30" height="38" rx="2.5" fill="#fff" />
            <rect x="20" y="7" width="16" height="9" rx="3" fill="#5C6B80" stroke="#3D4A5C" strokeWidth="1.4" />
            {[23, 32, 41].map((y) => <g key={y}><path d={`M16 ${y} l2.5 2.6 l4.5 -5`} stroke="#2FB52F" strokeWidth="2.6" fill="none" {...line} /><path d={`M26 ${y} H39`} stroke="#B8C7DC" strokeWidth="2.2" {...line} /></g>)}
            <g transform="rotate(40 48 36)"><rect x="43.5" y="12" width="9" height="34" rx="2" fill="#F7C531" stroke="#B5791A" strokeWidth="1.6" /><rect x="43.5" y="12" width="9" height="6" rx="2" fill="#F07A8B" /><path d="M43.5 46 L48 54 L52.5 46 Z" fill="#F4D7A8" stroke="#B5791A" strokeWidth="1.4" {...line} /><path d="M46.6 51 L48 54 L49.4 51 Z" fill="#3A3A3A" /></g>
        </svg>
    ),
    ielts: (
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="10" y="8" width="38" height="48" rx="5" fill="#E5484D" stroke="#9E2A2E" strokeWidth="2" />
            <rect x="14" y="13" width="30" height="38" rx="2.5" fill="#fff" />
            <rect x="17" y="17" width="24" height="8" rx="2" fill="#1F3A68" />
            <text x="29" y="23.4" textAnchor="middle" fontSize="6.4" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">IELTS</text>
            {[31, 37, 43].map((y, i) => <path key={y} d={`M18 ${y} H${i === 2 ? 30 : 40}`} stroke="#C9CFDA" strokeWidth="2.2" {...line} />)}
            <path d="M39 32 C39 23 57 23 57 32" fill="none" stroke="#1F3A68" strokeWidth="2.6" {...line} />
            <rect x="36.5" y="31" width="6" height="10" rx="2.5" fill="#F7C531" stroke="#1F3A68" strokeWidth="1.8" />
            <rect x="53.5" y="31" width="6" height="10" rx="2.5" fill="#F7C531" stroke="#1F3A68" strokeWidth="1.8" />
            <circle cx="47" cy="50" r="8.5" fill="#2FB52F" stroke="#1E7D1E" strokeWidth="1.8" />
            <path d="M43.2 50.2 l2.6 2.6 l4.8 -5.2" stroke="#fff" strokeWidth="2.4" fill="none" {...line} />
        </svg>
    ),
    badges: (
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="6" y="9" width="46" height="40" rx="4" fill="#7E4BE0" stroke="#4E2B9A" strokeWidth="2" />
            <rect x="10" y="13" width="38" height="32" rx="2" fill="#fff" />
            <path d="M15 19 H31" stroke="#6C4ED9" strokeWidth="3" {...line} />
            {[26, 31, 36].map((y, i) => <path key={y} d={`M15 ${y} H${i === 2 ? 28 : 40}`} stroke="#C9CFDA" strokeWidth="2.2" {...line} />)}
            <path d="M42 46 L39 60 L44.5 56.5 L47 61 L49 47 Z" fill="#E5484D" stroke="#A42B30" strokeWidth="1.4" {...line} />
            <path d="M50 46 L53 60 L47.5 56.5 L45 61 L43 47 Z" fill="#F0636A" stroke="#A42B30" strokeWidth="1.4" {...line} />
            <circle cx="46" cy="44" r="9" fill="#F7C531" stroke="#C88A12" strokeWidth="2" />
            <circle cx="46" cy="44" r="5.2" fill="#FFD95A" stroke="#E0A31F" strokeWidth="1.4" />
        </svg>
    )
};
/**
 * The four doors: Learn opens the learning path (its own page, as before); Practice, Badges and Writing are
 * tabs (asked 2026-10-29), each opening its page here, under them — pressed again, the dashboard's own cards.
 * On a phone (2026-11-05, "make it like buttons"; chose "one row of four"): four round buttons in a row, each with its
 * picture and its name under it; the open one ringed in its colour.
 */
function Doors({ tab, onTab }) {
    const navigate = useNavigate();
    return (
        <nav role="tablist" aria-label="Language Learning" className="grid grid-cols-5 gap-1 sm:grid-cols-3 sm:gap-4 xl:flex xl:gap-4" data-lingo-doors>
            {DOORS.map((d) => {
                // The open tab's door is lit; Learn and IELTS (pages of their own) never are.
                const page = d.id === 'learn' || d.link;
                const on = !page && tab === d.id;
                return (
                    <div key={d.id} className="group/door relative min-w-0 flex-1">
                        <button type="button" role={page ? 'link' : 'tab'} aria-selected={page ? undefined : on} aria-controls={page ? undefined : 'lingo-tab-panel'} aria-label={d.label} data-door={d.id} data-active={on || undefined}
                            onClick={() => (page ? navigate(d.to) : onTab(on ? 'learn' : d.id))}
                            className={`group relative block w-full rounded-2xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 sm:rounded-[22px] sm:transition-[transform,box-shadow] sm:duration-200 ${on ? '' : 'sm:group-hover/door:-translate-y-0.5'}`}
                            style={{ '--door-shadow': `0 10px 24px ${d.ink}26` }}>
                            {/* On a phone: a round button, its picture and its name under it. */}
                            <span className="flex flex-col items-center gap-1.5 py-1 sm:hidden" data-door-button>
                                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full min-[400px]:h-16 min-[400px]:w-16 shadow-[0_6px_14px_rgba(31,42,68,.14)] ring-[3px] transition-transform group-active:scale-95"
                                    style={{ background: `linear-gradient(160deg, ${d.tint[0]}, ${d.tint[1]})`, '--tw-ring-color': on ? d.ink : d.edge }} aria-hidden="true">
                                    <span className="block h-9 w-9 min-[400px]:h-11 min-[400px]:w-11" data-door-pic>{DOOR_PICS[d.id]}</span>
                                </span>
                                <span className="whitespace-nowrap text-[clamp(11px,3.4vw,13px)] font-extrabold leading-tight tracking-tight" style={{ color: on ? d.ink : '#17184a' }}>{d.name}</span>
                            </span>
                            {/* On a tablet and a laptop: the card. */}
                            <span className="relative hidden min-h-[80px] items-center gap-2.5 rounded-[22px] border-[1.5px] px-3.5 py-3 shadow-[var(--door-shadow)] sm:flex xl:min-h-[84px] xl:px-4"
                                style={{ background: `linear-gradient(135deg, ${d.tint[0]}, ${d.tint[1]})`, borderColor: d.edge }} data-door-card>
                                <span className="block h-11 w-11 shrink-0 xl:h-12 xl:w-12" data-door-pic>{DOOR_PICS[d.id]}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[18px] font-black leading-tight text-[#17184a] xl:text-[19px]">{d.name}</span>
                                    <span className="mt-0.5 block text-[12.5px] font-semibold leading-snug text-[#3b4566]">{d.sub}</span>
                                </span>
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-[0_5px_12px_rgba(0,0,0,.14)] transition-transform group-hover:translate-x-0.5" style={{ background: `linear-gradient(160deg, ${d.arrow[0]}, ${d.arrow[1]})` }} aria-hidden="true">
                                    <ChevronRight size={19} strokeWidth={3} />
                                </span>
                                {/* The open door's edge in its colour, drawn inside so the card keeps its size (2026-10-29). */}
                                <span aria-hidden="true" className={`pointer-events-none absolute inset-0 rounded-[22px] ring-inset ${on ? 'ring-2' : 'ring-0'}`} style={on ? { '--tw-ring-color': d.ink } : undefined} data-door-ring={on || undefined} />
                            </span>
                        </button>
                    </div>
                );
            })}
        </nav>
    );
}
const PAGES = { practice: lazy(() => import('./PracticeHub')), badges: lazy(() => import('./Badges')), writing: lazy(() => import('./MyWriting')) };

/** Where the five days stand on the landscape (as % of it): the marker on the road, and its label above. */
const ROAD_SPOTS = [[20.4, 74.5, 56.4], [33.0, 57.6, 39.4], [47.5, 80.0, 60.6], [61.8, 72.7, 55.2], [76.7, 80.0, 60.6]];
const CHEERS = {
    green: () => ({ icon: <span className="text-3xl leading-none">🎯</span>, title: 'Keep going!', text: 'You’re on track', bg: '#EAF8E6', ink: '#3E8E1F' }),
    orange: (p) => ({ icon: <img src={`${ART}/icon-alarm.png`} alt="" className="h-10 w-10" />, title: 'Catch up!', text: `${p.behind} lesson${p.behind === 1 ? '' : 's'} behind`, bg: '#FDEEF2', ink: '#E11D74' }),
    red: () => ({ icon: <span className="text-3xl leading-none">🔄</span>, title: 'Time is up', text: 'Choose a new time', bg: '#FFE4E4', ink: '#DC2626' })
};

/** The roadmap: the plan's day, the lessons done, how it goes, and the road over the landscape. */
/** How many of today's lessons a roadmap card shows before "+ n more". */
const TODAY_FIRST = 5;
function Roadmap({ dash }) {
    const p = dash.plan;
    // A phone (the landscape wider than its box): it glides from Start to the trophy, rests a moment at the
    // end, then cuts straight back to Start — no fade, no blank, never backwards (asked 2026-10-29). A touch or
    // a swipe takes over; the glide picks up again after a pause.
    // Not on a wider screen (nothing to scroll), nor for someone who asked for less motion.
    const sceneScroll = useRef(null);
    // Today's first five lessons; the rest behind "+ n more" (2026-11-06, the user: "show 4 or 5, hide the rest").
    const [allToday, setAllToday] = useState(false);
    useEffect(() => {
        const el = sceneScroll.current;
        if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
        let raf = 0, last = 0, pos = el.scrollLeft, held = 0, atEnd = false;
        const SPEED = 40;                                   // px a second
        const hold = () => { held = performance.now() + 3500; atEnd = false; };
        const step = (t) => {
            raf = requestAnimationFrame(step);
            const dt = last ? Math.min(64, t - last) : 0; last = t;
            const room = el.scrollWidth - el.clientWidth;
            if (room <= 2) return;                              // all of it fits: nothing to do
            if (t < held) { if (!atEnd) pos = el.scrollLeft; return; }
            // Rested at the end: back to Start in one frame.
            if (atEnd) { atEnd = false; pos = 0; el.scrollLeft = 0; held = t + 600; return; }
            pos += SPEED * dt / 1000;
            if (pos >= room) { pos = room; atEnd = true; held = t + 1500; }
            el.scrollLeft = pos;
        };
        const evs = ['pointerdown', 'touchstart', 'wheel'];
        evs.forEach((e) => el.addEventListener(e, hold, { passive: true }));
        raf = requestAnimationFrame(step);
        return () => { cancelAnimationFrame(raf); evs.forEach((e) => el.removeEventListener(e, hold)); };
    }, []);
    if (!p) return null;
    const status = planStatus(p);
    const cheer = (CHEERS[status.tone] || CHEERS.green)(p);
    const v = p.total ? Math.min(100, (p.done / p.total) * 100) : 0;
    const marks = markedDays(Math.max(1, p.days)).slice(0, ROAD_SPOTS.length);
    const today = Math.min(Math.max(1, p.day), p.days);
    const at = marks.reduce((k, d, i) => (d <= today ? i : k), 0);
    const lessons = p.today?.lessons || [];
    const left = lessons.filter((l) => l.status !== 'completed');
    return (
        <section className="rounded-[22px] bg-white p-5 shadow-[0_8px_26px_rgba(31,42,68,.08)] sm:p-6" data-plan-card={p.day}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <img src={`${ART}/icon-calendar.png`} alt="" className="h-12 w-12 shrink-0" />
                    <div className="min-w-0">
                        <h2 className="text-2xl font-black leading-tight text-[#14213D]">Your roadmap</h2>
                        <p className="mt-0.5 text-sm font-semibold text-[#5B6478]">Day {today} of {p.days} · {planLabel(p.days)} plan · {p.done}/{p.total} lessons</p>
                    </div>
                </div>
                <Link to="/linguistic/roadmap" className="flex items-center gap-2.5 rounded-2xl py-1.5 pr-3 pl-2 shadow-[0_4px_12px_rgba(225,29,116,.10)] transition-transform hover:-translate-y-0.5" style={{ background: cheer.bg }} data-plan-cheer={status.tone}>
                    {cheer.icon}
                    <span className="leading-tight">
                        <span className="block text-[15px] font-black" style={{ color: cheer.ink }}>{cheer.title}</span>
                        <span className="block text-xs font-semibold text-[#6B7280]">{cheer.text}</span>
                    </span>
                    <ChevronRight size={18} strokeWidth={3} style={{ color: cheer.ink }} />
                </Link>
            </div>
            <div className="mt-4 flex items-center gap-3">
                <div className="relative h-4 flex-1 rounded-full bg-[#E8EBF1]" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={`${p.done} of ${p.total} lessons done`}>
                    <div className="relative h-full min-w-[22px] rounded-full bg-gradient-to-r from-[#7ed957] to-[#3fae2a] shadow-[inset_0_2px_0_rgba(255,255,255,.35)] transition-[width] duration-500" style={{ width: `${v}%` }}>
                        <span className="absolute top-1/2 right-0 h-[22px] w-[22px] -translate-y-1/2 translate-x-[2px] rounded-full bg-gradient-to-b from-[#86e05f] to-[#3fae2a] shadow-[0_2px_4px_rgba(0,0,0,.2),inset_0_2px_0_rgba(255,255,255,.45)]" />
                    </div>
                </div>
                <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-[#14213D]">{p.done} / {p.total} lessons</span>
            </div>
            {/* The landscape (cut from the picture), the plan's own days on its road. */}
            {/* On a phone the whole landscape would be a thin strip (2026-10-29: "make it bigger"): it keeps a readable
                size (1000px at least, md and up the card's width), glides Start to trophy, and has a thin scrollbar to move it by hand. */}
            <div ref={sceneScroll} className="lingo-road-scroll mt-4 overflow-x-auto overflow-y-hidden rounded-2xl pb-1.5 md:pb-0" data-roadmap-scroll>
            <div className="relative w-[1000px] shrink-0 overflow-hidden md:w-full" style={{ containerType: 'inline-size', aspectRatio: '1039 / 165' }} data-roadmap-scene>
                <img src={`${ART}/roadmap-hd.jpg`} alt="" draggable="false" className="absolute inset-0 h-full w-full select-none" />
                {/* The trophy at the goal: its light behind it (a glow and slow rays), the trophy itself on top, cut from
                    the picture so it stays sharp, and sparks round it, never over it (2026-10-29). */}
                <span aria-hidden="true" className="pointer-events-none absolute" style={{ left: '90.7%', top: '16%', width: '13cqw', height: '13cqw', transform: 'translate(-50%, -50%)' }}>
                    <span className="lingo-cup-rays absolute inset-0 rounded-full" style={{ background: 'repeating-conic-gradient(from 0deg, rgba(255,230,140,.55) 0deg 7deg, rgba(255,230,140,0) 7deg 22deg)', maskImage: 'radial-gradient(circle, #000 18%, transparent 66%)', WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 66%)' }} />
                    <span className="lingo-cup-glow absolute inset-[12%] rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,240,170,.95) 0%, rgba(255,205,70,.6) 35%, rgba(255,190,40,0) 70%)' }} />
                </span>
                <img src={`${ART}/cup.png`} alt="" draggable="false" className="pointer-events-none absolute select-none drop-shadow-[0_0_6px_rgba(255,200,60,.65)]" style={{ left: '88.306%', top: '0%', width: '4.812%', height: '34.09%' }} />
                {[[86.6, 6, 0], [95.2, 4, .5], [96, 24, 1], [85.6, 25, 1.4], [94.1, 33, .8], [87.4, 33, 1.7]].map(([x, y, delay], k) => (
                    <span key={k} aria-hidden="true" className="lingo-spark pointer-events-none absolute leading-none text-[#fff6cc]" style={{ left: `${x}%`, top: `${y}%`, fontSize: k % 2 ? '1.2cqw' : '1.6cqw', transform: 'translate(-50%, -50%)', animationDelay: `${delay}s` }}>✦</span>
                ))}
                {marks.map((d, i) => {
                    const [x, y, ly] = ROAD_SPOTS[i];
                    const state = i < at ? 'passed' : i === at ? 'today' : 'ahead';
                    return (
                        <span key={i} data-road-day={d} data-state={state}>
                            <span className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-extrabold whitespace-nowrap shadow-[0_2px_5px_rgba(0,0,0,.18)] ${state === 'today' ? 'bg-gradient-to-b from-[#8b5cf6] to-[#6d28d9] text-white' : 'bg-white text-[#1F2A44]'}`}
                                style={{ left: `${x}%`, top: `${ly}%`, width: '7.6%', height: '16.4%', fontSize: 'clamp(10px, 1.45cqw, 15px)' }}>Day {d}</span>
                            <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.25)]"
                                style={{ left: `${x}%`, top: `${y}%`, width: state === 'today' ? '3.3%' : '2.6%', aspectRatio: '1', border: `${state === 'today' ? 0.75 : 0.6}cqw solid ${state === 'today' ? '#6d28d9' : state === 'passed' ? '#c4b5fd' : '#9aa3ae'}` }} />
                        </span>
                    );
                })}
            </div>
            </div>
            {/* Today's lessons, as before. */}
            <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-[#9CA3AF]">{left.length ? `Today: ${left.length} lesson${left.length === 1 ? '' : 's'} to do` : 'Today’s lessons are done!'}</p>
            <ul className="mt-1.5 space-y-1" data-plan-today-list>
                {(allToday ? lessons : lessons.slice(0, TODAY_FIRST)).map((l) => {
                    const done = l.status === 'completed';
                    const row = (
                        <>
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: done ? COLORS.green.face : COLORS.blue.light }}>{done && <Check size={14} strokeWidth={4} className="text-white" />}</span>
                            <span className={`min-w-0 flex-1 truncate text-[15px] font-bold ${done ? 'text-[#AFAFAF] line-through' : 'text-[#4b4b4b]'}`}>{l.title}</span>
                        </>
                    );
                    return <li key={l.id}>{!done && l.open ? <Link to={`/linguistic/${l.module}/${l.id}`} className="-mx-2 flex items-center gap-2.5 rounded-xl px-2 py-1 hover:bg-[#F7F7F7]" data-plan-today={l.id}>{row}<ChevronRight size={16} className="shrink-0 text-[#AFAFAF]" /></Link> : <span className="flex items-center gap-2.5 py-1" data-plan-today={l.id}>{row}</span>}</li>;
                })}
            </ul>
            {lessons.length > TODAY_FIRST && (
                <button type="button" onClick={() => setAllToday((x) => !x)} aria-expanded={allToday} className="mt-1 inline-flex min-h-9 items-center gap-1 text-sm font-bold text-[#6B7280] hover:text-[#374151]" data-plan-today-more>
                    {allToday ? 'Show less' : `+ ${lessons.length - TODAY_FIRST} more`} <ChevronRight size={15} className={`transition-transform ${allToday ? '-rotate-90' : 'rotate-90'}`} />
                </button>
            )}
            <Link to="/linguistic/roadmap" className="mt-2 flex min-h-10 items-center gap-1 text-sm font-extrabold text-indigo-600 hover:text-indigo-700" data-see-roadmap>See in detail <ArrowRight size={16} /></Link>
        </section>
    );
}

/*
 * The cards under the roadmap, as the reference picture (2026-10-29, "completely like the one in the second
 * image"): white cards, each headed by its picture, the title's last word in green, a line under it and a green
 * link; the pictures (globe, medals, flags, notepad, gift) cut from that picture.
 */
const GREEN = '#1E8E3E';
const CARD2 = 'relative flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_8px_26px_rgba(31,42,68,.08)] sm:p-6';
const GREEN_LINK = 'inline-flex shrink-0 items-center gap-1 text-[14px] font-bold hover:opacity-80';
const ROW = 'rounded-2xl bg-white shadow-[0_2px_10px_rgba(31,42,68,.08)] ring-1 ring-slate-100';
const Pic = ({ name, className = '' }) => <img src={`${ART}/dash-${name}.png`} alt="" draggable="false" className={`select-none object-contain ${className}`} />;
/** A green bar, as the picture's. */
const GreenBar = ({ value, label, className = '' }) => (
    <span className={`block h-2.5 overflow-hidden rounded-full bg-[#E9ECEF] ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <span className="block h-full rounded-full bg-gradient-to-r from-[#2EAA4A] to-[#7AD66B] transition-[width] duration-700" style={{ width: `${value}%` }} />
    </span>
);
/** A card's head: its picture, the title (last word green), a line under it, a link on the right. */
const CardHead = ({ pic, title, sub, action }) => {
    const words = title.split(' '), last = words.pop();
    return (
        <div className="mb-4 flex items-start gap-3.5">
            <Pic name={pic} className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
            <div className="min-w-0 flex-1">
                <h2 className="text-[19px] font-black leading-tight text-[#14213D] sm:text-[22px]">{words.join(' ')} <span style={{ color: GREEN }}>{last}</span></h2>
                {sub && <p className="mt-0.5 text-[13px] font-medium text-slate-500 sm:text-sm">{sub}</p>}
            </div>
            {action}
        </div>
    );
};
const Go = ({ to, children, ...rest }) => <Link to={to} className={GREEN_LINK} style={{ color: GREEN }} {...rest}>{children} <ArrowRight size={16} strokeWidth={2.6} /></Link>;

/** Each skill: lessons done and the average quiz score; a row opens the path at that skill. */
function Skills({ dash }) {
    const rows = MODULE_ORDER.map((id) => dash.modules.find((m) => m.id === id)).filter((m) => m && m.total);
    if (!rows.length) return null;
    return (
        <section className={CARD2} data-lingo-skills>
            <CardHead pic="h-skills" title="Your skills" sub="Track your learning progress" action={<Go to="/linguistic/sections">View All</Go>} />
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {rows.map((m) => {
                    const meta = MODULES[m.id], Icon = meta.icon, v = pct(m.completed, m.total);
                    return (
                        <li key={m.id} data-skill={m.id}>
                            <Link to={`/linguistic?unit=${m.id}`} className="group flex items-center gap-4 py-4 hover:bg-slate-50/60">
                                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6EC] text-[#1F6F3A]"><Icon size={28} strokeWidth={2} /></span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-baseline justify-between gap-2">
                                        <span className="truncate text-base font-bold text-[#14213D]">{meta.short}</span>
                                        <span className="shrink-0 text-base font-black tabular-nums" style={{ color: GREEN }}>{v}%</span>
                                    </span>
                                    <span className="block text-[13px] text-slate-500">{m.completed} / {m.total} lessons{m.average != null && <> · {m.average}% average</>}</span>
                                    <GreenBar value={v} className="mt-2" label={`${meta.short}: ${m.completed} of ${m.total} lessons`} />
                                </span>
                                <ChevronRight size={20} strokeWidth={2.6} className="shrink-0 text-[#14213D] transition-transform group-hover:translate-x-0.5" />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/** The two certificates (2026-11-18): Beginner and Advanced — a medal each, the lessons done, and the certificate once earned. */
const MEDALS = ['m-gold', 'm-silver', 'm-bronze'];
function Levels({ dash }) {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const download = async (level) => {
        if (!(await ensureDriveLinked(CERT_DRIVE_REASON))) return;
        setBusy(level); setError('');
        linguisticApi.certificatePdf(level).then((blob) => downloadWithDrive(blob, `${dash.course?.name || 'English'}_${levelOf(level).label}_Certificate.pdf`, { title: 'Certificate', reason: CERT_DRIVE_REASON })).catch((e) => { if (!isWalletCancel(e)) setError(e.message); }).finally(() => setBusy(''));
    };
    return (
        <section className={CARD2} data-lingo-levels>
            <CardHead pic="h-levels" title="Levels & certificates" sub="Complete levels and earn certificates" action={<Go to="/linguistic/badges">All</Go>} />
            <ul className="space-y-3">
                {(dash.certs || []).map((l, i) => {
                    return (
                        <li key={l.level} className={`${ROW} flex items-center gap-3 p-3 pr-2`} data-level-row={l.level}>
                            <Pic name={MEDALS[i] || 'm-bronze'} className={`h-14 w-14 shrink-0 ${l.certificate || l.completed ? '' : 'opacity-90'}`} />
                            <Link to="/linguistic/badges" className="group flex min-w-0 flex-1 items-center gap-2">
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-baseline justify-between gap-2">
                                        <span className="truncate text-[15px] font-bold text-[#14213D]">{l.label} <span style={{ color: GREEN }}>· {sectionsText(l.sections)}</span></span>
                                        <span className="shrink-0 text-[13px] tabular-nums text-slate-600">{l.completed} / {l.total}</span>
                                    </span>
                                    <GreenBar value={pct(l.completed, l.total)} className="mt-2" label={`${l.label}: ${l.completed} of ${l.total} lessons`} />
                                </span>
                                <ChevronRight size={20} strokeWidth={2.6} className="shrink-0 text-[#14213D] transition-transform group-hover:translate-x-0.5" />
                            </Link>
                            {l.certificate && (
                                <button type="button" onClick={() => download(l.level)} disabled={busy === l.level} data-certificate={l.level}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-60" style={{ background: GREEN }}>
                                    <Download size={14} /> {busy === l.level ? '…' : 'PDF'}
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
        </section>
    );
}

/** The three ways of knowing a language (2026-10-28), and the skill of the course that grows each. */
const KNOWS = [
    { id: 'speak', label: 'Speak', icon: Mic, color: 'orange' },
    { id: 'write', label: 'Write', icon: PenLine, color: 'purple' },
    { id: 'read', label: 'Read', icon: BookOpen, color: 'blue' }
];

/**
 * The languages they speak, write and read, all in one pop-up (2026-12-16, the user: "only one popup, don't give it again
 * and again"): every language a row, a tick for Speak, Write and Read beside it, and one Save — at least one of each.
 * `required` (2026-12-16, "we must know their language knowledge before they start"): asked by itself while they are
 * not known — right after the start screens, before the dashboard is shown (2026-12-17) — with no Close or Cancel.
 * The translation language chosen on the start screens is ticked to begin with, to change.
 */
const findLanguage = (q, l) => !q.trim() || [l.name, l.native].some((n) => String(n || '').toLowerCase().includes(q.trim().toLowerCase()));
const KNOWS_GRID = 'grid grid-cols-[minmax(0,1fr)_repeat(3,3.5rem)] items-center gap-1 sm:grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)]';
// `alone` (2026-12-17, the user: "don't show the dashboard first — ask the questions, then show the dashboard"): asked by
// the section itself (LingoShell.jsx) before any page of it is drawn, on a plain page with nothing behind it.
export function KnowsSheet({ dash, onClose, onSaved, required = false, alone = false }) {
    const helper = dash.languageChosen && dash.language?.code;
    const first = (id) => dash.knows?.[id] || (helper ? [helper] : []);
    const [picked, setPicked] = useState(() => ({ speak: first('speak'), write: first('write'), read: first('read') }));
    const [find, setFind] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // English first, then their translation language, then the rest as the section lists them.
    const all = dash.languages || [], top = ['en', helper].filter(Boolean);
    const list = [...top.map((c) => all.find((l) => l.code === c)).filter(Boolean), ...all.filter((l) => !top.includes(l.code))];
    const toggle = (id, code) => setPicked((p) => ({ ...p, [id]: p[id].includes(code) ? p[id].filter((c) => c !== code) : [...p[id], code] }));
    const missing = KNOWS.filter((k) => !picked[k.id].length);
    const close = required ? () => {} : onClose;
    const save = () => { setBusy(true); setError(''); linguisticApi.setKnows(picked).then(onSaved).catch((e) => { setError(e.message); setBusy(false); }); };
    return createPortal(
        <div className={`lingo fixed inset-0 z-[90] flex items-center justify-center p-4 ${alone ? 'bg-[#F7F7F7]' : 'bg-black/40'}`} onClick={close} data-knows-required={required || undefined} data-knows-alone={alone || undefined}>
            <div className="lingo-pop flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="lingo-knows" data-knows-sheet="all">
                <div className="mb-3 flex shrink-0 items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[#AFAFAF]">Your languages</p>
                        <h2 id="lingo-knows" className="text-xl font-extrabold leading-tight text-[#3c3c3c]">Which languages do you speak, write and read?</h2>
                        <p className="mt-1 text-sm font-semibold text-[#777]">{required ? 'Before you start, tell us the languages you already know. ' : ''}Tick every one that fits.</p>
                    </div>
                    {!required && <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#AFAFAF] hover:bg-[#F7F7F7]"><X size={22} strokeWidth={3} /></button>}
                </div>
                <label className="relative mb-3 block shrink-0">
                    <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#AFAFAF]" aria-hidden="true" />
                    <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search languages" aria-label="Search languages"
                        className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-white py-2.5 pl-11 pr-4 text-[16px] font-semibold text-[#4b4b4b] placeholder:text-[#AFAFAF] focus:border-[#84D8FF] focus:outline-none" />
                </label>
                {/* The table: the heading stays on top while the languages scroll under it. */}
                <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border-2 border-[#F0F0F0]" data-knows-table>
                    <div className={`${KNOWS_GRID} sticky top-0 z-10 border-b-2 border-[#F0F0F0] bg-white px-3 py-2`}>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#AFAFAF]">Language</span>
                        {KNOWS.map(({ id, label, icon: Icon, color }) => (
                            <span key={id} className="flex flex-col items-center text-center text-[12px] font-extrabold" style={{ color: COLORS[color].ink }} data-knows-col={id}>
                                <Icon size={18} strokeWidth={2.5} aria-hidden="true" />
                                {label}<span className="tabular-nums text-[11px] text-[#AFAFAF]">{picked[id].length} chosen</span>
                            </span>
                        ))}
                    </div>
                    {list.filter((l) => findLanguage(find, l)).map((l) => (
                        <div key={l.code} className={`${KNOWS_GRID} border-b border-[#F4F4F4] px-3 py-2 last:border-b-0`} data-knows-language={l.code}>
                            <span className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#AFAFAF] text-[13px] font-black text-white" lang={l.code}>{l.code === 'en' ? 'En' : langOf(l.code).mark}</span>
                                <span className="min-w-0">
                                    <span className="block truncate text-[15px] font-extrabold text-[#3c3c3c]" lang={l.code} dir="auto">{l.native}</span>
                                    <span className="block truncate text-xs font-semibold text-[#777]">{l.name}</span>
                                </span>
                            </span>
                            {KNOWS.map(({ id, label, color }) => {
                                const on = picked[id].includes(l.code);
                                return (
                                    <button key={id} type="button" onClick={() => toggle(id, l.code)} aria-pressed={on} aria-label={`${label}: ${l.name}`} data-knows-tick={`${l.code}:${id}`}
                                        className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border-2 transition-colors"
                                        style={on ? { background: COLORS[color].face, borderColor: COLORS[color].edge, color: '#fff' } : { borderColor: '#E5E5E5', color: 'transparent' }}>
                                        <Check size={20} strokeWidth={3.5} />
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
                {error && <p className="mt-3 shrink-0 text-sm font-bold" style={{ color: COLORS.red.ink }} role="alert">{error}</p>}
                {!error && missing.length > 0 && <p className="mt-3 shrink-0 text-sm font-semibold text-[#777]" data-knows-missing>Tick at least one language for {missing.map((k) => k.label).join(', ')}.</p>}
                <div className="mt-4 flex shrink-0 gap-3">
                    {!required && <Chunky variant="ghost" color="blue" onClick={onClose} className="flex-1" disabled={busy}>Cancel</Chunky>}
                    <Chunky color="green" onClick={save} disabled={busy || missing.length > 0} className="flex-1" data-knows-save>{busy ? 'Saving…' : 'Save'}</Chunky>
                </div>
            </div>
        </div>,
        document.body
    );
}

/**
 * The languages the student speaks, writes and reads (asked last on the start screens, 2026-10-28): how many
 * and which, for each; a row (or Change) opens the questions again.
 */
/*
 * Each row's picture says what the row is (2026-12-16, the user): a microphone for Speak and a pen for Write, on a
 * cream tile like the book's. The UK and India flags were here, cut from the reference picture in its order — they
 * read as "English" and "Hindi", whatever the student chose.
 */
const KNOW_ICON = { speak: Mic, write: PenLine };
const KnowPic = ({ id }) => {
    const Icon = KNOW_ICON[id];
    if (!Icon) return <Pic name="f-book" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />;
    return (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center sm:h-14 sm:w-14" aria-hidden="true" data-knows-pic={id}>
            <span className="flex h-[86%] w-[86%] items-center justify-center rounded-[22%] bg-gradient-to-b from-[#FFFDF8] to-[#EFE3CF] shadow-[0_2px_5px_rgba(80,50,20,.22),inset_0_1px_0_#fff]">
                <Icon className="h-[58%] w-[58%] text-[#7A4A1E]" strokeWidth={2.3} />
            </span>
        </span>
    );
};
function KnowsCard({ dash, onSaved }) {
    const [open, setOpen] = useState(false);
    const name = (code) => (dash.languages || []).find((l) => l.code === code) || { code, name: langOf(code).name, native: langOf(code).name };
    return (
        <section className={CARD2} data-lingo-knows>
            <CardHead pic="h-lang" title="Your languages" sub="Learn, practise and explore new languages"
                action={dash.knows && <button type="button" onClick={() => setOpen(true)} className={GREEN_LINK} style={{ color: GREEN }} data-knows-change>Change <ArrowRight size={16} strokeWidth={2.6} /></button>} />
            {/* The rows right under the heading (2026-11-18, the user's picture: a big gap above them when the card is
                as tall as the Skills card beside it). */}
            <div className="flex flex-1 items-start gap-2">
                {dash.knows ? (
                    <ul className="relative z-10 min-w-0 flex-1 space-y-3">
                        {KNOWS.map((k) => {
                            const list = dash.knows[k.id] || [];
                            return (
                                <li key={k.id} data-knows-row={k.id} data-count={list.length}>
                                    <button type="button" onClick={() => setOpen(true)} className={`${ROW} group flex w-full items-center gap-3 p-3 text-left hover:ring-emerald-200`}>
                                        <KnowPic id={k.id} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[15px] font-bold text-[#14213D]">{k.label} · <span className="tabular-nums">{list.length} language{list.length === 1 ? '' : 's'}</span></span>
                                            <span className="mt-1.5 flex flex-wrap gap-1.5">
                                                {list.map((code, i) => (
                                                    <span key={code} className={`rounded-lg px-2.5 py-0.5 text-[13px] font-semibold ${i ? 'bg-[#EEF0F2] text-[#14213D]' : 'bg-[#E3F4E6] text-[#1F6F3A]'}`} lang={code}>{name(code).native}</span>
                                                ))}
                                            </span>
                                        </span>
                                        <ChevronRight size={20} strokeWidth={2.6} className="shrink-0 text-[#14213D] transition-transform group-hover:translate-x-0.5" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start gap-3 self-start" data-knows-ask>
                        <p className="text-sm font-medium text-slate-600">Tell us which languages you speak, write and read: they are kept here, with the one you are learning.</p>
                        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(30,142,62,.3)] hover:brightness-105" style={{ background: GREEN }} data-knows-start>Tell us <ArrowRight size={16} strokeWidth={2.6} /></button>
                    </div>
                )}
                {/* The globe on its books was here (removed 2026-11-04, the user: "remove this"). */}
            </div>
            {open && <KnowsSheet dash={dash} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onSaved(); }} />}
        </section>
    );
}

/*
 * The row under the three cards (redesigned 2026-10-29, "clean and clear"), in their style: the course (or the
 * level test), the mistakes to fix, and today's quests — side by side on a wide screen.
 */
const QUEST_LESSONS = 2;
function CourseCard({ dash }) {
    const other = dash.course && dash.course.code !== 'en';
    const placed = dash.placement;
    const body = other
        ? { tag: 'Featured course', title: `${dash.course.name} course`, text: `Words and sentences, Beginner to Advanced, taught in ${dash.language?.name || 'Kannada'}.`, to: '/linguistic', link: 'Start learning' }
        : !placed
            ? { tag: 'Your level', title: 'Find your level', text: 'A 15-question test, about 5 minutes. Start where you belong.', to: '/linguistic/placement', link: 'Take the test' }
            : { tag: 'Your level', title: `${placed.chosen ? 'You chose' : 'Placed at'} ${levelOf(placed.level).label}`, text: placed.chosen ? 'Not sure? The placement test finds your level.' : `${placed.score}/${placed.total} on the placement test.`, to: '/linguistic/placement', link: placed.chosen ? 'Take the test' : 'Retake' };
    return (
        <section className={`${CARD2} !h-auto gap-4 !p-4 sm:!flex-row sm:items-center sm:!p-6`} data-lingo-course>
            <div className="min-w-0 sm:flex-1">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: GREEN }}>{body.tag}</p>
                <h2 className="mt-1 text-lg font-black leading-tight text-[#14213D] sm:text-xl">{body.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">{body.text}</p>
            </div>
            <Link to={body.to} className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-bold text-white bg-gradient-to-b from-[#ff8a3d] to-[#f35b0f] shadow-[0_8px_18px_rgba(243,91,15,.35)] hover:brightness-110 sm:w-auto">{body.link} <ArrowRight size={18} strokeWidth={2.6} /></Link>
        </section>
    );
}
function MistakesBox({ dash }) {
    const n = dash.mistakes || 0;
    return (
        <section className={`${CARD2} !h-auto gap-4 !p-4 sm:!flex-row sm:items-center sm:!p-3 sm:!pr-6`} data-mistakes={n}>
            <Pic name="notes" className="mx-auto h-32 w-auto max-w-full shrink-0 sm:mx-0 sm:w-[34%] sm:max-w-[200px]" />
            <div className="min-w-0 sm:flex-1">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: GREEN }}>Practice</p>
                <h2 className="mt-1 text-lg font-black leading-tight text-[#14213D] sm:text-xl">{n ? `${n} mistake${n === 1 ? '' : 's'} to fix` : 'No mistakes to fix'}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">{n ? 'Practise them until you get them right.' : 'Wrong answers come here to practise.'}</p>
            </div>
            {n > 0
                ? <Link to="/linguistic/review" className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl border-2 bg-white px-8 text-[15px] font-bold hover:bg-emerald-50 sm:w-auto" style={{ borderColor: GREEN, color: GREEN }}>Fix now <ChevronRight size={18} strokeWidth={2.8} /></Link>
                : <p className="inline-flex items-center gap-1.5 text-[15px] font-bold" style={{ color: GREEN }}><Check size={18} strokeWidth={3} /> All clear</p>}
        </section>
    );
}
function QuestsBox({ dash }) {
    const goal = dash.dailyGoal || 30;
    const rows = [
        { icon: Zap, title: `Earn ${goal} XP`, value: dash.today?.xp || 0, goal },
        { icon: BookOpen, title: `Complete ${QUEST_LESSONS} lessons`, value: dash.today?.lessons || 0, goal: QUEST_LESSONS },
        { icon: Target, title: 'Do the daily challenge', value: dash.daily?.done ? 1 : 0, goal: 1, to: '/linguistic/daily' }
    ];
    return (
        <section className={CARD2} data-quests>
            {/* The gift box was here, at the top right (removed 2026-11-04, the user: "remove this"). */}
            <div className="relative sm:pr-[24%]"><CardHead pic="h-quests" title="Daily quests" sub="Complete daily goals and earn rewards" /></div>
            <ul className="relative space-y-4">
                {rows.map((r) => {
                    const v = Math.min(100, Math.round((r.value / r.goal) * 100));
                    const ok = r.value >= r.goal;
                    const inner = (
                        <>
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6EC]" style={{ color: GREEN }}><r.icon size={28} strokeWidth={2.2} /></span>
                            <span className="min-w-0 flex-1">
                                <span className={`block truncate text-base font-bold ${ok ? 'text-slate-400 line-through' : 'text-[#14213D]'}`}>{r.title}</span>
                                <span className="mt-1.5 flex items-center gap-3">
                                    <GreenBar value={Math.max(v, 4)} className="flex-1" label={`${r.title}: ${r.value} of ${r.goal}`} />
                                    <span className="w-12 shrink-0 text-right text-sm tabular-nums text-slate-600">{Math.min(r.value, r.goal)} / {r.goal}</span>
                                </span>
                            </span>
                            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-[0_3px_10px_rgba(31,42,68,.12)] ring-1 ring-slate-100 ${ok ? 'text-white' : 'bg-white'}`} style={ok ? { background: GREEN } : { color: GREEN }}>
                                {ok ? <Check size={22} strokeWidth={3} /> : <Gift size={24} strokeWidth={2.2} />}
                            </span>
                        </>
                    );
                    return <li key={r.title}>{r.to && !ok ? <Link to={r.to} className="-mx-2 flex items-center gap-3.5 rounded-xl px-2 hover:bg-slate-50">{inner}</Link> : <div className="flex items-center gap-3.5">{inner}</div>}</li>;
                })}
            </ul>
        </section>
    );
}

export default function Dashboard() {
    const { dash, reload } = useOutletContext();
    // Which door is open, in the address (?tab=practice), so Back and a reload keep it.
    const [params, setParams] = useSearchParams();
    const tab = ['practice', 'badges', 'writing'].includes(params.get('tab')) ? params.get('tab') : 'learn';
    // A door tapped (2026-11-12, "it should automatically scroll down and show"): the page goes down to what it opened,
    // after the layout's jump to the top that every change of address makes (StudentLayout ScrollReset).
    const tapped = useRef(false);
    const setTab = (id) => { tapped.current = true; setParams(id === 'learn' ? {} : { tab: id }); };
    useEffect(() => {
        if (!tapped.current) return undefined;
        tapped.current = false;
        const frame = requestAnimationFrame(() => document.getElementById('lingo-tab-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        return () => cancelAnimationFrame(frame);
    }, [tab]);
    const Page = PAGES[tab];
    // As the reference picture (2026-10-29): the greeting and scene, the four doors, then the roadmap on the
    // left (about three fifths) beside the languages and the skills. The rest of the dashboard's cards —
    // the level test, mistakes, quests, levels and certificates — follow underneath, as before.
    return (
        <div className="min-w-0 space-y-6 overflow-x-clip" data-lingo-dashboard>
            <Hero dash={dash} />
            <Doors tab={tab} onTab={setTab} />
            {/* The open tab's page: Learn is the dashboard's own cards; the others, their pages, here. */}
            <div id="lingo-tab-panel" role="tabpanel" className="scroll-mt-24 space-y-6" data-lingo-tab={tab}>
                {Page ? <Suspense fallback={<Loading label="Opening…" />}><Page key={`${dash.language?.code || 'kn'}:${dash.course?.code || 'en'}`} /></Suspense> : (
                    <>
                    {/* The roadmap across the whole row; under it the languages, the skills and the levels, side by side. */}
                    <div data-lingo-dashboard-cards><Roadmap dash={dash} /></div>
                    <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]" data-lingo-dashboard-trio>
                        <KnowsCard dash={dash} onSaved={reload} />
                        <Skills dash={dash} />
                        <div className="min-w-0 md:col-span-2 xl:col-span-1"><Levels dash={dash} /></div>
                    </div>
                    {/* As the picture: the course and the mistakes, one over the other, beside today's quests. */}
                    <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" data-lingo-dashboard-more>
                        <div className="flex min-w-0 flex-col gap-5 xl:[&>*]:flex-1">
                            <CourseCard dash={dash} />
                            <MistakesBox dash={dash} />
                        </div>
                        <QuestsBox dash={dash} />
                    </div>
                    </>
                )}
            </div>
        </div>
    );
}
