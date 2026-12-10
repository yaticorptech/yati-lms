/**
 * The brand panel beside the sign-in and sign-up forms (desktop only):
 * the logo, the X3 kit box, and a short pitch.
 */
import React from 'react';

/** The X3 kit box (the card, the AI passport and the badge in it), in place of the spinning cards (asked 2026-12-09).
    A cut-out of the product photo, floating over a soft glow so the dark box stands off the dark panel. */
const KitBox = () => (
    <div className="relative mx-auto my-6 w-[320px] max-w-full">
        <span className="pointer-events-none absolute inset-x-2 top-[18%] bottom-[8%] rounded-[50%] bg-sky-400/25 blur-[55px]" />
        <img src="/assets/x3-box.webp" alt="" width="760" height="810" draggable="false"
            className="auth-box-float relative h-auto w-full [filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.5))]" />
    </div>
);

const AuthBrandPanel = ({ side = 'left', eyebrow, title, text, points = [] }) => (
    <aside aria-hidden="true"
        className={`relative hidden overflow-hidden border-white/[0.06] bg-[#1c2035] p-10 lg:flex lg:flex-col ${side === 'right' ? 'border-l' : 'border-r'}`}>
        <span className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-[90px]" />
        <span className="pointer-events-none absolute -right-20 bottom-10 h-64 w-64 rounded-full bg-violet-500/15 blur-[90px]" />
        <img src="/assets/YATICORP.png" alt="" className="relative h-7 w-auto self-start object-contain" />

        <KitBox />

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
