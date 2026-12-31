/**
 * An organization's administrator working in the dashboard of one of its Campus sign-ins (2026-12-31): a
 * department's office, the examination board or the admission office — opened from Campus → Departments &
 * logins → Dashboard, without that sign-in's password.
 *
 * Which sign-in, kept per tab (sessionStorage), as a superadmin's organization is (viewOrganization.js): another
 * tab stays the administrator's own, and closing the tab ends it. The API client sends it as the X-View-Staff
 * header on the organization panel's requests; the server lets only the organization's own administrator use
 * it (or a superadmin working in that organization's panel, in their place), only for a sign-in of that
 * organization, and answers as that sign-in — the same pages, the same limits —
 * while its audit log keeps the administrator's name (organizations/middleware/authMiddleware.js).
 *
 * The page is loaded again on the way in and out, so the shell asks afresh who is signed in and nothing read as
 * the other account stays on screen.
 */
const KEY = 'viewStaff';
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** { id, name, office } of the sign-in whose dashboard is open in this tab, or null. */
export const getViewedStaff = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; }
};

/** Open a sign-in's dashboard: `login` is { _id, name }, `office` what it signs in to ("Examination board"). */
export const openStaffDashboard = (login, office) => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ id: login._id, name: login.name, office })); } catch { return false; }
    window.location.assign(`${BASE}/organization/campus`);
    return true;
};

/** Back to the administrator's own dashboard, on the page the sign-ins are kept. */
export const closeStaffDashboard = () => {
    try { sessionStorage.removeItem(KEY); } catch { /* storage refused */ }
    window.location.assign(`${BASE}/organization/campus/departments`);
};
