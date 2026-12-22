/**
 * Home's row of installed apps (demo, dev builds only): every app installed
 * from the X3 Store as an icon that opens it, and a last tile to get more.
 *
 * Reads what the store demo saved, and follows it as apps come and go.
 */
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { ACCENT, ICON } from './look';
import { useInstalledApps } from './useStoreDemo';

const tileLink = 'group flex w-[4.75rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';
const tileName = 'w-full truncate text-center text-xs font-semibold';

export default function HomeApps() {
    const apps = useInstalledApps();
    return (
        <section aria-labelledby="home-apps" className="lms-rise rounded-[1.5rem] bg-surface p-4 shadow-sm ring-1 ring-line-200 sm:p-5">
            <div className="flex items-center justify-between gap-3">
                <h2 id="home-apps" className="text-base font-bold text-ink-900 sm:text-lg">Your apps</h2>
                <Link to="/x3-store" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    X3 Store<ArrowRight size={15} aria-hidden="true" />
                </Link>
            </div>
            <ul className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1 pb-1 sm:gap-3">
                {apps.map(({ app, update }) => {
                    const Icon = ICON[app.id];
                    return (
                        <li key={app.id}>
                            <Link to={app.route} className={tileLink} aria-label={update ? `Open ${app.name}, update available` : `Open ${app.name}`}>
                                <span className={`relative flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm transition group-hover:-translate-y-0.5 group-active:scale-95 ${ACCENT[app.accent].tile}`}>
                                    <Icon size={26} strokeWidth={2.1} aria-hidden="true" />
                                    {update && <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-amber-400 ring-2 ring-surface" aria-hidden="true" />}
                                </span>
                                <span className={`${tileName} text-ink-800`}>{app.name}</span>
                            </Link>
                        </li>
                    );
                })}
                <li>
                    <Link to="/x3-store" className={tileLink} aria-label="Get more apps from the X3 Store">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-line-300 text-ink-500 transition group-hover:border-brand-400 group-hover:text-link"><Plus size={22} aria-hidden="true" /></span>
                        <span className={`${tileName} text-ink-500`}>Get apps</span>
                    </Link>
                </li>
                {!apps.length && (
                    <li className="flex min-w-[12rem] items-center pl-2 text-sm text-ink-500">Apps you install from the X3 Store appear here, one tap from Home.</li>
                )}
            </ul>
        </section>
    );
}
