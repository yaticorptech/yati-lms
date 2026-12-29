/**
 * Sign in with Apple for influencers (2026-12-29): what is behind the button (AppleButton.jsx).
 *
 *   in the iPhone / iPad app   Apple's own sheet (native/appleSignIn.js): Face ID, no browser.
 *   on the website             Apple's pop-up (Sign in with Apple JS), in a browser on a Mac, iPhone or iPad,
 *                              once the server has a Services ID (APPLE_SERVICE_ID); until then, no button.
 *
 * Either way Apple answers with an identity token, which /api/influencer/auth/apple checks and answers as
 * /auth/google does: the influencer signed in, or { needsRegistration, ticket, … } for a new Apple ID.
 */
import { useEffect, useState } from 'react';
import influencerApi, { loadAuthConfig } from './influencerSession';
import { isNative } from '../native/platform';
import { AppleSignIn, hasAppleSheet } from '../native/appleSignIn';

const onAppleDevice = () => /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform || ''} ${navigator.userAgent || ''}`);
/** How this device would sign in with Apple: 'app' (the sheet), 'web' (the pop-up) or '' (not offered). */
export const appleWhere = () => (hasAppleSheet() ? 'app' : !isNative() && onAppleDevice() ? 'web' : '');

/** Whether to show the button: at once in the iOS app; on the website once the server says Apple is set up. */
export function useAppleOffered() {
    const where = appleWhere();
    const [offered, setOffered] = useState(where === 'app');
    useEffect(() => {
        if (where !== 'web') return undefined;
        let on = true;
        loadAuthConfig().then((c) => { if (on && c.appleClientId) setOffered(true); }).catch(() => {});
        return () => { on = false; };
    }, [where]);
    return offered;
}

let appleJs = null;
const loadAppleJs = () => {
    if (window.AppleID?.auth) return Promise.resolve(window.AppleID);
    if (!appleJs) {
        appleJs = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
            s.async = true;
            s.onload = () => (window.AppleID?.auth ? resolve(window.AppleID) : reject(new Error('apple')));
            s.onerror = () => { appleJs = null; reject(new Error('apple')); };
            document.head.appendChild(s);
        });
    }
    return appleJs;
};

// The server's nonce for one sign-in ({ nonce } goes to Apple, { proof } back to the server). Good for ten
// minutes there; asked again here after eight, and after each use.
export const NONCE_FRESH = 8 * 60 * 1000;
let ready = null;
const freshNonce = async () => {
    if (ready && Date.now() - ready.at < NONCE_FRESH) return ready;
    const { data } = await influencerApi.post('/auth/apple/start');
    ready = { nonce: data.nonce, proof: data.proof, at: Date.now() };
    return ready;
};

/**
 * Everything the tap needs, fetched ahead of it. Safari opens a pop-up only straight from the tap, so on the
 * website nothing may be waited for between the tap and Apple's window.
 */
export const prepareApple = () => Promise.all([freshNonce(), appleWhere() === 'web' ? loadAppleJs() : null, appleWhere() === 'web' ? loadAuthConfig() : null]).catch(() => {});

// Closing Apple's sheet or window is a choice, not an error: nothing is shown for it.
const cancelled = () => Object.assign(new Error('Apple sign-in was cancelled.'), { cancelled: true });
const FAILED = 'Apple sign-in could not finish. Please try again.';

const fromSheet = async (nonce) => {
    try {
        const r = await AppleSignIn.authorize({ nonce });
        return { identityToken: r.identityToken, name: r.name || '', authorizationCode: r.authorizationCode || '' };
    } catch (e) {
        if (e?.code === 'CANCELLED') throw cancelled();
        throw new Error(e?.code === 'UNIMPLEMENTED' ? 'Update the app to sign in with Apple.' : FAILED);
    }
};

const fromPopup = async (nonce) => {
    const [AppleID, config] = await Promise.all([loadAppleJs().catch(() => { throw new Error('Apple sign-in could not load. Check your connection and try again.'); }), loadAuthConfig()]);
    if (!config.appleClientId) throw new Error('Apple sign-in is not set up yet. Contact support.');
    // redirectURI must be listed under the Services ID's Return URLs, even though the pop-up never goes there.
    const redirectUri = `${window.location.origin}/influencer/login`;
    AppleID.auth.init({ clientId: config.appleClientId, scope: 'name email', redirectURI: redirectUri, nonce, usePopup: true });
    try {
        const r = await AppleID.auth.signIn();
        // Apple gives the name only the first time this Apple ID signs in here.
        const n = r?.user?.name;
        return { identityToken: r?.authorization?.id_token, name: [n?.firstName, n?.lastName].filter(Boolean).join(' '), authorizationCode: r?.authorization?.code || '', redirectUri };
    } catch (e) {
        if (['popup_closed_by_user', 'user_cancelled_authorize'].includes(e?.error)) throw cancelled();
        throw new Error(e?.error === 'popup_blocked_by_browser' ? 'Apple sign-in could not open. Allow pop-ups and try again.' : FAILED);
    }
};

/** Apple's sheet or pop-up → the server's answer ({ token, … } or { needsRegistration, ticket, … }). */
export const continueWithApple = async () => {
    const { nonce, proof } = await freshNonce();
    const got = appleWhere() === 'app' ? await fromSheet(nonce) : await fromPopup(nonce);
    ready = null;
    if (!got.identityToken) throw new Error(FAILED);
    // Apple's one-time code goes along too: the server keeps what it needs to revoke Apple's tokens if the account is ever deleted.
    return (await influencerApi.post('/auth/apple', { identityToken: got.identityToken, proof, name: got.name, authorizationCode: got.authorizationCode, redirectUri: got.redirectUri })).data;
};

/** The server's words for a failed Apple sign-in. */
export const appleError = (e) => e?.response?.data?.message || (e?.request && !e?.response ? 'Check your connection and try again.' : e?.message) || 'Apple sign-in failed.';
