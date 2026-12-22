/**
 * Digital Wellbeing, student side (2026-12-18). Bridges the native @yaticorp/wellbeing plugin (Android usage stats) to
 * the server at /api/wellbeing. The student turns it on here; a parent only reads the result. Everything is a no-op on
 * the web and on iOS, where phone-wide usage cannot be read — the screen then explains it needs the Android app.
 *
 *   enable({ dateOfBirth })  grant usage access → /consent (under-18 gate) → background sync + a first sync now
 *   syncNow()                read usage and POST /sync (also used on app resume, for a near-live view)
 *   pause() / resume() / stop()
 *   status()                 GET /me (what the student's own screen shows)
 */
import { Capacitor } from '@capacitor/core';
import { Wellbeing } from '@yaticorp/wellbeing';
import api from '../utils/api';

const isAndroidApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** The /sync endpoint and the student's token, for the native background worker. */
const syncTarget = () => {
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
    return { endpoint: `${base}/wellbeing/sync`, token: localStorage.getItem('studentToken') || '' };
};

export const wellbeingSupported = () => isAndroidApp();

export async function hasUsageAccess() {
    if (!isAndroidApp()) return false;
    try { return (await Wellbeing.checkPermission()).granted; } catch { return false; }
}

/** Opens the system "Usage access" screen, then reports whether it is on now. */
export async function requestUsageAccess() {
    if (!isAndroidApp()) return false;
    try { return (await Wellbeing.requestPermission()).granted; } catch { return false; }
}

/** Read usage and send it. Returns { saved } or throws. Safe to call on resume. */
export async function syncNow() {
    if (!isAndroidApp()) return { saved: 0 };
    const data = await Wellbeing.collect({ days: 7 });
    const res = await api.post('/wellbeing/sync', data);
    return res.data;
}

/**
 * Turn sharing on. Needs the student's date of birth (the main account has none): the server checks under-18 and
 * refuses 18+. On success, starts the background sync and sends the first summary.
 */
export async function enable({ dateOfBirth } = {}) {
    if (!isAndroidApp()) { const e = new Error('ANDROID_ONLY'); e.code = 'ANDROID_ONLY'; throw e; }
    if (!(await hasUsageAccess())) {
        const granted = await requestUsageAccess();
        if (!granted) { const e = new Error('NO_PERMISSION'); e.code = 'NO_PERMISSION'; throw e; }
    }
    const device = (await Wellbeing.collect({ days: 1 }).catch(() => null))?.device || '';
    // Server turns sharing on (under-18 gate lives here).
    await api.post('/wellbeing/consent', { dateOfBirth, device });
    // Background sync + an immediate first sync so the parent sees something right away.
    const { endpoint, token } = syncTarget();
    try { await Wellbeing.start({ endpoint, token, everyMinutes: 120 }); } catch { /* collect-on-open still works */ }
    await syncNow().catch(() => {});
    return status();
}

export async function pause() {
    if (isAndroidApp()) { await Wellbeing.stop().catch(() => {}); }
    await api.post('/wellbeing/pause');
    return status();
}

export async function resume() {
    await api.post('/wellbeing/resume');
    if (isAndroidApp()) {
        const { endpoint, token } = syncTarget();
        try { await Wellbeing.start({ endpoint, token, everyMinutes: 120 }); } catch { /* ignore */ }
        await syncNow().catch(() => {});
    }
    return status();
}

export async function stop() {
    if (isAndroidApp()) { await Wellbeing.stop().catch(() => {}); }
    await api.post('/wellbeing/off');
    return status();
}

/** The student's own status, from the server. */
export async function status() {
    const res = await api.get('/wellbeing/me');
    return res.data; // { sharing, under18, age, since, lastSyncAt, device }
}
