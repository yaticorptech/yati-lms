/**
 * Home's row of installed apps (demo, dev builds only): every app installed
 * from the X3 Store as an icon that opens it, and a last tile to get more.
 *
 * Reads what the store demo saved, and follows it as apps come and go.
 */
import { Link } from 'react-router-dom';
import { ArrowRight, LayoutGrid, Plus } from 'lucide-react';
import { ACCENT, ICON } from './look';
import { useInstalledApps } from './useStoreDemo';

// Same sizes as before; the look (2026-12-29, "same size … change the card design"): gradient icons with a soft
// glow and a light shine, a hover lift, and whole names on up to two lines instead of "IELTS Prac…".
const tileLink = 'group flex w-[5.25rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';
const tileName = 'line-clamp-2 w-full text-center text-xs font-semibold leading-tight';

export default function HomeApps() {
    const apps = useInstalledApps();
    return (
        // The card behind (2026-12-29, "backgroud card"): a soft brand tint with two faint colour glows in the corners.
        <section aria-labelledby="home-apps" className="lms-rise relative isolate overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-surface via-surface to-brand-500/[0.07] p-4 shadow-sm ring-1 ring-line-200 sm:p-5">
            <span className="pointer-events-none absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full bg-violet-400/15 blur-3xl" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-24 left-1/3 -z-10 h-56 w-72 rounded-full bg-sky-400/10 blur-3xl" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-md shadow-brand-500/25" aria-hidden="true"><LayoutGrid size={18} /></span>
                    <div className="min-w-0">
                        <h2 id="home-apps" className="text-base font-bold leading-tight text-ink-900 sm:text-lg">Your features</h2>
                        {apps.length > 0 && <p className="text-xs text-ink-500">{apps.length} active · one tap to open</p>}
                    </div>
                </div>
                <Link to="/x3-store" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-bold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    All features<ArrowRight size={15} aria-hidden="true" />
                </Link>
            </div>
            <ul className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-1 sm:gap-3">
                {apps.map(({ app, update }) => {
                    const Icon = ICON[app.id];
                    return (
                        <li key={app.id}>
                            <Link to={app.route} className={tileLink} aria-label={update ? `Open ${app.name}, update available` : `Open ${app.name}`}>
                                <span className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl shadow-lg ring-1 ring-inset ring-white/25 transition duration-200 group-hover:-translate-y-1 group-hover:shadow-xl group-active:scale-95 ${ACCENT[app.accent].grad}`}>
                                    <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" aria-hidden="true" />
                                    <Icon size={26} strokeWidth={2.1} className="relative drop-shadow-sm transition duration-200 group-hover:scale-110" aria-hidden="true" />
                                    {update && <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-amber-400 ring-2 ring-surface" aria-hidden="true" />}
                                </span>
                                <span className={`${tileName} text-ink-800 transition-colors group-hover:text-ink-900`}>{app.name}</span>
                            </Link>
                        </li>
                    );
                })}
                <li>
                    <Link to="/x3-store" className={tileLink} aria-label="Activate more features">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-dashed border-line-300 bg-line-100/60 text-ink-500 transition duration-200 group-hover:-translate-y-1 group-hover:border-brand-400 group-hover:bg-brand-50 group-hover:text-link"><Plus size={22} className="transition duration-200 group-hover:rotate-90" aria-hidden="true" /></span>
                        <span className={`${tileName} text-ink-500`}>More</span>
                    </Link>
                </li>
                {!apps.length && (
                    <li className="flex min-w-[12rem] items-center pl-2 text-sm text-ink-500">Features you activate appear here, one tap from Home.</li>
                )}
            </ul>
        </section>
    );
}
