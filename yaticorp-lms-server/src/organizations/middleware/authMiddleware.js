/**
 * @description The guard in front of everything an organization administrator
 *              can reach.
 *
 * The one rule this file exists to enforce: the organization whose data a
 * request may touch is read from the authenticated account, never from the URL,
 * the query string or the body. `req.organization` is set here and controllers
 * use only that, so there is no path by which editing a request can widen what
 * it returns.
 *
 * It reuses the platform's JWT and the ordinary `Admin` collection — an
 * organization admin is an Admin document with role `orgadmin` — so there is no
 * second set of credentials, no second login endpoint and no second token
 * format to keep in step.
 */
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Admin = require('../../models/Admin');
const Organization = require('../models/Organization');
const OrgAuditLog = require('../models/OrgAuditLog');

/** The header a superadmin sends to look at one organization's own panel. */
const VIEW_HEADER = 'x-view-organization';
/**
 * The header an organization's own administrator sends to open the dashboard of one of its Campus sign-ins
 * (2026-12-31: a department's office, the examination board, the admission office — Campus → Departments &
 * logins → Dashboard): that sign-in's Admin id. The request is then handled as that account — `req.admin` is
 * the sign-in, so it reaches exactly what the sign-in reaches and nothing more — while `req.viewingStaffAs`
 * keeps the administrator who is really there, whose name goes in the audit log. Only the administrator may —
 * or a superadmin working in that organization's panel (X-View-Organization), who stands in for them — never
 * another sign-in or a teacher's panel account; only a sign-in of that organization; and never its password.
 */
const STAFF_VIEW_HEADER = 'x-view-staff';

/**
 * Authenticate an organization administrator and attach their organization.
 *
 * Platform admins are refused. A superadmin is let in to work in an
 * organization's panel exactly as that organization does, without its
 * password. They name the organization in the X-View-Organization header —
 * the only case where the organization comes from the request, and only for
 * an account that can already read and edit every organization through
 * /api/organizations/admin/*. They may change what the organization could
 * change itself, with one exception: the sign-in password. `req.admin` is the
 * superadmin's own account, so /me/password would change theirs, not the
 * organization's — that one route is refused.
 */
/**
 * What a teacher with the organization dashboard (Admin.staff) may reach: the
 * clubs and extra-curricular in full, their own password and the Research
 * hand-off, and otherwise only reading — the dashboard, students, courses.
 * Never the teachers, join requests, settings, or any other change.
 */
const STAFF_ANY = [/^\/api\/organizations\/me\/(nccnss|research-session|password|status|campus)(\/|$)/];
/**
 * A department's sign-in (Campus, Admin.campusDepartmentId) reaches only Campus
 * — where src/campus/orgAdmin.js keeps it to its own department — its status
 * and its own password.
 */
const departmentMay = (req) => /^\/api\/organizations\/me\/(campus|password|status)(\/|$)/.test(String(req.originalUrl || '').split('?')[0].toLowerCase());
/**
 * The admission office also checks a scanned card and brings its student into the organization:
 * step 1 of a new admission (Campus → Admissions → Scan card). Those two calls and no other.
 */
const officeMay = (req) => req.method === 'POST' && /^\/api\/organizations\/me\/cards(\/check)?\/?$/.test(String(req.originalUrl || '').split('?')[0].toLowerCase());
const STAFF_READ = [
    /^\/api\/organizations\/me\/?$/,
    /^\/api\/organizations\/me\/(dashboard|students|courses|modules|lessons|course-access|certificate-progress|requests\/count|bsg\/feed)(\/|$)/,
    /^\/api\/linguistic\//, /^\/api\/competitions\/org(\/|$)/
];
const staffMay = (req) => {
    const path = String(req.originalUrl || '').split('?')[0].replace(/\/+$/, '').toLowerCase() || '/';
    if (STAFF_ANY.some((r) => r.test(path))) return true;
    return ['GET', 'HEAD', 'OPTIONS'].includes(req.method) && STAFF_READ.some((r) => r.test(path));
};

/**
 * The Campus sign-in named in X-View-Staff, for this organization: null when the header is not sent, the
 * sign-in's account when it may be opened for this request, or false once the request has been refused here.
 */
const staffViewFor = async (req, res, organization) => {
    if (!req.headers[STAFF_VIEW_HEADER]) return null;
    const id = String(req.headers[STAFF_VIEW_HEADER]);
    const viewed = mongoose.isValidObjectId(id)
        ? await Admin.findOne({ _id: id, organizationId: organization._id, role: 'orgadmin', staff: true, $or: [{ campusExamBoard: true }, { campusOffice: true }, { campusDepartmentId: { $ne: null } }] }).select('-password')
        : null;
    if (!viewed) { res.status(404).json({ code: 'STAFF_VIEW_GONE', message: 'That sign-in is no longer there.' }); return false; }
    // Exactly what the sign-in itself may reach — and not its password, which is its own.
    if (!departmentMay(req) && !(viewed.campusOffice && officeMay(req))) {
        res.status(403).json({ code: 'STAFF_LIMITED', message: 'This sign-in can only use Campus.' }); return false;
    }
    if (/^\/api\/organizations\/me\/password(\/|$)/.test(String(req.originalUrl || '').split('?')[0].toLowerCase())) {
        res.status(403).json({ code: 'NOT_YOUR_PASSWORD', message: `Only ${viewed.name} can change their own password here. Set a new one from Departments & logins.` }); return false;
    }
    return viewed;
};
const asSignIn = (a) => ({ asSignIn: { id: String(a._id), name: a.name, email: a.email } });

const protectOrgAdmin = async (req, res, next) => {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer')) {
        return res.status(401).json({ message: 'Not authorized, no token' });
    }

    try {
        const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
        const admin = await Admin.findById(decoded.id).select('-password');

        if (!admin) {
            return res.status(401).json({ message: 'Not authorized, admin not found' });
        }
        // Signed in before the password last changed: that session ended with
        // the change (models/Admin.js, passwordChangedAt).
        if (admin.tokenPredatesPassword(decoded.iat)) {
            return res.status(401).json({ code: 'PASSWORD_CHANGED', message: 'Your password was changed. Please sign in again.' });
        }
        if (admin.role === 'superadmin' && req.headers[VIEW_HEADER]) {
            const viewed = String(req.headers[VIEW_HEADER]);
            if (!mongoose.isValidObjectId(viewed)) return res.status(404).json({ message: 'Organization not found' });
            const organization = await Organization.findById(viewed);
            if (!organization) return res.status(404).json({ message: 'Organization not found' });
            // Express matches routes case-insensitively and ignores a trailing
            // slash, so the path is compared the same way — '/PASSWORD/' must
            // not slip past. changeMyPassword refuses a viewing superadmin too.
            if (req.method === 'PUT' && req.path.replace(/\/+$/, '').toLowerCase() === '/password') {
                return res.status(403).json({
                    code: 'NOT_YOUR_PASSWORD',
                    message: `Only ${organization.name} can change its own sign-in password.`
                });
            }
            // …or in the dashboard of one of that organization's Campus sign-ins (STAFF_VIEW_HEADER): then the
            // request is that sign-in's, with its limits, not the whole organization's.
            const staffView = await staffViewFor(req, res, organization);
            if (staffView === false) return undefined;
            req.admin = staffView || admin;
            req.organization = organization;
            req.viewingAsSuperAdmin = !staffView;
            if (staffView) req.viewingStaffAs = admin;
            // Every change a superadmin makes while working as the
            // organization is recorded against it, once the response is
            // known — the organization would otherwise see edits nobody there
            // made, with no trace of who did.
            if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
                res.on('finish', () => {
                    OrgAuditLog.record({
                        orgId: organization._id,
                        admin,
                        action: 'view-mode-write',
                        req,
                        details: staffView ? { status: res.statusCode, ...asSignIn(staffView) } : { status: res.statusCode }
                    });
                });
            }
            return next();
        }
        if (admin.role !== 'orgadmin') {
            return res.status(403).json({ message: 'Not authorized as an organization administrator' });
        }
        // An orgadmin with no organization cannot exist through any supported
        // path, but a hand-edited document would read every student if this
        // fell through to an unfiltered query.
        if (!admin.organizationId) {
            return res.status(403).json({ message: 'This account is not linked to an organization' });
        }

        const organization = await Organization.findById(admin.organizationId);
        if (!organization) {
            return res.status(404).json({ message: 'The linked organization no longer exists' });
        }

        if ((admin.campusDepartmentId || admin.campusExamBoard || admin.campusOffice) && !departmentMay(req) && !(admin.campusOffice && officeMay(req))) {
            return res.status(403).json({ code: 'STAFF_LIMITED', message: 'This sign-in can only use Campus.' });
        }
        if (admin.staff && !staffMay(req)) {
            return res.status(403).json({ code: 'STAFF_LIMITED', message: 'Your organization account cannot do this. Ask your organization\'s administrator.' });
        }

        // The administrator working in one of their Campus sign-ins' dashboards (STAFF_VIEW_HEADER above).
        let working = admin;
        if (req.headers[STAFF_VIEW_HEADER]) {
            if (admin.staff || admin.campusDepartmentId || admin.campusExamBoard || admin.campusOffice) {
                return res.status(403).json({ code: 'STAFF_VIEW_REFUSED', message: 'Only your organization’s administrator can open another sign-in’s dashboard.' });
            }
            const viewed = await staffViewFor(req, res, organization);
            if (viewed === false) return undefined;
            req.viewingStaffAs = admin;
            working = viewed;
        }

        req.admin = working;
        req.organization = organization;
        // Every change made by the organization's own accounts (its users and
        // teachers with a panel sign-in) goes in its audit log, once it has
        // succeeded — so with several people in one panel, each change has a name.
        // (Working in a sign-in's dashboard: the administrator's own name, and whose dashboard it was.)
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            res.on('finish', () => {
                if (res.statusCode >= 400) return;
                OrgAuditLog.record({ orgId: organization._id, admin, action: OrgAuditLog.describe(req), req, details: working === admin ? { status: res.statusCode } : { status: res.statusCode, ...asSignIn(working) } });
            });
        }
        return next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ message: 'Session expired' });
        }
        console.error('[organizations] org admin auth failed:', error.message);
        return res.status(401).json({ message: 'Not authorized, token invalid' });
    }
};

/**
 * Only an approved organization may be administered.
 *
 * A pending, rejected, suspended or inactive organization gets 403 with a code
 * and its own status, which the admin app turns into a screen explaining where
 * the application stands. 403 rather than 401, because the credentials are
 * genuine — it is the organization that is not open.
 *
 * Mounted after protectOrgAdmin and in front of every organization route, so
 * suspending an organization closes the API and not merely the navigation.
 */
const requireActiveOrganization = (req, res, next) => {
    const organization = req.organization;

    if (organization && organization.status === 'active') {
        return next();
    }

    const messages = {
        pending: 'Your organization registration is still being reviewed.',
        rejected: 'Your organization registration was not approved.',
        suspended: 'Your organization has been suspended. Please contact the platform administrator.',
        inactive: 'Your organization is no longer active. Please contact the platform administrator.'
    };

    return res.status(403).json({
        code: 'ORGANIZATION_NOT_ACTIVE',
        status: organization?.status || 'unknown',
        reason: organization?.statusReason || '',
        message: messages[organization?.status] || 'Your organization does not currently have access.'
    });
};

module.exports = { protectOrgAdmin, requireActiveOrganization };
