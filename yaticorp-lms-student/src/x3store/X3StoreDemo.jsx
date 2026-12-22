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
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    ArrowLeft, ArrowRight, BookOpen, Check, Download, Lightbulb, Lock, Pause,
    Play, Plus, RefreshCw, RotateCcw, Search, Trash2, User, WifiOff, X
} from 'lucide-react';
import useConfirmDialog from '../components/useConfirmDialog';
import { CORE_MB } from './catalog';
import { ACCENT, ICON } from './look';
import useStoreDemo from './useStoreDemo';

/** Always in the app, so always on the device's row of apps. */
const BUILT_IN = [
    { to: '/enrolled-courses', name: 'My Courses', icon: BookOpen },
    { to: '/tips', name: 'Tips', icon: Lightbulb },
    { to: '/profile', name: 'Profile', icon: User }
];

const mb = (n) => `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10} MB`;

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';
const primaryBtn = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98] ${focusRing}`;
const quietBtn = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold text-ink-700 ring-1 ring-line-200 transition hover:bg-surface-50 active:scale-[0.98] ${focusRing}`;
const pill = `inline-flex min-h-11 min-w-[5.75rem] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold transition active:scale-[0.97] ${focusRing}`;

function AppIcon({ app, big }) {
    const Icon = ICON[app.id];
    return (
        <span className={`flex shrink-0 items-center justify-center ${big ? 'h-20 w-20 rounded-[1.4rem]' : 'h-14 w-14 rounded-2xl'} ${ACCENT[app.accent].tile} shadow-sm`}>
            <Icon size={big ? 38 : 26} strokeWidth={2.1} aria-hidden="true" />
        </span>
    );
}

/** One line under an app's name: where it stands right now. */
function statusOf(view) {
    const { job, percent, isInstalled, update, app } = view;
    if (job) return job.state === 'running' ? `${job.kind === 'update' ? 'Updating' : 'Installing'} · ${percent}%` : job.state === 'lost' ? 'Connection dropped' : `Paused at ${percent}%`;
    if (update) return `Update ready · version ${app.update.version}`;
    if (isInstalled) return `Installed · ${mb(view.installedMb)}`;
    return mb(view.pendingMb);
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
    if (update) return <button type="button" className={`${pill} bg-brand-600 text-white hover:bg-brand-700`} onClick={() => store.update(app.id)} aria-label={`Update ${app.name}`}>Update</button>;
    if (isInstalled) return <button type="button" className={`${pill} ${onDark ? 'bg-white text-slate-900 hover:bg-white/90' : 'text-ink-800 ring-1 ring-line-200 hover:bg-surface-50'}`} onClick={() => onOpen(app)} aria-label={`Open ${app.name}`}>Open</button>;
    return <button type="button" className={`${pill} ${onDark ? 'bg-white text-slate-900 hover:bg-white/90' : 'bg-brand-50 text-link hover:bg-brand-100'}`} onClick={() => store.get(app.id)} aria-label={`Install ${app.name}, ${mb(view.pendingMb)}`}>Install</button>;
}

/* ------------------------------------------------------------------ device */

function DockTile({ view, onDetails }) {
    const { app, isInstalled, job, percent } = view;
    const Icon = ICON[app.id];
    const accent = ACCENT[app.accent];
    const tile = 'relative flex h-14 w-14 items-center justify-center rounded-2xl transition group-hover:-translate-y-0.5';
    const wrap = 'group flex w-[4.75rem] flex-col items-center gap-1.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';
    const label = 'w-full truncate text-center text-[11px] font-semibold';

    if (isInstalled) {
        return (
            <Link to={app.route} className={wrap} aria-label={`Open ${app.name}`}>
                <span className={`${tile} ${accent.tile} shadow-lg shadow-black/30`}>
                    <Icon size={26} strokeWidth={2.1} aria-hidden="true" />
                    {view.update && <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-amber-400 ring-2 ring-[#0d1322]" aria-hidden="true" />}
                </span>
                <span className={`${label} text-white`}>{app.name}</span>
            </Link>
        );
    }

    const downloading = Boolean(job);
    return (
        <button type="button" onClick={() => onDetails(app.id)} className={wrap} aria-label={downloading ? `${app.name}, ${percent}% installed` : `${app.name}, not installed`}>
            <span className={`${tile} ${downloading ? 'bg-white/10' : 'border border-dashed border-white/30'} text-white/60`}>
                {downloading ? <Icon size={24} aria-hidden="true" /> : <Plus size={22} aria-hidden="true" />}
                {downloading && (
                    <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden="true">
                        <circle cx="28" cy="28" r="26" fill="none" stroke={accent.ring} strokeWidth="3" strokeLinecap="round"
                            strokeDasharray={163.4} strokeDashoffset={163.4 * (1 - percent / 100)} className="transition-[stroke-dashoffset] duration-150" />
                    </svg>
                )}
            </span>
            <span className={`${label} text-white/60`}>{downloading ? `${percent}%` : app.name}</span>
        </button>
    );
}

function Device({ store, onDetails }) {
    const { used, total, saved } = store.storage;
    return (
        <section aria-labelledby="x3-device" className="relative overflow-hidden rounded-[1.75rem] bg-[#0d1322] p-5 text-white shadow-[0_28px_60px_-36px_rgba(13,19,34,0.9)] ring-1 ring-white/10 sm:p-6">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl" />
            <div className="relative">
                <div className="flex items-baseline justify-between gap-3">
                    <h2 id="x3-device" className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">On this device</h2>
                    <p className="text-xs font-semibold text-white/60">of {mb(total)}</p>
                </div>
                <p className="mt-2 flex items-baseline gap-2">
                    <span className="text-4xl font-black tabular-nums tracking-tight">{Math.round(used)}</span>
                    <span className="text-lg font-bold text-white/70">MB</span>
                </p>
                <p className="mt-1 text-sm text-white/70">
                    {saved > 0.05 ? `${mb(saved)} stays off your device until you install it.` : 'Every app is fully installed.'}
                </p>

                {/* One slot per app, as wide as the app is big; the fill is what has arrived. */}
                <div className="mt-5 flex h-3 gap-1" role="img" aria-label={`${Math.round(used)} of ${Math.round(total)} megabytes on this device`}>
                    <span className="rounded-full bg-slate-200" style={{ flex: `${CORE_MB} 1 0%` }} />
                    {store.views.map((v) => (
                        <span key={v.app.id} className="min-w-1.5 overflow-hidden rounded-full bg-white/10" style={{ flex: `${v.fullMb} 1 0%` }}>
                            <span className={`block h-full rounded-full transition-[width] duration-200 ${ACCENT[v.app.accent].seg} ${v.job?.state === 'running' ? 'animate-pulse' : ''}`}
                                style={{ width: `${(v.onDeviceMb / v.fullMb) * 100}%` }} />
                        </span>
                    ))}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <dt className="flex min-w-0 items-center gap-1.5 font-semibold text-white/70"><span className="h-2 w-2 shrink-0 rounded-full bg-slate-200" aria-hidden="true" /><span className="truncate">The app</span></dt>
                        <dd className="shrink-0 font-bold tabular-nums">{mb(CORE_MB)}</dd>
                    </div>
                    {store.views.map((v) => (
                        <div key={v.app.id} className="flex items-center justify-between gap-2">
                            <dt className="flex min-w-0 items-center gap-1.5 font-semibold text-white/70"><span className={`h-2 w-2 shrink-0 rounded-full ${ACCENT[v.app.accent].seg}`} aria-hidden="true" /><span className="truncate">{v.app.name}</span></dt>
                            <dd className="shrink-0 font-bold tabular-nums">{v.onDeviceMb > 0.05 ? mb(v.onDeviceMb) : <span className="font-semibold text-white/45">–</span>}</dd>
                        </div>
                    ))}
                </dl>

                <div className="mt-5 border-t border-white/10 pt-4">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">Your apps</h3>
                    <ul className="mt-2 flex flex-wrap gap-x-1 gap-y-2">
                        {store.views.map((v) => <li key={v.app.id}><DockTile view={v} onDetails={onDetails} /></li>)}
                        {BUILT_IN.map(({ to, name, icon: Icon }) => (
                            <li key={to}>
                                <Link to={to} aria-label={`Open ${name}`} className="group flex w-[4.75rem] flex-col items-center gap-1.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
                                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-white/85 transition group-hover:-translate-y-0.5"><Icon size={24} aria-hidden="true" /></span>
                                    <span className="w-full truncate text-center text-[11px] font-semibold text-white/75">{name}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------- lists */

function AppListRow({ view, store, onOpen, onDetails }) {
    const { app, job, percent } = view;
    return (
        <li className="relative flex items-center gap-3 px-3 py-3 sm:px-4">
            <button type="button" onClick={() => onDetails(app.id)} className={`flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl text-left ${focusRing}`}>
                <AppIcon app={app} />
                <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-ink-900">{app.name}</span>
                    <span className="block truncate text-xs font-semibold text-ink-500">{app.category} · {statusOf(view)}</span>
                    <span className="mt-0.5 hidden truncate text-xs text-ink-500 sm:block">{app.tagline}</span>
                </span>
            </button>
            <RowAction view={view} store={store} onOpen={onOpen} />
            {job && (
                <span className="absolute inset-x-4 bottom-0 h-0.5 overflow-hidden rounded-full bg-surface-100" aria-hidden="true">
                    <span className={`block h-full transition-[width] duration-150 ${job.state === 'lost' ? 'bg-rose-400' : ACCENT[app.accent].bar}`} style={{ width: `${percent}%` }} />
                </span>
            )}
        </li>
    );
}

function AppList({ views, ...rest }) {
    return (
        <ul className="divide-y divide-line-100 overflow-hidden rounded-[1.5rem] bg-surface shadow-sm ring-1 ring-line-200">
            {views.map((v) => <AppListRow key={v.app.id} view={v} {...rest} />)}
        </ul>
    );
}

function Featured({ view, store, onOpen, onDetails }) {
    const { app } = view;
    return (
        <section aria-label={`Featured: ${app.name}`} className="relative overflow-hidden rounded-[1.75rem] bg-slate-900 shadow-sm">
            <img src={app.cover} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: app.coverAt }} />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
            <div className="relative flex min-h-[13rem] flex-col justify-end p-4 sm:min-h-[16rem] sm:p-6">
                <div className="flex items-end gap-3.5">
                    <button type="button" onClick={() => onDetails(app.id)} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                        <AppIcon app={app} />
                        <span className="min-w-0 text-white">
                            <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Featured</span>
                            <span className="block truncate text-lg font-black sm:text-xl">{app.name}</span>
                            <span className="block truncate text-xs text-white/80 sm:text-sm">{app.tagline}</span>
                        </span>
                    </button>
                    <RowAction view={view} store={store} onOpen={onOpen} onDark />
                </div>
            </div>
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
                                ? <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><Check size={13} strokeWidth={3} aria-hidden="true" />Installed</span>
                                : p.required && <Lock size={13} className="text-ink-400" aria-hidden="true" />}
                            <span className="w-14 shrink-0 text-right text-xs font-bold tabular-nums text-ink-600">{mb(p.mb)}</span>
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
            : job.kind === 'update' ? `Updating to version ${app.update.version}` : `Installing ${current?.name || app.name}`;
    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
                <p className={`flex min-w-0 items-center gap-1.5 font-bold ${lost ? 'text-rose-700' : 'text-ink-800'}`}>
                    {lost && <WifiOff size={15} className="shrink-0" aria-hidden="true" />}
                    <span className="truncate">{title}</span>
                </p>
                <p className="shrink-0 font-semibold tabular-nums text-ink-500">{mb(job.done)} of {mb(job.total)}</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${app.name} download`}>
                <div className={`h-full rounded-full transition-[width] duration-150 ${lost ? 'bg-rose-400' : ACCENT[app.accent].bar}`} style={{ width: `${percent}%` }} />
            </div>
            {lost && <p className="mt-2 text-xs text-ink-500">Nothing is lost. The {mb(job.done)} already here is kept, and it carries on from there.</p>}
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
        <div className="min-w-0 flex-1 px-3 text-center first:pl-0 last:pr-0">
            <dd className="truncate text-sm font-black tabular-nums text-ink-900">{children}</dd>
            <dt className="mt-0.5 truncate text-[11px] font-semibold text-ink-500">{label}</dt>
        </div>
    );
}

function AppPage({ view, store, onBack, onOpen, onUninstall }) {
    const { app, isInstalled, job, update, pendingMb, installed } = view;
    const news = update || view.version === app.update.version
        ? { version: app.update.version, notes: app.update.notes }
        : { version: app.version, notes: 'First release in the X3 Store.' };

    return (
        <article aria-labelledby="x3-app-name" className="space-y-7">
            <button type="button" onClick={onBack} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-ink-600 hover:text-ink-900 ${focusRing}`}>
                <ArrowLeft size={16} aria-hidden="true" />X3 Store
            </button>

            <header className="flex items-center gap-4 sm:gap-5">
                <AppIcon app={app} big />
                <div className="min-w-0">
                    <h1 id="x3-app-name" className="truncate text-2xl font-black tracking-tight text-ink-900 sm:text-3xl">{app.name}</h1>
                    <p className="mt-0.5 text-sm font-semibold text-link">Yaticorp · {app.category}</p>
                    <p className="mt-1 text-sm text-ink-500">{app.tagline}</p>
                </div>
            </header>

            <dl className="flex divide-x divide-line-200 border-y border-line-200 py-3">
                <Fact label={isInstalled ? 'On this device' : 'Download size'}>{mb(isInstalled ? view.installedMb : pendingMb)}</Fact>
                <Fact label="Version">{view.version}</Fact>
                <Fact label="Parts">{isInstalled ? `${installed.length} of ${app.packs.length}` : app.packs.length}</Fact>
                <Fact label="Offline">Yes</Fact>
            </dl>

            <div>
                {job ? <Progress view={view} store={store} /> : isInstalled ? (
                    <div className="flex flex-wrap gap-2.5">
                        <button type="button" className={`${quietBtn} flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => onUninstall(view)}><Trash2 size={16} aria-hidden="true" />Uninstall</button>
                        {update
                            ? <button type="button" className={`${primaryBtn} flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => store.update(app.id)}><RefreshCw size={16} aria-hidden="true" />Update · {mb(app.update.mb)}</button>
                            : <button type="button" className={`${primaryBtn} animate-pop-in flex-1 sm:flex-none sm:min-w-[9rem]`} onClick={() => onOpen(app)}>Open<ArrowRight size={16} aria-hidden="true" /></button>}
                        {update && <button type="button" className={`${quietBtn} w-full sm:w-auto`} onClick={() => onOpen(app)}>Open<ArrowRight size={16} aria-hidden="true" /></button>}
                    </div>
                ) : (
                    <>
                        <button type="button" className={`${primaryBtn} w-full sm:w-auto sm:min-w-[14rem]`} onClick={() => store.get(app.id)}><Download size={16} aria-hidden="true" />Install · {mb(pendingMb)}</button>
                        <p className="mt-2.5 text-xs text-ink-500">Installs the recommended parts. Change them under "What gets installed".</p>
                    </>
                )}
            </div>

            {app.shots.length > 0 && (
                <ul aria-label={`${app.name} pictures`} className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                    {app.shots.map((src) => (
                        <li key={src} className="shrink-0"><img src={src} alt="" loading="lazy" className="h-40 w-auto max-w-[80vw] rounded-2xl object-cover ring-1 ring-line-200 sm:h-48" /></li>
                    ))}
                </ul>
            )}

            <section aria-labelledby="x3-new">
                <h2 id="x3-new" className="text-lg font-bold text-ink-900">What's new</h2>
                <p className="mt-0.5 text-xs font-semibold text-ink-500">Version {news.version}{update ? ' · ready to update' : ''}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{news.notes}</p>
            </section>

            <section aria-labelledby="x3-about">
                <h2 id="x3-about" className="text-lg font-bold text-ink-900">About this app</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{app.about}</p>
            </section>

            <section aria-labelledby="x3-parts">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 id="x3-parts" className="text-lg font-bold text-ink-900">What gets installed</h2>
                        <p className="mt-0.5 text-sm text-ink-500">Untick a part to keep the download small. You can add it later.</p>
                    </div>
                    {isInstalled && !job && pendingMb > 0 && (
                        <button type="button" className={quietBtn} onClick={() => store.get(app.id)}><Download size={16} aria-hidden="true" />Add {mb(pendingMb)}</button>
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
    const featured = store.views.find((v) => v.app.cover && !v.isInstalled) || store.views.find((v) => v.app.cover);

    // An app's page starts at its top, and so does the list on the way back.
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [openId]);

    const details = (id) => setParams({ app: id });
    const open = (app) => navigate(app.route);
    const uninstall = async (view) => {
        const yes = await confirm({
            title: `Uninstall ${view.app.name}?`,
            message: `This frees ${mb(view.installedMb)} on this device. Your progress and scores stay on your account, and you can install it again whenever you like.`,
            confirmLabel: 'Uninstall',
            destructive: true
        });
        if (yes) store.remove(view.app.id);
    };
    const lists = { store, onOpen: open, onDetails: details };
    const tabs = [['apps', 'Apps', 0], ['installed', 'Installed', installedViews.length], ['updates', 'Updates', updateViews.length]];

    return (
        <div ref={top} className="animate-fade-in scroll-mt-24 pb-12">
            <div className="grid gap-8 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                    {openView ? (
                        <AppPage view={openView} store={store} onBack={() => setParams({})} onOpen={open} onUninstall={uninstall} />
                    ) : (
                        <div className="space-y-5">
                            <header>
                                <h1 className="text-2xl font-black tracking-tight text-ink-900 sm:text-3xl">X3 Store</h1>
                                <p className="mt-1 text-sm text-ink-600 sm:text-base">Install the apps you want. Update or uninstall them any time.</p>
                            </header>

                            <div className="relative">
                                <label htmlFor="x3-search" className="sr-only">Search apps</label>
                                <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                                <input id="x3-search" type="search" value={query} placeholder="Search apps" autoComplete="off"
                                    onChange={(e) => { setQuery(e.target.value); setTab('apps'); }}
                                    className="h-12 w-full rounded-full bg-surface pl-11 pr-12 text-sm font-semibold text-ink-900 shadow-sm ring-1 ring-line-200 placeholder:font-medium placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 [&::-webkit-search-cancel-button]:hidden" />
                                {query && (
                                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className={`absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-ink-500 hover:bg-surface-100 ${focusRing}`}>
                                        <X size={16} aria-hidden="true" />
                                    </button>
                                )}
                            </div>

                            <div className="flex gap-1 border-b border-line-200" role="group" aria-label="Store sections">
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
                                    {!q && featured && <Featured view={featured} {...lists} />}
                                    {found.length ? (
                                        <section aria-labelledby="x3-all">
                                            <h2 id="x3-all" className="mb-3 text-lg font-bold text-ink-900">{q ? `Results for "${query.trim()}"` : 'All apps'}</h2>
                                            <AppList views={found} {...lists} />
                                        </section>
                                    ) : (
                                        <Empty title={`No apps match "${query.trim()}"`}>
                                            <button type="button" className={`${quietBtn} mt-3`} onClick={() => setQuery('')}>Clear search</button>
                                        </Empty>
                                    )}
                                </div>
                            )}

                            {tab === 'installed' && (
                                <div className="space-y-5">
                                    <div className="lg:hidden"><Device store={store} onDetails={details} /></div>
                                    {installedViews.length ? <AppList views={installedViews} {...lists} /> : (
                                        <Empty title="Nothing installed yet">
                                            <p>Apps you install appear here, with the space each one uses.</p>
                                            <button type="button" className={`${primaryBtn} mt-4`} onClick={() => setTab('apps')}>Browse apps</button>
                                        </Empty>
                                    )}
                                </div>
                            )}

                            {tab === 'updates' && (updateViews.length ? (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-sm font-bold text-ink-800">{updateViews.length === 1 ? '1 update available' : `${updateViews.length} updates available`}</p>
                                        <button type="button" className={primaryBtn} onClick={store.updateAll}><RefreshCw size={16} aria-hidden="true" />Update all</button>
                                    </div>
                                    <AppList views={updateViews} {...lists} />
                                </div>
                            ) : (
                                <Empty title="Your apps are up to date">
                                    <p>New versions appear here. In this demo, publish one from the demo controls below.</p>
                                </Empty>
                            ))}
                        </div>
                    )}
                </div>

                <aside className="hidden lg:col-span-4 lg:block">
                    <div className="sticky top-6"><Device store={store} onDetails={details} /></div>
                </aside>
            </div>

            <aside aria-labelledby="x3-demo" className="mt-10 rounded-2xl border border-dashed border-line-300 p-4 sm:p-5">
                <h2 id="x3-demo" className="text-sm font-bold text-ink-800">Demo controls <span className="font-semibold text-ink-500">· not part of the real screen</span></h2>
                <p className="mt-1 text-xs text-ink-500">Downloads on this page are simulated. Nothing is fetched or deleted, and Open goes to the real page.</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Switch on={store.slow} onChange={() => store.flag('slow')}>Slow network</Switch>
                    <Switch on={store.drop} onChange={() => store.flag('drop')}>Drop the connection mid-download</Switch>
                    <button type="button" className={`${quietBtn} disabled:cursor-not-allowed disabled:opacity-50`} disabled={!anyInstalled} title={anyInstalled ? undefined : 'Install an app first'} onClick={() => { store.publish(); setTab('updates'); setParams({}); }}>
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
