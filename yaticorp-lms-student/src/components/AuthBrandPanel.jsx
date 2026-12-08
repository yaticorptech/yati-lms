/**
 * The brand panel beside the sign-in and sign-up forms (desktop only):
 * the logo, the AI card (on the login page the gold X3 card too) turning over to show its QR side, and a short pitch.
 */
import React from 'react';

/** The cards it can show: the AI card, and the gold X3 card (2026-12-07, the login page). `glow`: its shadow's colour. */
const CARDS = {
    ai: { front: '/assets/ai-card-front.jpg', back: '/assets/ai-card-back.jpg', glow: 'rgba(37,99,235,0.55)' },
    x3: { front: '/assets/x3-card-front.jpg', back: '/assets/x3-card-back.jpg', glow: 'rgba(234,179,8,0.45)' }
};

/** One card, turning a full circle: front, then the QR side. `small` when two are shown, one under the other. */
const SpinCard = ({ card, small = false, className = '' }) => {
    const c = CARDS[card];
    const face = `absolute inset-0 h-full w-full rounded-2xl object-cover ring-1 ring-white/15 [backface-visibility:hidden]`;
    return (
        <div className={`relative [perspective:1400px] ${className}`}>
            <div className="[transform:rotateX(8deg)_rotateZ(-2deg)] [transform-style:preserve-3d]">
                <div className={`auth-card-spin relative [transform-style:preserve-3d] ${small ? 'h-[164px] w-[260px]' : 'h-[200px] w-[316px]'}`}>
                    <img src={c.front} alt="" draggable="false" className={face} style={{ boxShadow: `0 30px 60px -20px ${c.glow}` }} />
                    <img src={c.back} alt="" draggable="false" className={`${face} [transform:rotateY(180deg)]`} style={{ boxShadow: `0 30px 60px -20px ${c.glow}` }} />
                </div>
            </div>
            {/* Soft shadow on the "floor" under the card. */}
            <span className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-[50%] bg-black/50 blur-xl ${small ? '-bottom-6 h-5 w-44' : '-bottom-8 h-6 w-56'}`} />
        </div>
    );
};

const AuthBrandPanel = ({ side = 'left', eyebrow, title, text, points = [], cards = ['ai'] }) => (
    <aside aria-hidden="true"
        className={`relative hidden overflow-hidden border-white/[0.06] bg-[#1c2035] p-10 lg:flex lg:flex-col ${side === 'right' ? 'border-l' : 'border-r'}`}>
        <span className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-[90px]" />
        <span className="pointer-events-none absolute -right-20 bottom-10 h-64 w-64 rounded-full bg-violet-500/15 blur-[90px]" />
        <img src="/assets/YATICORP.png" alt="" className="relative h-7 w-auto self-start object-contain" />

        {/* The real cards, each turning a full circle: front, then the QR side. Two (the login page): one under the
            other, set apart left and right, never overlapping. */}
        {cards.length > 1 ? (
            <div className="relative my-8 flex flex-col gap-10">
                {cards.map((card, i) => <SpinCard key={card} card={card} small className={i % 2 ? 'self-end' : 'self-start'} />)}
            </div>
        ) : <SpinCard card={cards[0]} className="mx-auto my-10" />}

        <div className="relative">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">{eyebrow}</p>
            <h1 className="mt-3 text-[26px] font-semibold leading-[1.2] tracking-tight text-white">{title}</h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">{text}</p>
            <ul className="mt-7 space-y-3 text-sm text-slate-300">
                {points.map(([Icon, t]) => (
                    <li key={t} className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-indigo-300 ring-1 ring-white/10"><Icon size={14} /></span>{t}
                    </li>
                ))}
            </ul>
        </div>
    </aside>
);

export default AuthBrandPanel;
