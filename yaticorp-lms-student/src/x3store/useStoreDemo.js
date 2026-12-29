/**
 * The X3 Store demo's state: what is on the device, what is ticked, and any
 * download in flight.
 *
 * Nothing is fetched or deleted. A "download" is a counter that climbs on a
 * timer, so the screen can be judged before any asset is moved out of the
 * app. The real version keeps this shape and swaps the timer for the
 * Filesystem plugin (phone) or the browser cache (web).
 *
 * Saved in localStorage so a reload keeps what was "installed"; a download
 * that was running comes back paused, as a real one would after the app closes.
 */
import { useEffect, useMemo, useReducer, useState } from 'react';
import { APPS, CORE_MB, defaultPick, fullSize, sizeOf } from './catalog';

const KEY = 'x3store.demo.v2';
/** Sent on this window when what is installed (or has an update) changes, for the menu and Home. */
const CHANGED = 'x3store:changed';
let lastSaid = null;
const TICK_MS = 120;
/** Megabytes per tick: about 4.5 MB a second, or 1 MB a second on "slow". */
const RATE = { normal: 0.55, slow: 0.12 };
/** How far a download gets before the demo's "drop the connection" cuts it. */
const DROP_AT = 0.45;

function fresh() {
    return {
        apps: Object.fromEntries(APPS.map((a) => [a.id, { installed: [], pick: defaultPick(a), job: null, update: false, updated: false }])),
        slow: false,
        drop: false,
        notice: ''
    };
}

function load() {
    const state = fresh();
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (!saved?.apps) return state;
        for (const app of APPS) {
            const was = saved.apps[app.id];
            if (!was) continue;
            const known = (ids) => (Array.isArray(ids) ? ids.filter((id) => app.packs.some((p) => p.id === id)) : []);
            const required = app.packs.filter((p) => p.required).map((p) => p.id);
            state.apps[app.id] = {
                installed: known(was.installed),
                // Every part comes ticked each time the store opens (2026-12-22, the user: "every part should be
                // ticked, in every feature"); an untick lasts while the page is open. A download in flight keeps its own.
                pick: was.job ? [...new Set([...required, ...known(was.pick)])] : defaultPick(app),
                update: Boolean(was.update),
                updated: Boolean(was.updated),
                job: was.job ? { ...was.job, packs: known(was.job.packs), state: was.job.state === 'running' ? 'paused' : was.job.state } : null
            };
        }
        state.slow = Boolean(saved.slow);
        state.drop = Boolean(saved.drop);
    } catch {
        // A save that cannot be read starts the demo clean.
    }
    return state;
}

/** The apps on the device, for Home's row: read once, straight from the save. */
export function installedApps() {
    const state = load();
    return APPS.filter((a) => state.apps[a.id].installed.length).map((app) => ({ app, update: state.apps[app.id].update }));
}

/** The same list, kept current: the menu and Home change the moment an app is installed or uninstalled. */
export function useInstalledApps() {
    const [apps, setApps] = useState(installedApps);
    useEffect(() => {
        const read = () => setApps(installedApps());
        window.addEventListener(CHANGED, read);
        window.addEventListener('storage', read);
        return () => { window.removeEventListener(CHANGED, read); window.removeEventListener('storage', read); };
    }, []);
    return apps;
}

const updateJob = (app) => ({ kind: 'update', packs: [], done: 0, total: app.update.mb, state: 'running', dropped: false });

function reducer(state, action) {
    const app = APPS.find((a) => a.id === action.id);
    const cur = app ? state.apps[app.id] : null;
    const put = (next, notice = state.notice) => ({ ...state, notice, apps: { ...state.apps, [app.id]: { ...cur, ...next } } });

    switch (action.type) {
        case 'get': {
            if (!cur || cur.job) return state;
            const packs = app.packs.filter((p) => cur.pick.includes(p.id) && !cur.installed.includes(p.id)).map((p) => p.id);
            if (!packs.length) return state;
            return put({ job: { kind: 'install', packs, done: 0, total: sizeOf(app, packs), state: 'running', dropped: false } }, `Downloading ${app.name}`);
        }
        case 'update':
            if (!cur || cur.job || !cur.update) return state;
            return put({ job: updateJob(app) }, `Updating ${app.name}`);
        case 'updateAll': {
            const apps = Object.fromEntries(APPS.map((a) => {
                const s = state.apps[a.id];
                return [a.id, s.update && !s.job ? { ...s, job: updateJob(a) } : s];
            }));
            return { ...state, apps, notice: 'Updating your features' };
        }
        case 'pause':
            return cur?.job?.state === 'running' ? put({ job: { ...cur.job, state: 'paused' } }, `${app.name} download paused`) : state;
        case 'resume':
            return cur?.job && cur.job.state !== 'running' ? put({ job: { ...cur.job, state: 'running' } }, `Resuming ${app.name}`) : state;
        case 'cancel':
            return cur?.job ? put({ job: null }, `${app.name} download cancelled`) : state;
        case 'toggle': {
            const pack = app?.packs.find((p) => p.id === action.pack);
            if (!pack || pack.required || cur.job || cur.installed.includes(pack.id)) return state;
            const pick = cur.pick.includes(pack.id) ? cur.pick.filter((id) => id !== pack.id) : [...cur.pick, pack.id];
            return put({ pick });
        }
        case 'remove':
            return cur ? put({ installed: [], job: null, update: false, updated: false, pick: defaultPick(app) }, `${app.name} uninstalled`) : state;
        case 'publish': {
            const apps = Object.fromEntries(APPS.map((a) => {
                const s = state.apps[a.id];
                return [a.id, s.installed.length && !s.job && !s.updated ? { ...s, update: true } : s];
            }));
            return { ...state, apps, notice: 'An update is ready' };
        }
        case 'flag':
            return { ...state, [action.name]: !state[action.name] };
        case 'reset':
            return fresh();
        case 'tick': {
            const apps = { ...state.apps };
            let notice = state.notice;
            let moved = false;
            for (const a of APPS) {
                const s = apps[a.id];
                const job = s.job;
                if (job?.state !== 'running') continue;
                moved = true;
                const done = Math.min(job.total, job.done + (state.slow ? RATE.slow : RATE.normal));
                if (state.drop && !job.dropped && done < job.total && done / job.total >= DROP_AT) {
                    apps[a.id] = { ...s, job: { ...job, done, state: 'lost', dropped: true } };
                    notice = `Connection dropped while downloading ${a.name}`;
                } else if (done >= job.total) {
                    apps[a.id] = {
                        ...s,
                        installed: [...new Set([...s.installed, ...job.packs])],
                        update: job.kind === 'update' ? false : s.update,
                        updated: job.kind === 'update' ? true : s.updated,
                        job: null
                    };
                    notice = job.kind === 'update' ? `${a.name} is up to date` : `${a.name} is ready to open`;
                } else {
                    apps[a.id] = { ...s, job: { ...job, done } };
                }
            }
            return moved ? { ...state, apps, notice } : state;
        }
        default:
            return state;
    }
}

export default function useStoreDemo() {
    const [state, dispatch] = useReducer(reducer, undefined, load);

    const running = APPS.some((a) => state.apps[a.id].job?.state === 'running');
    useEffect(() => {
        if (!running) return undefined;
        const timer = setInterval(() => dispatch({ type: 'tick' }), TICK_MS);
        return () => clearInterval(timer);
    }, [running]);

    useEffect(() => {
        try {
            localStorage.setItem(KEY, JSON.stringify({ apps: state.apps, slow: state.slow, drop: state.drop }));
            // Not on every tick of a download: only when the list of installed apps is a different list.
            const now = APPS.map((a) => `${state.apps[a.id].installed.length ? 1 : 0}${state.apps[a.id].update ? 'u' : ''}`).join();
            if (now !== lastSaid) { lastSaid = now; window.dispatchEvent(new Event(CHANGED)); }
        } catch {
            // Private browsing or a full disk: the demo still runs, it just forgets.
        }
    }, [state.apps, state.slow, state.drop]);

    const actions = useMemo(() => ({
        get: (id) => dispatch({ type: 'get', id }),
        update: (id) => dispatch({ type: 'update', id }),
        updateAll: () => dispatch({ type: 'updateAll' }),
        pause: (id) => dispatch({ type: 'pause', id }),
        resume: (id) => dispatch({ type: 'resume', id }),
        cancel: (id) => dispatch({ type: 'cancel', id }),
        toggle: (id, pack) => dispatch({ type: 'toggle', id, pack }),
        remove: (id) => dispatch({ type: 'remove', id }),
        publish: () => dispatch({ type: 'publish' }),
        flag: (name) => dispatch({ type: 'flag', name }),
        reset: () => dispatch({ type: 'reset' })
    }), []);

    /** Each app as the screen needs it: sizes worked out, the part in flight named. */
    const views = useMemo(() => APPS.map((app) => {
        const s = state.apps[app.id];
        const pending = app.packs.filter((p) => s.pick.includes(p.id) && !s.installed.includes(p.id)).map((p) => p.id);
        let current = null;
        if (s.job?.kind === 'install') {
            let upTo = 0;
            current = app.packs.filter((p) => s.job.packs.includes(p.id)).find((p) => (upTo += p.mb) > s.job.done + 0.001) || null;
        }
        const installedMb = sizeOf(app, s.installed);
        return {
            app,
            ...s,
            installedMb,
            onDeviceMb: installedMb + (s.job?.kind === 'install' ? s.job.done : 0),
            fullMb: fullSize(app),
            pending,
            pendingMb: sizeOf(app, pending),
            current,
            isInstalled: s.installed.length > 0,
            version: s.updated ? app.update.version : app.version,
            percent: s.job ? Math.round((s.job.done / s.job.total) * 100) : 0
        };
    }), [state.apps]);

    const storage = useMemo(() => {
        const used = CORE_MB + views.reduce((t, v) => t + v.onDeviceMb, 0);
        const total = CORE_MB + views.reduce((t, v) => t + v.fullMb, 0);
        return { used, total, saved: total - used };
    }, [views]);

    return { ...actions, views, storage, slow: state.slow, drop: state.drop, notice: state.notice };
}
