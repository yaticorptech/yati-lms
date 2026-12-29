/**
 * "Open dashboard" for a creator (2026-12-16): their own portal in a new tab, for a super admin, as a student's
 * opens from Users and a teacher's from Teachers. The tab is opened before the request so a popup blocker sees it
 * come from the click. What travels is a one-time code in the URL fragment (two minutes, used once); the student
 * app's /admin-access/influencer trades it for a two-hour session that can read and not change.
 */
import api from '../../utils/api';
import { studentAppUrl } from '../../utils/studentUrl';
import { isNative } from '../../native/platform';

const STUDENT_APP = studentAppUrl('http://localhost:5173');

/** Not inside the mobile app: there the student side shares this app's storage, so it would replace the phone owner's own sign-in. */
export const canOpenDashboard = (admin) => admin?.role === 'superadmin' && !isNative();

/** Opens it; throws an Error with the words to show when it can't. */
export const openCreatorDashboard = async (id) => {
    const tab = window.open('', '_blank');
    try {
        const { data } = await api.post(`/admin/influencers/creators/${id}/dashboard-access`);
        const target = `${STUDENT_APP.replace(/\/$/, '')}/admin-access/influencer#code=${encodeURIComponent(data.code)}`;
        if (tab) tab.location.href = target;
        else window.location.assign(target);
    } catch (err) {
        if (tab) tab.close();
        throw new Error(err.response?.data?.message || 'Could not open this creator’s dashboard.');
    }
};
