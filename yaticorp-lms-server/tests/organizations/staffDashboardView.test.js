/**
 * The organization's administrator opens the dashboard of one of its Campus sign-ins (2026-12-31, the
 * X-View-Staff header — organizations/middleware/authMiddleware.js): answered as that sign-in, with its limits;
 * only the administrator may, only for a sign-in of their own organization, never its password; and the audit
 * log keeps the administrator's own name.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { connect, startApp, cleanup } = require('../helpers');

const STAMP = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
const Organization = require('../../src/organizations/models/Organization');
const Admin = require('../../src/models/Admin');
const OrgAuditLog = require('../../src/organizations/models/OrgAuditLog');
let app, base, org, elsewhere, boss, board, office, outsider, root;
const dept = new (require('mongoose').Types.ObjectId)();
const tokenOf = (a) => jwt.sign({ id: String(a._id) }, process.env.JWT_SECRET, { expiresIn: '10m' });
const call = (who, as) => (method, path, body) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOf(who)}`, ...(as ? { 'X-View-Staff': String(as._id || as) } : {}) }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

before(async () => {
    await connect();
    app = startApp({ mount: '/api/organizations', router: require('../../src/organizations') });
    base = `http://127.0.0.1:${app.server.address().port}/api/organizations/me`;
    const make = (tag) => Organization.create({ orgCode: `sv${tag}_${STAMP}`, name: `View College ${tag} ${STAMP}`, organizationType: 'college', email: `sv${tag}-${STAMP}@example.com`, status: 'active', approvedAt: new Date(), campusAllowed: true });
    org = await make('a'); elsewhere = await make('b');
    await Organization.updateOne({ _id: org._id }, { $set: { 'campus.departments': [{ _id: dept, name: 'Commerce', code: 'BCOM', semesters: 6, sections: ['A'] }] } });
    const admin = (tag, organizationId, extra = {}) => Admin.create({ name: `SV ${tag}`, email: `sv-${tag}-${STAMP}@example.com`, password: 'Passw0rd!x', role: 'orgadmin', organizationId, ...extra });
    boss = await admin('Boss', org._id);
    board = await admin('Board', org._id, { staff: true, campusExamBoard: true });
    office = await admin('Office', org._id, { staff: true, campusOffice: true });
    outsider = await admin('Other Board', elsewhere._id, { staff: true, campusExamBoard: true });
    root = await Admin.create({ name: 'SV Root', email: `sv-root-${STAMP}@example.com`, password: 'Passw0rd!x', role: 'superadmin' });
});
after(async () => {
    await OrgAuditLog.deleteMany({ orgId: { $in: [org._id, elsewhere._id] } });
    await Organization.deleteMany({ _id: { $in: [org._id, elsewhere._id] } });
    await cleanup([], app.server, [boss, board, office, outsider, root]);
});

test('on their own, the administrator is the administrator', async () => {
    const s = await call(boss)('GET', '/status');
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.staff, null);
    assert.equal(s.body.campus.role, 'admin');
});

test('in the examination board’s dashboard: answered as that sign-in, with its limits', async () => {
    const as = call(boss, board);
    const s = await as('GET', '/status');
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.staff.name, board.name);
    assert.equal(s.body.staff.board, true);
    assert.equal(s.body.campus.role, 'board');
    assert.equal((await as('GET', '/campus/context')).status, 200);
    // What only the administrator does is refused there, as it is to the sign-in itself…
    assert.equal((await as('GET', '/campus/board/logins')).status, 403);
    // …and so is everything outside Campus, and the sign-in's password.
    assert.equal((await as('GET', '/students')).body.code, 'STAFF_LIMITED');
    const pw = await as('PUT', '/password', { currentPassword: 'Passw0rd!x', newPassword: 'N3w-Passw0rd!x' });
    assert.equal(pw.status, 403); assert.equal(pw.body.code, 'NOT_YOUR_PASSWORD');
    // The admission office's own dashboard is its own.
    assert.equal((await call(boss, office)('GET', '/status')).body.campus.role, 'admission');
});

test('only the administrator, and only a sign-in of their own organization', async () => {
    assert.equal((await call(board, office)('GET', '/status')).body.code, 'STAFF_VIEW_REFUSED', 'a sign-in cannot open another');
    assert.equal((await call(boss, outsider)('GET', '/status')).body.code, 'STAFF_VIEW_GONE', 'another organization’s sign-in');
    assert.equal((await call(boss, boss)('GET', '/status')).body.code, 'STAFF_VIEW_GONE', 'not a Campus sign-in');
    assert.equal((await call(boss, 'not-an-id')('GET', '/status')).status, 404);
});

test('a change made there is logged under the administrator’s own name, with whose dashboard it was', async () => {
    const ok = await call(boss, office)('POST', '/campus/announcements', { departmentId: String(dept), title: `Notice ${STAMP}`, body: 'From the admission office.', text: 'From the admission office.' });
    assert.ok(ok.status < 300, JSON.stringify(ok.body));
    await new Promise((done) => setTimeout(done, 400));
    const row = await OrgAuditLog.findOne({ orgId: org._id, method: 'POST' }).sort({ at: -1 }).lean();
    assert.equal(String(row.adminId), String(boss._id), JSON.stringify(row));
    assert.equal(row.adminName, boss.name);
    assert.equal(row.details.asSignIn.name, office.name);
});

test('a superadmin working in the organization’s panel opens its sign-ins the same way — and only that organization’s', async () => {
    const view = (orgId, as) => (method, path, body) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOf(root)}`, 'X-View-Organization': String(orgId), ...(as ? { 'X-View-Staff': String(as._id) } : {}) }, body: body ? JSON.stringify(body) : undefined })
        .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    assert.equal((await view(org._id)('GET', '/status')).body.campus.role, 'admin', 'the organization’s whole panel');
    const s = await view(org._id, board)('GET', '/status');
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.campus.role, 'board');
    assert.equal(s.body.staff.name, board.name);
    assert.equal((await view(org._id, board)('GET', '/campus/board/logins')).status, 403, 'the sign-in’s limits');
    assert.equal((await view(org._id, board)('GET', '/students')).body.code, 'STAFF_LIMITED');
    assert.equal((await view(org._id, outsider)('GET', '/status')).body.code, 'STAFF_VIEW_GONE', 'a sign-in of another organization');
    assert.equal((await view(elsewhere._id, outsider)('GET', '/status')).body.campus.role, 'board', 'in its own organization');
});
