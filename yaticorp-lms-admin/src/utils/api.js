/**
 * @description Axios instance for admin API calls with auth token interceptor and 401 redirect
 */
import axios from 'axios';
import { getViewedOrganization } from './viewOrganization';
import { getViewedStaff } from './viewStaff';

const apiBaseURL = import.meta.env.VITE_API_URL;

if (!apiBaseURL) {
    console.warn(
        '[API] WARNING: VITE_API_URL environment variable is not set. ' +
        'All API requests will fall back to http://localhost:5000/api. ' +
        'This will NOT work in production. Set VITE_API_URL in your hosting environment.'
    );
}

const api = axios.create({
    baseURL: apiBaseURL || 'http://localhost:5000/api',
});

// ✅ REQUEST INTERCEPTOR (already correct)
api.interceptors.request.use(config => {
    const token = localStorage.getItem('adminToken');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    // A superadmin looking at an organization's panel: say which one, on that
    // panel's own requests only — its pages and its Competitions tab. See
    // utils/viewOrganization.js.
    const viewed = getViewedOrganization();
    const url = String(config.url || '');
    if (viewed && (url.startsWith('/organizations/me') || url.startsWith('/competitions/org') || url.startsWith('/linguistic/org'))) {
        config.headers['X-View-Organization'] = viewed.id;
    }
    // The organization's administrator in one of its Campus sign-ins' dashboards: say whose, on the
    // organization panel's own requests. See utils/viewStaff.js.
    const staff = getViewedStaff();
    if (staff && url.startsWith('/organizations/me')) {
        config.headers['X-View-Staff'] = staff.id;
    }
    return config;
});

// 🔥 ADD THIS BLOCK (VERY IMPORTANT)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        console.log("API ERROR:", error?.response);

        // If token expired or unauthorized — but NOT for the login/auth calls,
        // whose 401 ("Invalid email or password") must surface as a form error
        // instead of triggering a full-page redirect that swallows the message.
        const url = error.config?.url || '';
        // Any /auth/* 401 is a credential/secret error that must surface on the
        // form, not trigger a full-page redirect that swallows the message and
        // bounces the user to the org-admin login.
        const isAuthCall = url.includes('/auth/');
        // A 401 from another kind of sign-in (student, parent, influencer) is
        // not the admin's session ending: it is what a route the server does
        // not have yet (the app talks to production, which may be behind)
        // answers when it falls through to the students' routes. The admin
        // guards never send these, so the page shows its error and the admin
        // stays signed in.
        const body = error.response?.data || {};
        const otherAccount = body.message === 'Not authorized or account inactive'
            || /^Not authorized as an? /.test(body.message || '')
            || body.code === 'DEVICE_NOT_ALLOWED' || body.code === 'SESSION_REPLACED';
        if (error.response?.status === 401 && !isAuthCall && !otherAccount) {
            localStorage.removeItem("adminToken");
            localStorage.removeItem("adminData");

            // redirect to login
            // Under /admin/ in the mobile app, so the admin login, not the students'.
            window.location.replace(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/login`);
        }

        return Promise.reject(error);
    }
);

export default api;