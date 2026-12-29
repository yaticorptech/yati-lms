/**
 * @description Where the student's Dashboard lives in the browser's address bar.
 *
 * On its own site and inside the mobile app the Dashboard is the root, `/`. On the combined website (the `site`
 * build: one address for the Yaticorp X3 website, this app and the admin) the root is the X3 website, so the
 * Dashboard is at /dashboard. Inside the app nothing changes: every route, link and `pathname === '/'` check still
 * says `/`; src/site/SiteRouter.jsx translates between the two at the address bar.
 *
 * Only a full page load has to know: `window.location.assign(HOME_URL)`, never `assign('/')`.
 */
export const COMBINED_SITE = import.meta.env.MODE === 'site';
export const HOME_URL = COMBINED_SITE ? '/dashboard' : '/';
