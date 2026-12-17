/**
 * The Yaticorp wordmark, animated (2026-12-12): the letters draw in as an outline and fill, the "O" ring spins
 * into place, then a light sweeps across. After that the ring turns half a turn every
 * few seconds (its two cuts make it look the same after 180°) and the sweep repeats.
 */
import { useId, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { LETTERS, RING } from './logoPaths';

// Just YATICORP, without the X3 (the user, 2026-12-12): the letters run from x 20 to 1268.
const VIEWBOX = '0 0 1288 229';

/** The still wordmark, for the header, menu and footer. */
export function Wordmark({ className = '' }) {
    return (
        <svg viewBox={VIEWBOX} className={className} role="img" aria-label="Yaticorp">
            <path fill="#ffffff" fillRule="evenodd" d={LETTERS} />
            <path fill="#0095da" fillRule="evenodd" d={RING} />
        </svg>
    );
}

export default function AnimatedLogo({ className = '', delay = 0.2 }) {
    const ref = useRef(null);
    const uid = useId().replace(/:/g, '');
    const shine = `lg-shine-${uid}`;

    useLayoutEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const svg = ref.current;
        const ctx = gsap.context(() => {
            const outline = svg.querySelector('.lg-outline');
            const len = outline.getTotalLength();
            const grad = svg.querySelector('linearGradient');
            gsap.set(outline, { strokeDasharray: len, strokeDashoffset: len, opacity: 1 });
            gsap.set('.lg-letters', { fillOpacity: 0 });
            const tl = gsap.timeline({ delay });
            tl.to(outline, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' }, 0)
                .from('.lg-ring', { scale: 0.2, rotation: -270, opacity: 0, transformOrigin: '50% 50%', duration: 1.3, ease: 'expo.out' }, 0.35)
                .to('.lg-letters', { fillOpacity: 1, duration: 0.8, ease: 'power2.out' }, 1.15)
                .to(outline, { opacity: 0, duration: 0.6 }, 1.5)
                .fromTo(grad, { attr: { x1: -420, x2: -120 } }, { attr: { x1: 1780, x2: 2080 }, duration: 1.5, ease: 'power2.inOut' }, 1.9);
            tl.add(() => {
                gsap.to('.lg-ring', { rotation: '+=180', transformOrigin: '50% 50%', duration: 1.4, ease: 'power3.inOut', repeat: -1, repeatDelay: 4.6 });
                gsap.fromTo(grad, { attr: { x1: -420, x2: -120 } }, { attr: { x1: 1780, x2: 2080 }, duration: 1.6, ease: 'power2.inOut', repeat: -1, repeatDelay: 5.4, delay: 3 });
            });
        }, svg);
        return () => ctx.revert();
    }, [delay]);

    return (
        <svg ref={ref} viewBox={VIEWBOX} className={className} role="img" aria-label="Yaticorp">
            <defs>
                <linearGradient id={shine} gradientUnits="userSpaceOnUse" x1="-420" y1="0" x2="-120" y2="0">
                    <stop offset="0" stopColor="#7fd3ff" stopOpacity="0" />
                    <stop offset="0.5" stopColor="#7fd3ff" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#7dd3fc" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path className="lg-letters" fill="#ffffff" fillRule="evenodd" d={LETTERS} />
            <path className="lg-outline" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity="0" d={LETTERS} />
            <path className="lg-ring" fill="#0095da" fillRule="evenodd" d={RING} />
            <path fill={`url(#${shine})`} fillRule="evenodd" d={LETTERS} pointerEvents="none" />
        </svg>
    );
}
