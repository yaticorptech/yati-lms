/**
 * The YATICORPX3 Creator Pass (2026-11-27): a creator's main channel as a branded ticket. Pearl-white card (light theme,
 * the user) with a champagne foil edge; the stub below the perforation holds the channel's numbers.
 * The same file lives in the admin app (yaticorp-lms-admin/src/pages/influencers/CreatorPass.jsx); keep them in step.
 *
 *   ch       — a channel check result: { name, handle, picture, pictureHigh, followers, following, posts, views,
 *              category, country, createdAt, url, verified }
 *   platform — 'youtube' | 'instagram' | other (the numbers shown follow it)
 *   others   — the other platforms they are on, shown as small marks
 *   cut      — the page colour behind the card, for the ticket notches
 */
import { BadgeCheck } from 'lucide-react';

export const SocialGlyph = {
    youtube: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></svg>),
    instagram: (p) => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...p}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>),
    linkedin: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.05c.53-1 1.84-2.05 3.78-2.05 4.04 0 4.79 2.66 4.79 6.12v5.43h-4v-4.81c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.89h-4v-11Z" /></svg>),
    facebook: (p) => (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.25-1.46 1.5-1.46h1.55V4.47A20 20 0 0 0 14.3 4.3c-2.25 0-3.8 1.37-3.8 3.9v2.3H8v3h2.5V21h3Z" /></svg>)
};
const LABEL = { youtube: 'YouTube', instagram: 'Instagram', linkedin: 'LinkedIn', facebook: 'Facebook' };
const BADGE = { youtube: '#ff0033', instagram: 'linear-gradient(135deg,#f58529,#dd2a7b 55%,#8134af)', linkedin: '#0a66c2', facebook: '#1877f2' };

const compactN = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const fmt = (n, hidden) => (typeof n === 'number' ? compactN(n) : hidden ? 'Hidden' : '—');

/** A short, stable pass number from the channel link or handle, e.g. "X3-4F7A-21". */
const passNo = (ch) => {
    const src = String(ch.url || ch.handle || ch.name || '');
    let h = 2166136261;
    for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
    const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
    return `X3-${hex.slice(0, 4)}-${hex.slice(4, 6)}`;
};
const bars = (code) => Array.from({ length: 42 }, (_, i) => 1 + ((code.charCodeAt(i % code.length) * (i + 7)) % 3));

export default function CreatorPass({ ch, platform = 'youtube', others = [], cut = '#f8fafc', verified = true }) {
    const pic = ch.pictureHigh || ch.picture;
    const code = passNo(ch);
    const since = ch.createdAt ? new Date(ch.createdAt).getFullYear() : null;
    const Mark = SocialGlyph[platform];
    const stats = platform === 'instagram'
        ? [[fmt(ch.followers), 'Followers'], [fmt(ch.posts), 'Posts'], [fmt(ch.following), 'Following']]
        : [[fmt(ch.followers, ch.followersHidden), platform === 'youtube' ? 'Subscribers' : 'Followers'], [fmt(ch.posts), platform === 'youtube' ? 'Videos' : 'Posts'], [fmt(ch.views), 'Views']];
    return (
        <figure aria-label={`Creator pass for ${ch.name}`}
            className="x3-pass relative isolate overflow-hidden rounded-[28px] p-px shadow-[0_30px_60px_-36px_rgba(120,90,40,0.45),0_10px_20px_-14px_rgba(15,23,42,0.18)]"
            style={{ background: 'linear-gradient(135deg,#e9d3a1 0%,#8a6a3b 28%,#f3e2b8 52%,#6e5330 76%,#d9bf86 100%)' }}>
            <style>{`
                @keyframes x3-sheen { from { transform: translateX(-120%) skewX(-18deg); } to { transform: translateX(260%) skewX(-18deg); } }
                @keyframes x3-rise { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
                .x3-pass { animation: x3-rise .5s cubic-bezier(.2,.8,.2,1) both; }
                .x3-sheen { animation: x3-sheen 1.6s .25s cubic-bezier(.4,0,.2,1) both; }
                @media (prefers-reduced-motion: reduce) { .x3-pass, .x3-sheen { animation: none; } .x3-sheen { display: none; } }
            `}</style>
            <div className="relative overflow-hidden rounded-[27px] text-slate-900"
                style={{ background: 'radial-gradient(110% 80% at 100% 0%, rgba(255,59,78,.10) 0%, rgba(255,59,78,0) 55%), radial-gradient(90% 80% at 0% 100%, rgba(233,196,120,.22) 0%, rgba(233,196,120,0) 60%), linear-gradient(160deg,#ffffff 0%,#fdfbf7 55%,#f8f3ea 100%)' }}>
                <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]" preserveAspectRatio="none">
                    <defs><pattern id="x3-lines" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 7h14" stroke="#c8a565" strokeWidth=".6" /></pattern></defs>
                    <rect width="100%" height="100%" fill="url(#x3-lines)" />
                </svg>
                <span aria-hidden className="x3-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent" />

                <div className="relative flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
                    <img src="/assets/YATICORP-dark.png" alt="YATICORPX3" className="h-[18px] w-auto object-contain opacity-95 sm:h-5"
                        onError={(e) => { e.currentTarget.replaceWith(Object.assign(document.createElement('span'), { textContent: 'YATICORPX3', className: 'text-sm font-bold tracking-[0.2em] text-slate-900' })); }} />
                    <span className="rounded-full border border-[#c8a565]/50 bg-[#f3e2b8]/30 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#7a5a24]">Creator pass</span>
                </div>

                <div className="relative flex min-w-0 items-center gap-4 px-5 pt-6 pb-6 sm:gap-5 sm:px-6">
                    <div className="relative shrink-0 rounded-full p-[3px]" style={{ background: 'conic-gradient(from 210deg,#ff3b4e,#f3e2b8,#c8963e,#ff3b4e)' }}>
                        {pic
                            ? <img src={pic} alt={`${ch.name} logo`} referrerPolicy="no-referrer" className="h-16 w-16 rounded-full bg-white object-cover ring-[3px] ring-white sm:h-[88px] sm:w-[88px]" />
                            : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f8f3ea] text-3xl font-semibold text-[#7a5a24] ring-[3px] ring-white sm:h-[88px] sm:w-[88px]">{(ch.name || '?')[0].toUpperCase()}</span>}
                        {Mark && <span className="absolute -right-0.5 -bottom-0.5 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm ring-[3px] ring-white" style={{ background: BADGE[platform] }} title={LABEL[platform]}><Mark width={14} height={14} /></span>}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a6a32]">{ch.category || `${LABEL[platform] || 'Social'} creator`}</p>
                        <p className="mt-1 line-clamp-3 break-words text-xl font-semibold leading-tight tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:line-clamp-2 sm:text-2xl">{ch.name}</p>
                        <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-slate-500">
                            <span className="truncate">{ch.handle}</span>
                            {ch.country && <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px text-[10px] font-bold tracking-wider text-slate-600">{ch.country}</span>}
                        </p>
                        {others.length > 0 && (
                            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                                Also on
                                {others.map((k) => { const G = SocialGlyph[k]; return G ? <span key={k} title={LABEL[k]} className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200"><G width={11} height={11} /></span> : null; })}
                            </p>
                        )}
                    </div>
                </div>

                <div aria-hidden className="relative h-0">
                    <span className="absolute top-1/2 -left-3 h-6 w-6 -translate-y-1/2 rounded-full shadow-[inset_-2px_0_0_rgba(200,165,101,.55)]" style={{ background: cut }} />
                    <span className="absolute top-1/2 -right-3 h-6 w-6 -translate-y-1/2 rounded-full shadow-[inset_2px_0_0_rgba(200,165,101,.55)]" style={{ background: cut }} />
                    <span className="absolute inset-x-6 top-0 border-t-2 border-dashed border-[#c8a565]/35" />
                </div>

                <dl className="relative m-0 grid grid-cols-3 px-3 pt-5 sm:px-4">
                    {stats.map(([v, k], i) => (
                        <div key={k} className={`flex flex-col-reverse px-2 text-center ${i ? 'border-l border-[#c8a565]/25' : ''}`}>
                            <dt className="mt-2 text-[9px] font-semibold uppercase tracking-[0.14em] min-[400px]:text-[10px] min-[400px]:tracking-[0.2em] text-[#8a6a32]">{k}</dt>
                            <dd className="m-0 text-[22px] font-semibold leading-none tabular-nums tracking-tight text-slate-900 min-[400px]:text-[26px] sm:text-[30px]">{v}</dd>
                        </div>
                    ))}
                </dl>

                <div className="relative mt-5 flex items-end justify-between gap-4 border-t border-[#c8a565]/20 bg-[#f6efe2]/70 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                        {verified
                            ? <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><BadgeCheck size={14} /> Verified via {LABEL[platform] || 'profile'}</p>
                            : <p className="text-xs font-semibold text-amber-700">Not checked yet</p>}
                        <p className="mt-1 font-mono text-[11px] tracking-[0.18em] text-slate-500">{code}{since ? ` · SINCE ${since}` : ''}</p>
                    </div>
                    <div aria-hidden className="flex h-8 max-w-[34%] shrink items-stretch gap-[2px] overflow-hidden opacity-80">
                        {bars(code).map((w, i) => <span key={i} className="shrink-0 bg-[#3b2a17]" style={{ width: w, opacity: i % 5 === 0 ? 0.5 : 1 }} />)}
                    </div>
                </div>
            </div>
        </figure>
    );
}
