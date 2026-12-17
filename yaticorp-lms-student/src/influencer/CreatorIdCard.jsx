/**
 * The approved creator's ID card (2026-12-12): small at the top of the studio overview, large on the Profile page.
 * An obsidian card (graphite, brushed texture, a Yaticorp-blue glow, an ice hairline and a small Yaticorp ring as a
 * watermark) with their logo with a verified tick, channel name, category and city, a stable ID number, the month they were approved,
 * and the platforms they are verified on (each a link to the channel, with its follower count where we have one).
 * It tilts a little toward the pointer and a light sweeps over it on hover.
 *
 *   me — the influencer (auth.js view): profile, name, _id, decidedAt, channels [{ platform, url, followers, found }]
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { BadgeCheck, Check, Download, Link2, Loader2, MapPin, Share2 } from 'lucide-react';
import { SocialGlyph } from './CreatorPass';
import { LETTERS, RING } from './landing/logoPaths';
import { PLATFORM, compact, idNumber, channelsOf, sinceOf, downloadCard, shareCard, canShareFiles } from './cardImage';

/** Download (PNG) and, where the device can, Share — under the card, outside what is drawn. */
function CardActions({ me, large }) {
    const [busy, setBusy] = useState('');
    const [note, setNote] = useState('');
    const [canShare] = useState(canShareFiles);
    const run = async (kind) => {
        setBusy(kind); setNote('');
        try {
            if (kind === 'download') { await downloadCard(me); setNote('Saved to your downloads.'); }
            else if (!(await shareCard(me))) { await downloadCard(me); setNote('Sharing is not available here, so we saved it instead.'); }
        } catch { setNote('Could not make the image. Try again.'); }
        setBusy('');
    };
    const btn = 'inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300/40 disabled:opacity-60';
    return (
        <div className={`mt-3 flex flex-wrap items-center gap-2 ${large ? '' : 'justify-center lg:justify-start'}`}>
            <button type="button" onClick={() => run('download')} disabled={!!busy} className={`${btn} bg-slate-900 text-white hover:bg-slate-800`}>
                {busy === 'download' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download card
            </button>
            {canShare && (
                <button type="button" onClick={() => run('share')} disabled={!!busy} className={`${btn} bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50`}>
                    {busy === 'share' ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />} Share
                </button>
            )}
            <span role="status" aria-live="polite" className="text-xs text-slate-500">{note}</span>
        </div>
    );
}

function Wordmark({ className = '' }) {
    return (
        <svg viewBox="0 0 1288 229" className={className} role="img" aria-label="Yaticorp">
            <path fill="#ffffff" fillRule="evenodd" d={LETTERS} />
            <path fill="#38bdf8" fillRule="evenodd" d={RING} />
        </svg>
    );
}

/** One platform: its logo with a tick, and the count (small card) or the name and count (large card). */
function PlatformPill({ c, large }) {
    const P = PLATFORM[c.platform];
    const G = SocialGlyph[c.platform];
    if (!P || !G) return null;
    const count = typeof c.followers === 'number' ? compact(c.followers) : null;
    return (
        <li>
            <a href={c.url} target="_blank" rel="noopener noreferrer" title={`${P.label}${count ? ` · ${count} ${P.unit}` : ''} (opens a new tab)`}
                className={`flex items-center gap-2 rounded-full bg-white/[0.07] pl-0.5 font-semibold ring-1 ring-white/10 transition hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${large ? 'h-10 pr-4 text-[13px]' : 'h-7 gap-1.5 pr-2.5 text-[11px]'}`}>
                <span className={`relative flex shrink-0 items-center justify-center rounded-full text-white ${large ? 'h-9 w-9' : 'h-6 w-6'}`} style={{ background: P.bg }}>
                    <G width={large ? 17 : 12} height={large ? 17 : 12} />
                    <span className={`absolute -right-0.5 -bottom-0.5 flex items-center justify-center rounded-full bg-emerald-400 ring-1 ring-[#0f141e] ${large ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'}`}><Check size={large ? 9 : 7} strokeWidth={4} /></span>
                </span>
                {large
                    ? <span className="leading-tight">{P.label}{count && <span className="block text-[11px] font-medium text-slate-400">{count} {P.unit}</span>}</span>
                    : (count || P.label)}
            </a>
        </li>
    );
}

/**
 *   large — the big card on the Profile page: a bigger logo and name, the bio as a quote, and `stats` ([label, value])
 *           in a row; otherwise the small card in the overview.
 */
// The small card is laid out at least this wide (credit-card shape) and scaled down to fit narrower spaces, so it
// looks the same everywhere instead of squeezing its content.
const BASE = 400;
const RATIO = 1.586;

export default function CreatorIdCard({ me, large = false, stats = [], actions = true }) {
    const ref = useRef(null);
    const boxRef = useRef(null);
    const [boxW, setBoxW] = useState(0);
    useLayoutEffect(() => {
        if (large || !boxRef.current) return undefined;
        const el = boxRef.current;
        setBoxW(el.clientWidth);
        const ro = new ResizeObserver(([e]) => setBoxW(e.contentRect.width));
        ro.observe(el);
        return () => ro.disconnect();
    }, [large]);
    const innerW = Math.max(BASE, boxW);
    const scale = boxW ? Math.min(1, boxW / BASE) : 1;
    const p = me.profile || {};
    const name = p.channelName || me.name;
    const place = [p.city, p.state].filter(Boolean).join(', ');
    const since = sinceOf(me);
    const channels = channelsOf(me);
    const others = (p.otherLinks || []).filter((o) => o?.url);
    const reach = channels.reduce((n, c) => n + (typeof c.followers === 'number' ? c.followers : 0), 0);
    const bio = large ? String(p.bio || '').trim() : '';

    // A small tilt toward the pointer (mouse and pen only; none with reduced motion).
    const move = (e) => {
        if (e.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = ref.current.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        const k = large ? 0.5 : 1; // the big card tilts less
        ref.current.style.setProperty('--ry', `${(x * 10 * k).toFixed(2)}deg`);
        ref.current.style.setProperty('--rx', `${(-y * 8 * k).toFixed(2)}deg`);
        ref.current.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
    };
    const leave = () => { ['--rx', '--ry'].forEach((v) => ref.current.style.setProperty(v, '0deg')); };

    return (
        <figure aria-label={`Yaticorp creator ID for ${name}`} className="cid-wrap m-0 w-full [perspective:1200px]">
            <style>{`
                .cid { --rx: 0deg; --ry: 0deg; --gx: 50%; transform: rotateX(var(--rx)) rotateY(var(--ry)); transition: transform .5s cubic-bezier(.2,.8,.2,1), box-shadow .5s; animation: cid-in .6s cubic-bezier(.2,.8,.2,1) backwards; }
                .cid:hover { transition: transform .12s linear, box-shadow .5s; box-shadow: 0 40px 70px -30px rgba(2,6,23,.7), 0 0 0 1px rgba(255,255,255,.1) inset; }
                .cid-glare { background: radial-gradient(60% 80% at var(--gx) 0%, rgba(186,230,253,.16), transparent 60%); opacity: 0; transition: opacity .4s; }
                .cid:hover .cid-glare { opacity: 1; }
                .cid-sheen { transform: translateX(-130%) skewX(-18deg); }
                .cid:hover .cid-sheen { transform: translateX(330%) skewX(-18deg); transition: transform 1.1s cubic-bezier(.4,0,.2,1); }
                .cid-brush { background: repeating-linear-gradient(115deg, rgba(255,255,255,.028) 0 1px, transparent 1px 3px); }
                @keyframes cid-in { from { opacity: 0; transform: translateY(10px) rotateX(8deg); } }
                @media (prefers-reduced-motion: reduce) { .cid, .cid:hover { transform: none; animation: none; } .cid-sheen { display: none; } }
            `}</style>
            <div ref={boxRef} className={large ? undefined : 'relative'} style={large ? undefined : { height: (innerW / RATIO) * scale }}>
            <div className={large ? undefined : 'absolute top-0 left-0'} style={large ? undefined : { width: innerW, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <div ref={ref} onPointerMove={move} onPointerLeave={leave}
                className={`cid relative isolate flex w-full flex-col overflow-hidden text-white shadow-[0_30px_60px_-30px_rgba(2,6,23,.65)] ring-1 ring-inset ring-white/10 ${large ? 'rounded-[28px] p-6 sm:p-8' : 'aspect-[1.586/1] rounded-[22px] p-5'}`}
                style={{ background: 'radial-gradient(85% 75% at 0% 0%, rgba(0,149,218,.34), transparent 60%), radial-gradient(70% 70% at 100% 100%, rgba(125,211,252,.10), transparent 60%), linear-gradient(150deg,#141a26 0%,#0c1018 55%,#111723 100%)' }}>
                {/* Brushed texture, the ice hairline, the Yaticorp ring as a watermark, the hover light. */}
                <span aria-hidden className="cid-brush pointer-events-none absolute inset-0 -z-10" />
                <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-sky-200/70 to-transparent" />
                <svg aria-hidden viewBox="698 42 190 146" className="pointer-events-none absolute top-1/2 right-[5%] -z-10 w-[30%] -translate-y-1/2">
                    <path d={RING} fill="none" stroke="#e0f2fe" strokeOpacity=".14" strokeWidth="1.2" />
                    <path d={RING} fill="#7dd3fc" fillOpacity=".06" fillRule="evenodd" />
                </svg>
                <span aria-hidden className="cid-glare pointer-events-none absolute inset-0 -z-10" />
                <span aria-hidden className="cid-sheen pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-sky-100/20 to-transparent" />

                <div className="flex items-center justify-between gap-3">
                    <Wordmark className={large ? 'h-4 w-auto sm:h-5' : 'h-3.5 w-auto sm:h-4'} />
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/10 font-semibold whitespace-nowrap tracking-[0.16em] text-emerald-300 uppercase ring-1 ring-emerald-300/25 ${large ? 'px-3 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]'}`}>
                        <BadgeCheck size={large ? 14 : 12} /> Verified creator
                    </span>
                </div>

                <div className={`flex min-w-0 items-center ${large ? 'mt-8 gap-5' : 'mt-auto gap-3.5 pt-3'}`}>
                    <div className="relative shrink-0">
                        <div className={`overflow-hidden bg-white ring-1 ring-white/20 shadow-[0_8px_24px_-8px_rgba(0,0,0,.6)] ${large ? 'h-20 w-20 rounded-3xl sm:h-24 sm:w-24' : 'h-14 w-14 rounded-2xl sm:h-16 sm:w-16'}`}>
                            {p.logo ? <img src={p.logo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                                : <span className="flex h-full w-full items-center justify-center text-2xl font-semibold text-sky-700">{(name || '?')[0].toUpperCase()}</span>}
                        </div>
                        <span className={`absolute -right-1.5 -bottom-1.5 flex items-center justify-center rounded-full bg-emerald-500 ring-2 ring-[#0f141e] ${large ? 'h-7 w-7' : 'h-5 w-5'}`} title="Approved partner"><Check size={large ? 15 : 12} strokeWidth={3} /></span>
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className={`truncate font-semibold tracking-[0.2em] text-sky-200/70 uppercase ${large ? 'text-[11px]' : 'text-[10px]'}`}>{p.category || 'Creator partner'}</p>
                        <p className={`mt-0.5 line-clamp-2 leading-tight font-semibold tracking-tight ${large ? 'text-2xl sm:text-[28px]' : 'text-[17px] sm:text-lg'}`}>{name}</p>
                        <p className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-400 ${large ? 'text-sm' : 'text-xs'}`}>
                            {large && me.name && me.name !== name && <span className="truncate">{me.name}</span>}
                            {place && <span className="flex min-w-0 items-center gap-1 truncate"><MapPin size={large ? 13 : 11} className="shrink-0" /> {place}</span>}
                        </p>
                    </div>
                </div>

                {bio && (
                    <blockquote className="relative mt-6 border-l-2 border-sky-300/30 pl-4 text-[15px] leading-relaxed text-slate-200 italic">
                        <span aria-hidden className="absolute -top-3 -left-1 font-serif text-4xl leading-none text-sky-300/40 not-italic">“</span>
                        {bio}
                    </blockquote>
                )}

                {large && stats.length > 0 && (
                    <dl className="mt-7 grid grid-cols-3 rounded-2xl bg-white/[0.06] py-4 ring-1 ring-white/10">
                        {stats.map(([k, v], i) => (
                            <div key={k} className={`flex min-w-0 flex-col-reverse px-3 text-center ${i ? 'border-l border-white/10' : ''}`}>
                                <dt className="mt-1 truncate text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">{k}</dt>
                                <dd className="m-0 truncate text-xl font-semibold tabular-nums sm:text-2xl">{v}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div className={`flex items-end justify-between gap-3 ${large ? 'mt-7 flex-wrap' : 'mt-auto pt-3'}`}>
                    <div className="min-w-0">
                        <p className={`font-semibold tracking-[0.2em] text-slate-400 uppercase ${large ? 'text-[10px]' : 'text-[9px]'}`}>Verified on{reach > 0 && <span className="text-slate-200"> · {compact(reach)} reach</span>}</p>
                        <ul className={`flex flex-wrap ${large ? 'mt-2.5 gap-2' : 'mt-1.5 gap-1.5'}`}>
                            {channels.map((c) => <PlatformPill key={c.platform} c={c} large={large} />)}
                            {others.slice(0, large ? 4 : 2).map((o) => (
                                <li key={o.url}>
                                    <a href={o.url} target="_blank" rel="noopener noreferrer" title={`${o.name} (opens a new tab)`}
                                        className={`flex max-w-[10rem] items-center gap-1.5 rounded-full bg-white/[0.07] pl-0.5 font-semibold ring-1 ring-white/10 transition hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${large ? 'h-10 pr-4 text-[13px]' : 'h-7 pr-2.5 text-[11px]'}`}>
                                        <span className={`flex shrink-0 items-center justify-center rounded-full bg-slate-500 ${large ? 'h-9 w-9' : 'h-6 w-6'}`}><Link2 size={large ? 16 : 12} /></span>
                                        <span className="truncate">{o.name}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className={`shrink-0 text-right font-mono leading-relaxed tracking-[0.14em] text-slate-300 ${large ? 'text-[11px]' : 'text-[10px]'}`}>
                        <p>{idNumber(me._id)}</p>
                        {since && <p className="text-slate-500">SINCE {since.toUpperCase()}</p>}
                    </div>
                </div>
            </div>
            </div>
            </div>
            {actions && <CardActions me={me} large={large} />}
        </figure>
    );
}
