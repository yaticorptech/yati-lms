/**
 * "Continue with Google" for influencers (2026-11-24). Loads Google Identity Services once, asks Google for an
 * access token (openid email profile) and hands it to /api/influencer/auth/google, which either signs the
 * influencer in or answers that the Google account still needs registering.
 */
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import influencerApi from './influencerSession';
import { isNative } from '../native/platform';
import { APP_RETURN_URL, RETURN_PAGE } from '../native/googleReturn';

let gisPromise = null;
const loadGis = () => {
    if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
    if (!gisPromise) {
        gisPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://accounts.google.com/gsi/client';
            s.async = true;
            s.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google) : reject(new Error('gis')));
            s.onerror = () => { gisPromise = null; reject(new Error('gis')); };
            document.head.appendChild(s);
        });
    }
    return gisPromise;
};

let clientIdPromise = null;
const loadClientId = () => {
    if (!clientIdPromise) {
        clientIdPromise = influencerApi.get('/auth/config').then((r) => r.data.googleClientId || '')
            .catch((e) => { clientIdPromise = null; throw e; });
    }
    return clientIdPromise;
};

/** Opens Google's account chooser → a Google access token (openid email profile). */
export const googleAccessToken = async () => {
    const [google, clientId] = await Promise.all([loadGis(), loadClientId()]);
    if (!clientId) throw new Error('Google sign-in is not set up yet. Contact support.');
    return new Promise((resolve, reject) => {
        const client = google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: 'openid email profile',
            prompt: 'select_account',
            callback: (r) => (r?.access_token ? resolve(r.access_token) : reject(new Error(r?.error_description || 'Google sign-in was cancelled.'))),
            error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'Google sign-in was cancelled.' : 'Google sign-in could not open. Allow pop-ups and try again.'))
        });
        client.requestAccessToken();
    });
};

/** Google's account chooser → the server's answer ({ token, … } or { needsRegistration, ticket, … }). */
export const continueWithGoogle = async () => (await influencerApi.post('/auth/google', { accessToken: await googleAccessToken() })).data;

/** The server's words for a failed Google sign-in. */
export const googleError = (e) => e?.response?.data?.message || (e?.request && !e?.response ? 'Check your connection and try again.' : e?.message) || 'Google sign-in failed.';

const GoogleMark = () => (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
);

// Google refuses to sign in inside an app's web view, so in the Android/iOS app the sign-in happens in the
// phone's browser, on the website's /influencer-google page, and the app waits for the answer (2026-12-09):
// the server keeps it under a one-time hand-off (server: src/influencers/handoff.js).
const SITE = String(import.meta.env.VITE_SITE_URL || 'https://learn.yaticorp.com').replace(/\/+$/, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function AppGoogleButton({ onResult, onError, label, disabled }) {
    const [waiting, setWaiting] = useState(false);
    const cancel = useRef(null);
    useEffect(() => () => cancel.current?.(), []);
    const click = async () => {
        onError?.('');
        let stopped = false;
        cancel.current = () => { stopped = true; };
        setWaiting(true);
        try {
            const { data: h } = await influencerApi.post('/auth/handoff');
            window.open(`${SITE}/influencer-google#h=${encodeURIComponent(h.id)}`, '_blank');   // the system browser, in the app
            const until = Date.now() + (h.expiresIn || 600) * 1000;
            while (!stopped && Date.now() < until) {
                await wait(2000);
                if (stopped) return;
                try {
                    const { data } = await influencerApi.get(`/auth/handoff/${encodeURIComponent(h.id)}`, { params: { secret: h.secret } });
                    if (data.result) {
                        import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {});
                        setWaiting(false);
                        await onResult(data.result);
                        return;
                    }
                } catch (e) {
                    if (e.response?.status === 410) throw e;
                    // No connection for a moment: keep waiting.
                }
            }
            if (!stopped) throw new Error('Google sign-in took too long. Tap Continue with Google to try again.');
        } catch (e) {
            if (!stopped) onError?.(googleError(e));
        } finally {
            if (!stopped) setWaiting(false);
        }
    };
    const stop = () => { cancel.current?.(); setWaiting(false); };
    if (waiting) {
        return (
            <div className="flex w-full flex-col items-center gap-2 rounded-xl bg-white px-4 py-3.5 text-center text-sm text-slate-700 ring-1 ring-black/5">
                <span className="flex items-center gap-2 font-semibold text-slate-800"><Loader2 size={18} className="animate-spin text-slate-500" /> Finish signing in with Google in your browser…</span>
                <span className="text-xs text-slate-500">This screen moves on by itself when you are done.</span>
                <button type="button" onClick={stop} className="text-xs font-bold text-rose-600 hover:underline">Cancel</button>
            </div>
        );
    }
    return (
        <button type="button" onClick={click} disabled={disabled}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 ring-1 ring-black/5 disabled:opacity-70">
            <GoogleMark /> {label}
        </button>
    );
}

/** The button itself. onResult gets the server's answer; onError a message. */
export default function GoogleButton({ onResult, onError, label = 'Continue with Google', disabled = false }) {
    const [busy, setBusy] = useState(false);
    if (isNative()) return <AppGoogleButton onResult={onResult} onError={onError} label={label} disabled={disabled} />;
    const click = async () => {
        setBusy(true);
        onError?.('');
        try { await onResult(await continueWithGoogle()); }
        catch (e) { onError?.(googleError(e)); }
        finally { setBusy(false); }
    };
    return (
        <button type="button" onClick={click} disabled={busy || disabled}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.6)] ring-1 ring-black/5 transition-all duration-200 hover:bg-slate-50 hover:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.7)] focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-400/40 disabled:cursor-wait disabled:opacity-70">
            {busy ? <Loader2 size={18} className="animate-spin text-slate-500" /> : <GoogleMark />}
            {busy ? 'Waiting for Google…' : label}
        </button>
    );
}
