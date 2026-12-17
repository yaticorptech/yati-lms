/**
 * The influencers' landing page at /influencer for anyone not signed in (2026-12-12): what Yaticorp is, who we work
 * with, our products, and how to join. Login and Register both open the influencers' own page (/influencer/login),
 * which signs in, and registers new influencers through Google.
 * A three.js ring in the hero (HeroScene.js), GSAP ScrollSmoother for smooth scrolling and ScrollTrigger for the reveals.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ArrowRight, ArrowUpRight, BadgeCheck, Building2, Eye, IndianRupee, Handshake, LayoutDashboard, ListChecks, LogIn, Menu, Package, RotateCw, Wallet, X } from 'lucide-react';
import AnimatedLogo, { Wordmark } from './AnimatedLogo';
import HeroScene from './HeroScene';
import CreatorIdCard from '../CreatorIdCard';
import { hasInfluencerSession } from '../influencerSession';
import { CLIENTS, PRESS, PRODUCTS, STEPS, TECH_PARTNERS } from './landingData';
import './landing.css';

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

const LOGIN = '/influencer/login';
const REGISTER = LOGIN; // the same page: new influencers join with Google there
const NAV = [['about', 'About'], ['partners', 'Partners'], ['products', 'Products'], ['join', 'How to join']];
const NAV_ICON = { about: Building2, partners: Handshake, products: Package, join: ListChecks };
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── The brand's signature: the wordmark's split "O" ────────────────────────
const arc = (r, a0, a1, c = 12) => {
    const p = (a) => [c + r * Math.cos((a * Math.PI) / 180), c + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
function RingMark({ className = '', width = 2 }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" className={className} aria-hidden="true">
            <path d={arc(9.5, -35, 125)} /><path d={arc(9.5, 145, 305)} />
        </svg>
    );
}

function SectionHead({ index, kicker, title, text }) {
    return (
        <div className="max-w-2xl" data-reveal>
            <p className="cl-kicker"><RingMark className="h-4 w-4" /><b>{index}</b><span aria-hidden="true" className="opacity-40">/</span>{kicker}</p>
            <h2 className="cl-h2 mt-4">{title}</h2>
            {text && <p className="cl-lead mt-4 max-w-xl">{text}</p>}
        </div>
    );
}

/** The register and login pair, used in the header, the hero, the menu and the closing band. */
function AuthButtons({ signedIn, size = '', stretch = false }) {
    const w = stretch ? ' w-full' : '';
    if (signedIn) return <Link to="/influencer" className={`cl-btn cl-btn-primary ${size}${w}`}>Open your studio <ArrowRight size={17} /></Link>;
    return (
        <>
            <Link to={LOGIN} className={`cl-btn cl-btn-ghost ${size}${w}`}><LogIn size={16} /> Login</Link>
            <Link to={REGISTER} className={`cl-btn cl-btn-primary ${size}${w}`}>Register <ArrowRight size={17} /></Link>
        </>
    );
}

// ── Hero ────────────────────────────────────────────────────────────────────
// Under the hero's buttons: why creators join, in four short lines.
const PERKS = [
    { Icon: Wallet, title: 'Your price', line: 'Quote what your video is worth' },
    { Icon: Package, title: '3 products', line: 'X3 Kit, AI Pragati, AI Card' },
    { Icon: BadgeCheck, title: 'Paid when verified', line: 'Straight to your bank' },
    { Icon: LayoutDashboard, title: 'Your own studio', line: 'Quotes, videos, earnings' }
];

// What working with us looks like, floating beside the hero on wide screens (illustrative, not live data).
const MOMENTS = [
    { Icon: BadgeCheck, tone: 'sky', title: 'Quote accepted', line: 'X3 Kit review · ₹12,000', pos: 'left-[3%] top-[27%]', delay: '0s' },
    { Icon: Eye, tone: 'emerald', title: 'Video verified', line: '48.2K views counted', pos: 'right-[3%] top-[60%]', delay: '-2.2s' },
    { Icon: IndianRupee, tone: 'amber', title: 'Payout sent', line: '₹12,000 to your bank', pos: 'left-[6%] top-[66%]', delay: '-4.1s' }
];

function Hero({ signedIn }) {
    const root = useRef(null);
    const stage = useRef(null);
    useEffect(() => {
        const reduced = reducedMotion();
        let scene;
        try { scene = new HeroScene(stage.current, { reduced }); } catch { scene = null; } // no WebGL: the page still works
        const ctx = gsap.context(() => {
            if (reduced) return;
            if (scene) gsap.to(scene.uniforms.uIntro, { value: 1, duration: 2.8, ease: 'power3.out', delay: 0.1 });
            gsap.fromTo('.cl-hero-in', { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1, ease: 'power3.out', stagger: 0.1, delay: 1.4 });
            const scrub = { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true };
            if (scene) gsap.to(scene.uniforms.uScatter, { value: 1, ease: 'none', scrollTrigger: scrub });
            gsap.to('[data-hero-content]', { yPercent: -14, autoAlpha: 0, ease: 'none', scrollTrigger: { ...scrub } });
        }, root);
        scene?.start();
        return () => { ctx.revert(); scene?.dispose(); };
    }, []);

    return (
        <section ref={root} className="cl-hero" aria-label="Yaticorp creator programme">
            <div ref={stage} className="cl-hero-canvas" aria-hidden="true" />
            <div className="cl-hero-veil" />
            <div data-hero-content className="cl-wrap relative flex flex-col items-center justify-center pt-28 pb-24 text-center [@media(max-height:860px)]:pt-20 [@media(max-height:860px)]:pb-10">
                <p className="cl-chip cl-hero-in"><span className="cl-dot" /> Creator Partner Programme</p>
                <span className="cl-logo-wrap mt-8 w-[min(600px,84vw)] [@media(max-height:860px)]:mt-5 [@media(max-height:860px)]:w-[min(440px,72vw)]"><AnimatedLogo className="block h-auto w-full" /></span>
                <h1 className="cl-h1 cl-hero-in mt-9 max-w-3xl [@media(max-height:860px)]:mt-5">Create with Yaticorp. Inspire a <span className="cl-serif">future‑ready</span> generation.</h1>
                <p className="cl-lead cl-hero-in mt-5 max-w-xl [@media(max-height:860px)]:mt-3">Make videos on our AI learning products, quote your own price, and get paid once your video is verified.</p>
                <div className="cl-hero-in mt-8 flex flex-wrap items-center justify-center gap-3 [@media(max-height:860px)]:mt-5">
                    <AuthButtons signedIn={signedIn} />
                </div>
                <ul className="cl-perks cl-hero-in mt-7 sm:mt-10 [@media(max-height:860px)]:mt-5" aria-label="Why creators join">
                    {PERKS.map(({ Icon, title, line }) => (
                        <li key={title}>
                            <span className="cl-perk-icon"><Icon size={17} /></span>
                            <span><b>{title}</b><small>{line}</small></span>
                        </li>
                    ))}
                </ul>
            </div>
            <div data-hero-content aria-hidden="true" className="cl-moments pointer-events-none absolute inset-0 hidden xl:block">
                {MOMENTS.map(({ Icon, tone, title, line, pos, delay }) => (
                    <div key={title} className={`cl-moment cl-hero-in absolute ${pos}`}>
                        <div className="cl-moment-card" style={{ animationDelay: delay }}>
                            <span className={`cl-moment-icon is-${tone}`}><Icon size={16} /></span>
                            <span><b>{title}</b><small>{line}</small></span>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

// ── About ───────────────────────────────────────────────────────────────────
const STATEMENT = 'We build AI learning for India\'s students. Creators bring it to them.';

function About() {
    return (
        <section id="about" aria-labelledby="about-title" className="py-24 md:py-32">
            <div className="cl-wrap grid gap-12 lg:grid-cols-12 lg:gap-10">
                <div className="lg:col-span-7">
                    <p className="cl-kicker" data-reveal><RingMark className="h-4 w-4" /><b>01</b><span aria-hidden="true" className="opacity-40">/</span>About Yaticorp</p>
                    <h2 id="about-title" className="cl-h2 mt-5" data-words>
                        {STATEMENT.split(' ').map((w, i) => <span key={i} className="cl-word">{w}{' '}</span>)}
                    </h2>
                </div>
                <div className="flex flex-col justify-end lg:col-span-5 lg:pl-6">
                    <p className="cl-lead" data-reveal>Since 2014 we've grown from IT services into an AI education company. Our AI Card puts 50+ AI tools in every student's hands. <span className="text-white">Partner with us, and your audience learns with them too.</span></p>
                    <div className="cl-stats mt-8" data-stagger>
                        <div><p className="cl-stat-num">2014</p><p className="cl-stat-label">year we started</p></div>
                        <div><p className="cl-stat-num"><span className="cl-iso"><img src="/assets/iso-9001.svg" alt="ISO" width="595" height="544" /></span></p><p className="cl-stat-label">9001 certified company</p></div>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ── Partners ────────────────────────────────────────────────────────────────
function useSlotCount() {
    const query = '(min-width: 640px)';
    const [wide, setWide] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const m = window.matchMedia(query);
        const on = () => setWide(m.matches);
        m.addEventListener('change', on);
        return () => m.removeEventListener('change', on);
    }, []);
    return wide ? 12 : 9;
}

/** A logo wall that turns one tile to the next partner every couple of seconds, so all of them show in a small space. */
/**
 * The press logos, with a random spotlight: one logo at a time shows its own colours (as on hover), handing over
 * to the next every 1.6 s. Shuffled like a deck: every logo gets its turn once per round, then a new round. Runs only while the grid is on screen; paused while the pointer is over it and
 * for people who ask for reduced motion. Logos drawn in ink (onDark) have no colours to show, so they're skipped.
 */
function PressGrid() {
    const ref = useRef(null);
    const [lit, setLit] = useState([]);
    const [live, setLive] = useState(false);
    const [held, setHeld] = useState(false);
    const deck = useRef([]);
    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { threshold: 0.2 });
        io.observe(ref.current);
        return () => io.disconnect();
    }, []);
    useEffect(() => {
        if (!live || held) return undefined;
        const pool = PRESS.map((p, i) => (p.onDark ? -1 : i)).filter((i) => i >= 0);
        const shuffle = (last) => {
            const d = [...pool];
            for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
            if (d.length > 1 && d[0] === last) [d[0], d[1]] = [d[1], d[0]];   // no repeat across rounds
            return d;
        };
        // Drawn outside the state update: React may run an updater twice, which would skip a card.
        const tick = () => {
            if (!deck.current.length) deck.current = shuffle(deck.last);
            const next = deck.current.shift();
            deck.last = next;
            setLit([next]);
        };
        tick();
        const t = setInterval(() => { if (!document.hidden) tick(); }, 1600);
        return () => clearInterval(t);
    }, [live, held]);
    return (
        <ul ref={ref} className="cl-press-grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
            onPointerEnter={() => { setHeld(true); setLit([]); }} onPointerLeave={() => setHeld(false)}>
            {PRESS.map((p, i) => (
                <li key={p.name} className={lit.includes(i) ? 'is-lit' : undefined}>
                    <img src={p.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className={p.onDark ? 'is-ondark' : undefined} />
                    <span className="cl-press-name">{p.name}</span>
                </li>
            ))}
        </ul>
    );
}

/**
 * A wall of logo tiles where one tile at a time swaps to a logo not on show. `phone` / `wide` say how many tiles
 * show below / from 640 px (always fewer than the logos, so there is something to swap in); `cols` sets the grid;
 * `labels` puts each logo's name and sector under it.
 */
function LogoWall({ logos, phone = 9, wide = 12, cols = 'grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6', labels = false }) {
    const count = Math.min(useSlotCount() === 12 ? wide : phone, logos.length);
    const [slots, setSlots] = useState(() => Array.from({ length: 12 }, (_, i) => i)); // a phone shows the first 9
    const root = useRef(null);
    const paused = useRef(false);
    const inView = useRef(false);
    useEffect(() => {
        if (reducedMotion()) return undefined;
        const io = new IntersectionObserver(([e]) => { inView.current = e.isIntersecting; });
        io.observe(root.current);
        let next = count;
        let last = -1;
        const id = setInterval(() => {
            if (paused.current || !inView.current || document.hidden) return;
            setSlots((cur) => {
                const shown = new Set(cur.slice(0, count));
                let pick = Math.floor(Math.random() * count);
                if (pick === last) pick = (pick + 1) % count;
                last = pick;
                let n = next % logos.length;
                for (let g = 0; shown.has(n) && g < logos.length; g++) n = (n + 1) % logos.length;
                next = n + 1;
                const copy = cur.slice();
                copy[pick] = n;
                return copy;
            });
        }, 1700);
        return () => { clearInterval(id); io.disconnect(); };
    }, [count, logos.length]);

    return (
        <>
            <div ref={root} aria-hidden="true" onPointerEnter={() => { paused.current = true; }} onPointerLeave={() => { paused.current = false; }}
                className={`grid ${cols}`} data-stagger>
                {slots.slice(0, count).map((li, i) => {
                    const l = logos[li];
                    return (
                        <div key={i} className={`cl-tile ${labels ? 'has-label' : ''}`} title={l.name}>
                            <img key={l.name} src={l.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                            {labels && <span key={`${l.name}-t`} className="cl-tile-label"><span className="cl-tile-name">{l.name}</span>{l.sector && <span className="cl-tile-sector">{l.sector}</span>}</span>}
                        </div>
                    );
                })}
            </div>
            <ul className="sr-only">{logos.map((l) => <li key={l.name}>{l.name}</li>)}</ul>
        </>
    );
}

function Group({ title, meta, count, children }) {
    return (
        <div className="cl-group">
            <div data-reveal className="cl-group-head">
                <h3 className="cl-group-title">{title}</h3>
                {meta && <p className="cl-group-meta">{meta}</p>}
                <span className="cl-count">{count}</span>
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

function Partners() {
    return (
        <section id="partners" aria-labelledby="partners-title" className="pb-24 md:pb-32">
            <div className="cl-wrap">
                <SectionHead index="02" kicker="Trusted network" title={<span id="partners-title"><span className="cl-serif">Trusted</span> by many.</span>} />
                <div className="mt-7 lg:mt-12">
                    <Group title="Technology partners" count={`${TECH_PARTNERS.length} partners`}>
                        <LogoWall logos={TECH_PARTNERS} />
                    </Group>
                    <Group title="Featured in" count={`${PRESS.length} publications`}>
                        <div className="cl-press" data-reveal>
                            <div className="cl-press-mast">
                                <span className="cl-serif text-2xl md:text-3xl">The Press</span>
                                <span className="cl-press-meta">Yaticorp in the news · India &amp; Karnataka</span>
                            </div>
                            <PressGrid />
                        </div>
                    </Group>
                    <Group title="Institutional clients" count={`${CLIENTS.length} institutions`}>
                        <LogoWall logos={CLIENTS} phone={6} wide={8} cols="grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3" labels />
                    </Group>
                </div>
            </div>
        </section>
    );
}

// ── Products ────────────────────────────────────────────────────────────────
function CardFlip({ front, back, name }) {
    const [flipped, setFlipped] = useState(false);
    return (
        <button type="button" onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} aria-label={`Flip the ${name}`} className={`cl-flip cl-focus ${flipped ? 'is-flipped' : ''}`}>
            <span className="cl-flip-inner block">
                <span className="cl-flip-face block"><img src={front} alt={`${name}, front`} loading="lazy" /></span>
                <span className="cl-flip-face cl-flip-back block"><img src={back} alt={`${name}, back`} loading="lazy" /></span>
            </span>
        </button>
    );
}

function Product({ p, className = '' }) {
    return (
        <article className={`cl-product ${className}`} data-reveal>
            <div className="cl-product-visual">
                {p.id === 'card' ? <CardFlip front={p.image} back={p.back} name={p.name} />
                    : p.id === 'pragati' ? <span className="cl-badge"><img src={p.image} alt={`${p.name} logo`} loading="lazy" /></span>
                        : <img src={p.image} alt={p.name} className="cl-box" loading="lazy" />}
                {p.id === 'card' && <span className="cl-flip-hint inline-flex items-center gap-1.5"><RotateCw size={12} /> Tap to flip</span>}
            </div>
            <div className="cl-product-body">
                <div>
                    <span className="cl-tag">{p.tag}</span>
                    <h3 className="cl-product-name">{p.name}</h3>
                    <p className="cl-product-line">{p.line}</p>
                </div>
            </div>
        </article>
    );
}

function Products() {
    const [x3, pragati, card] = PRODUCTS;
    return (
        <section id="products" aria-labelledby="products-title" className="pb-24 md:pb-32">
            <div className="cl-wrap">
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <SectionHead index="03" kicker="Our products" title={<span id="products-title">What you will <span className="cl-serif">create</span> for.</span>} />
                </div>
                <div className="mt-12 grid gap-4 md:gap-5 lg:grid-cols-12">
                    <Product p={x3} className="lg:col-span-7 lg:row-span-2 lg:[&_.cl-product-visual]:min-h-[460px]" />
                    <Product p={pragati} className="lg:col-span-5" />
                    <Product p={card} className="lg:col-span-5" />
                </div>
            </div>
        </section>
    );
}

// ── How to join ─────────────────────────────────────────────────────────────
function Join({ signedIn }) {
    return (
        <section id="join" aria-labelledby="join-title" className="pb-24 md:pb-32">
            <div className="cl-wrap grid gap-12 lg:grid-cols-12 lg:gap-10">
                <div className="lg:col-span-5">
                    <div className="lg:sticky lg:top-28">
                        <SectionHead index="04" kicker="How to join" title={<span id="join-title">Four steps to your first <span className="cl-serif">paid</span> video.</span>}
                            text="Register once, set up your profile, and our team takes it from there. Everything after approval happens in your creator studio." />
                        <div className="mt-8 flex flex-wrap gap-3" data-reveal><AuthButtons signedIn={signedIn} /></div>
                    </div>
                </div>
                <ol className="cl-steps lg:col-span-7" data-steps>
                    <span className="cl-steps-track" aria-hidden="true"><span className="cl-steps-fill block" data-steps-fill /></span>
                    {STEPS.map((s, i) => (
                        <li key={s.title} className="cl-step" data-step>
                            <span className="cl-step-node"><RingMark width={1.6} /><span className="cl-step-num">{String(i + 1).padStart(2, '0')}</span></span>
                            <div className="cl-step-card">
                                <h3 className="cl-step-title">{s.title}</h3>
                                <p className="cl-step-text">{s.text}</p>
                                <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="You will need">
                                    {s.needs.map((n) => <li key={n} className="cl-need">{n}</li>)}
                                </ul>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

// A sample creator card for the closing band: what an approved creator gets. Pills have no links (it is a preview).
const SAMPLE_CARD = {
    _id: 'sample-creator', name: 'Your name', decidedAt: '2026-12-01',
    profile: { channelName: 'Your channel', category: 'Tech & education', city: 'Bengaluru', state: 'Karnataka' },
    channels: [{ platform: 'youtube', followers: 128000 }, { platform: 'instagram', followers: 46000 }, { platform: 'linkedin', followers: 12000 }]
};

function Closing({ signedIn }) {
    return (
        <section aria-labelledby="cta-title" className="pb-16 md:pb-24">
            <div className="cl-wrap">
                <div className="cl-cta grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-14" data-reveal>
                    <div>
                        <p className="cl-kicker"><RingMark className="h-4 w-4" />Yaticorp creators</p>
                        <h2 id="cta-title" className="cl-h2 mt-4 max-w-xl">Your audience. Our products. <span className="cl-serif">One partnership.</span></h2>
                        <p className="cl-lead mt-4 max-w-lg">Register with your Google account. It takes a few minutes, and you can finish your profile any time.</p>
                        <div className="mt-8 flex flex-wrap gap-3"><AuthButtons signedIn={signedIn} /></div>
                    </div>
                    <div className="cl-cta-card mx-auto w-full max-w-[400px]">
                        <CreatorIdCard me={SAMPLE_CARD} actions={false} />
                        <p className="mt-3 text-center text-xs text-[var(--cl-muted)]">Your verified creator card, once you are approved.</p>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ── Page ────────────────────────────────────────────────────────────────────
export default function CreatorsLanding() {
    const wrapRef = useRef(null);
    const contentRef = useRef(null);
    const smoother = useRef(null);
    const menuRef = useRef(null);
    const [scrolled, setScrolled] = useState(false);
    const [menu, setMenu] = useState(false);
    const signedIn = hasInfluencerSession();

    useEffect(() => {
        const prev = document.title;
        document.title = 'Become a Yaticorp creator';
        return () => { document.title = prev; };
    }, []);

    useLayoutEffect(() => {
        const reduced = reducedMotion();
        const html = document.documentElement;
        const prevBg = html.style.backgroundColor;
        html.style.backgroundColor = '#171a2b';
        const ctx = gsap.context(() => {
            if (!reduced) smoother.current = ScrollSmoother.create({ wrapper: wrapRef.current, content: contentRef.current, smooth: 1.1, effects: false });
            ScrollTrigger.create({ start: 48, end: 'max', onToggle: (s) => setScrolled(s.isActive) });
            if (reduced) {
                gsap.utils.toArray('[data-step]').forEach((el) => el.classList.add('is-on'));
                return;
            }
            gsap.utils.toArray('[data-reveal]').forEach((el) => {
                gsap.from(el, { y: 36, autoAlpha: 0, duration: 1, ease: 'power3.out', clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
            });
            gsap.utils.toArray('[data-stagger]').forEach((g) => {
                gsap.from(g.children, { y: 26, autoAlpha: 0, duration: 0.8, ease: 'power3.out', stagger: 0.06, clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: g, start: 'top 88%', once: true } });
            });
            gsap.utils.toArray('[data-words]').forEach((h) => {
                gsap.fromTo(h.querySelectorAll('.cl-word'), { opacity: 0.16 }, { opacity: 1, ease: 'none', stagger: 0.05, scrollTrigger: { trigger: h, start: 'top 80%', end: 'bottom 45%', scrub: true } });
            });
            gsap.fromTo('[data-steps-fill]', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '[data-steps]', start: 'top 62%', end: 'bottom 62%', scrub: true } });
            gsap.utils.toArray('[data-step]').forEach((el) => {
                ScrollTrigger.create({ trigger: el, start: 'top 62%', onEnter: () => el.classList.add('is-on'), onLeaveBack: () => el.classList.remove('is-on') });
            });
        }, contentRef);
        return () => {
            smoother.current?.kill();
            smoother.current = null;
            ctx.revert();
            html.style.backgroundColor = prevBg;
        };
    }, []);

    // The menu: pause the page behind it, Escape closes it, focus moves into it.
    useEffect(() => {
        smoother.current?.paused(menu);
        if (!menu) return undefined;
        menuRef.current?.querySelector('a')?.focus();
        const onKey = (e) => { if (e.key === 'Escape') setMenu(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [menu]);

    const go = useCallback((id) => (e) => {
        e?.preventDefault();
        setMenu(false);
        const el = id ? document.getElementById(id) : 0;
        const s = smoother.current;
        // After the menu closes, so a paused smoother is running again.
        requestAnimationFrame(() => {
            if (s) s.scrollTo(el, true, 'top 76px');
            else if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
            else window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }, []);

    return (
        <div className="cl-root">
            <div className="cl-backdrop" aria-hidden="true"><i /><i /></div>
            <header className={`cl-header ${scrolled ? 'is-scrolled' : ''}`}>
                <div className="cl-wrap flex h-[68px] items-center justify-between gap-4">
                    <a href="#top" onClick={go(null)} className="cl-focus flex shrink-0 items-center rounded-md" aria-label="Yaticorp, back to top">
                        <Wordmark className="h-[18px] w-auto sm:h-5" />
                    </a>
                    <nav aria-label="Sections" className="cl-nav hidden items-center gap-0.5 lg:flex">
                        {NAV.map(([id, label]) => {
                            const I = NAV_ICON[id];
                            return <a key={id} href={`#${id}`} onClick={go(id)} className="cl-navlink cl-focus"><I size={15} aria-hidden="true" />{label}</a>;
                        })}
                    </nav>
                    <div className="flex items-center gap-2">
                        <div className="hidden items-center gap-2 sm:flex"><AuthButtons signedIn={signedIn} size="cl-btn-sm" /></div>
                        {!signedIn && <Link to={REGISTER} className="cl-btn cl-btn-primary cl-btn-sm sm:hidden">Register</Link>}
                        <button type="button" onClick={() => setMenu(true)} className="cl-iconbtn cl-focus lg:hidden" aria-label="Open menu" aria-expanded={menu} aria-controls="cl-menu"><Menu size={20} /></button>
                    </div>
                </div>
            </header>

            {menu && (
                <div id="cl-menu" ref={menuRef} className="cl-menu" role="dialog" aria-modal="true" aria-label="Menu">
                    <div className="flex h-[52px] items-center justify-between">
                        <Wordmark className="h-[18px] w-auto" />
                        <button type="button" onClick={() => setMenu(false)} className="cl-iconbtn cl-focus" aria-label="Close menu"><X size={20} /></button>
                    </div>
                    <nav aria-label="Sections" className="mt-6">
                        {NAV.map(([id, label], i) => (
                            <a key={id} href={`#${id}`} onClick={go(id)} className="cl-menu-link cl-focus" style={{ animationDelay: `${0.05 + i * 0.06}s` }}><span>{String(i + 1).padStart(2, '0')}</span>{label}</a>
                        ))}
                    </nav>
                    <div className="mt-auto grid gap-3 pt-8"><AuthButtons signedIn={signedIn} stretch /></div>
                </div>
            )}

            <div ref={wrapRef}>
                <div ref={contentRef} id="top">
                    <main>
                        <Hero signedIn={signedIn} />
                        <About />
                        <Partners />
                        <Products />
                        <Join signedIn={signedIn} />
                        <Closing signedIn={signedIn} />
                    </main>
                    <footer className="border-t" style={{ borderColor: 'var(--cl-line)' }}>
                        <div className="cl-wrap flex flex-col items-center gap-4 py-9 text-center text-sm sm:flex-row sm:justify-between sm:text-left" style={{ color: 'var(--cl-faint)' }}>
                            <Wordmark className="h-4 w-auto opacity-80" />
                            <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
                                <Link to="/privacy" className="cl-focus rounded hover:text-white">Privacy</Link>
                                <Link to="/terms" className="cl-focus rounded hover:text-white">Terms</Link>
                            </nav>
                            <p>© {new Date().getFullYear()} Yaticorp</p>
                        </div>
                    </footer>
                </div>
            </div>
        </div>
    );
}
