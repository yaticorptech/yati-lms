/**
 * The signed-in influencer (2026-11-24), kept on the device under keys of its own like the parent's and
 * teacher's. One person per browser: an influencer signing in ends a student, teacher or parent session here.
 */
import axios from 'axios';
import { forgetStudent } from '../utils/sessionExpiry';
import { forgetTeacher } from '../teacher/teacherSession';
import { forgetParent } from '../parent/parentSession';

export const INFLUENCER_TOKEN = 'influencerToken';
export const INFLUENCER_DATA = 'influencerData';
/** A Google account or Apple ID with no influencer account yet, kept while its account form is filled in (InfluencerLogin.jsx). */
export const PENDING_GOOGLE = 'influencerPendingGoogle';

/** Set while a super admin is looking at a creator's portal (InfluencerAdminAccess.jsx): { by, name }. */
export const INFLUENCER_ADMIN_VIEW = 'influencerAdminViewing';
export const readInfluencerAdminView = () => {
    try { return JSON.parse(localStorage.getItem(INFLUENCER_ADMIN_VIEW) || 'null'); } catch { return null; }
};

export const hasInfluencerSession = () => {
    try { return !!localStorage.getItem(INFLUENCER_TOKEN); } catch { return false; }
};
export const readInfluencer = () => {
    try { return JSON.parse(localStorage.getItem(INFLUENCER_DATA) || 'null'); } catch { return null; }
};
export const saveInfluencer = (data) => {
    try { localStorage.setItem(INFLUENCER_DATA, JSON.stringify(data)); } catch { /* storage off */ }
};
export const forgetInfluencer = () => {
    try { localStorage.removeItem(INFLUENCER_TOKEN); localStorage.removeItem(INFLUENCER_DATA); localStorage.removeItem(INFLUENCER_ADMIN_VIEW); } catch { /* storage off */ }
};

/**
 * "Sign in again to delete my account" (InfluencerDeleteAccount.jsx, pages/legal/DeleteAccount.jsx): the next
 * sign-in in this tab, within fifteen minutes, opens the delete page instead of the portal.
 */
const AFTER_SIGN_IN = 'influencerDeleteAfterSignIn';
export const deleteAfterSignIn = () => {
    try { sessionStorage.setItem(AFTER_SIGN_IN, String(Date.now())); } catch { /* storage off: they open the page from the menu */ }
};
const cameToDelete = () => {
    try {
        const at = Number(sessionStorage.getItem(AFTER_SIGN_IN));
        sessionStorage.removeItem(AFTER_SIGN_IN);
        return !!at && Date.now() - at < 15 * 60 * 1000;
    } catch { return false; }
};

/** Signed in or registered: keep the session and open the influencer portal (a full load). */
export const enterInfluencer = (data) => {
    forgetStudent();
    forgetTeacher();
    forgetParent();
    const { token, ...rest } = data;
    localStorage.removeItem(INFLUENCER_ADMIN_VIEW);
    localStorage.setItem(INFLUENCER_TOKEN, token);
    saveInfluencer(rest);
    try { sessionStorage.removeItem(PENDING_GOOGLE); } catch { /* storage off */ }
    window.location.assign(cameToDelete() ? '/influencer/delete-account' : '/influencer');
};

export const signOutInfluencer = () => {
    forgetInfluencer();
    window.location.assign('/influencer/login');
};

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/** The influencer API: its own client, so its requests never carry another account's token. */
const influencerApi = axios.create({ baseURL: `${baseURL}/influencer` });
influencerApi.interceptors.request.use((config) => {
    try {
        const token = localStorage.getItem(INFLUENCER_TOKEN);
        if (token) config.headers.Authorization = `Bearer ${token}`;
    } catch { /* no storage: the server will say 401 */ }
    return config;
});
influencerApi.interceptors.response.use((r) => r, (error) => {
    if (error.response?.status === 401 && !String(error.config?.url || '').startsWith('/auth/')) signOutInfluencer();
    return Promise.reject(error);
});

/** What sign-in needs from the server, asked once: { googleClientId, appleClientId }. */
let authConfig = null;
export const loadAuthConfig = () => {
    if (!authConfig) authConfig = influencerApi.get('/auth/config').then((r) => r.data || {}).catch((e) => { authConfig = null; throw e; });
    return authConfig;
};

export default influencerApi;
