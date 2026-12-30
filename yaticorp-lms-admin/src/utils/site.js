/**
 * @description The combined website (the `site` build; see ../../DEPLOYMENT.md).
 *
 * One address serves the Yaticorp X3 website at /, the student app at /login and this admin at /admin. The website's
 * own orders console (/yatiadmin — orders, payments, coupons, club cards) is then the second page of this one
 * admin: Order Management, at /admin/orders (pages/Orders.jsx), beside Platform Admin. A super admin signed in here
 * opens it without a second password (/api/admin/sso on the website's server). On its own site and inside the mobile app none of this exists, and COMBINED_SITE is false.
 */
export const COMBINED_SITE = import.meta.env.MODE === 'site';
/** The orders console's own address. Nobody is sent there: pages/Orders.jsx shows it inside this admin, at /orders. */
export const ORDERS_CONSOLE_URL = '/yatiadmin';
/** Order Management, as a page of this admin (/admin/orders in the address bar). */
export const ORDERS_PATH = '/orders';

const PANEL_KEY = 'x3.panel';

/** Has this tab already said which panel it wants? Asked once per tab, and again after each sign-in. */
export const panelChosen = () => {
    try { return sessionStorage.getItem(PANEL_KEY) === 'platform'; } catch { return true; }
};
export const rememberPanel = () => { try { sessionStorage.setItem(PANEL_KEY, 'platform'); } catch { /* storage unavailable */ } };
export const forgetPanel = () => { try { sessionStorage.removeItem(PANEL_KEY); } catch { /* storage unavailable */ } };

/** Only a super admin has both panels: the orders console refuses every other account. */
export const hasBothPanels = (admin) => COMBINED_SITE && admin?.role === 'superadmin';

/** Signing out here signs out of the orders console too: one sign-in, one sign-out. */
export const endOrdersSession = () => {
    if (!COMBINED_SITE) return;
    try {
        fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'X-Requested-With': 'x3-admin' } }).catch(() => {});
    } catch { /* nothing to end */ }
};
