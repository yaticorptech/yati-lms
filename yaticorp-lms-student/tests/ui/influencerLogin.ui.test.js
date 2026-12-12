/**
 * The influencers' own page, /influencer/login (2026-12-10), apart from the students' sign-in and sign-up pages.
 *
 *   - email and password sign the influencer in; a bad email is said under its field, with no request
 *   - a server refusal is shown, and the form can be tried again
 *   - a Google account that is not registered yet opens the account form, and "Change" goes back
 *   - the sign-up page has no Influencer choice any more, and an old ?as=influencer link lands on the new page
 *   - the sign-in page links to it, and has no Google button of its own
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { screen, srcFile, skipWithoutChrome } from './harness.js';
import { apiModule } from './fixtures.js';

const TYPE = `
    const type = (el, v) => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
    };`;

// The influencer's API client and session, standing in for influencer/influencerSession.js.
const sessionStub = `
export const PENDING_GOOGLE = 'influencerPendingGoogle';
export const hasInfluencerSession = () => false;
export const enterInfluencer = (data) => { window.__entered = data; };
window.__inf = [];
export default {
  get: (url) => { window.__inf.push(['GET', url]); return Promise.resolve({ data: {} }); },
  post: (url, body) => { window.__inf.push(['POST', url, body]);
    if (body && body.password === 'wrong') return Promise.reject({ response: { data: { message: 'Wrong email or password. Or continue with Google.' } } });
    return Promise.resolve({ data: { token: 't-1', name: 'Asha' } }); }
};`;
const modules = { 'influencer/influencerSession': sessionStub };

const entry = ({ at = '/influencer/login', pre = '' } = {}) => `
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '${srcFile('context/AuthContext.jsx')}';
import InfluencerLogin from '${srcFile('influencer/InfluencerLogin.jsx')}';
import Login from '${srcFile('pages/Login.jsx')}';
import Signup from '${srcFile('pages/Signup.jsx')}';
localStorage.setItem('yati:signinAs', 'student');
${pre}
createRoot(document.getElementById('root')).render(
  <AuthContext.Provider value={{ user: null, login: () => Promise.resolve({ success: false, error: 'no' }) }}>
    <MemoryRouter initialEntries={['${at}']}>
      <Routes>
        <Route path="/influencer/login" element={<InfluencerLogin />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/" element={<h1>DASHBOARD</h1>} />
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>);`;

const PENDING = `sessionStorage.setItem('influencerPendingGoogle', JSON.stringify({ ticket: 'tk-1', email: 'asha@example.com', name: 'Asha Rao', picture: '' }));`;

describe('the influencer page', { skip: skipWithoutChrome }, () => {
    test('email and password sign the influencer in', async () => {
        const { result, errors } = await screen({
            entry: entry(), api: apiModule({}), modules,
            script: `${TYPE} await sleep(400);
                const heading = text($('section h2'));
                type($('#inf-login-email'), ' asha@example.com '); type($('#inf-login-password'), 'Passw0rd!x'); await sleep(50);
                find(/^Sign in$/, 'button[type=submit]').click(); await sleep(300);
                return { heading, google: !!find(/Continue with Google/), calls: window.__inf, entered: window.__entered };`
        });
        assert.deepEqual(errors, []);
        assert.equal(result.heading, 'Influencer sign in');
        assert.equal(result.google, true, 'Google is offered on this page');
        assert.deepEqual(result.calls, [['POST', '/auth/login', { email: 'asha@example.com', password: 'Passw0rd!x' }]]);
        assert.deepEqual(result.entered, { token: 't-1', name: 'Asha' });
    });

    test('a bad email is said under its field, and nothing is sent', async () => {
        const { result, errors } = await screen({
            entry: entry(), api: apiModule({}), modules,
            script: `${TYPE} await sleep(400);
                type($('#inf-login-email'), 'asha'); type($('#inf-login-password'), 'Passw0rd!x'); await sleep(50);
                find(/^Sign in$/, 'button[type=submit]').click(); await sleep(200);
                return { said: text($('#inf-login-email-error')), invalid: $('#inf-login-email').getAttribute('aria-invalid'),
                    focused: document.activeElement.id, calls: window.__inf };`
        });
        assert.deepEqual(errors, []);
        assert.equal(result.said, 'Enter the email of your influencer account.');
        assert.equal(result.invalid, 'true');
        assert.equal(result.focused, 'inf-login-email');
        assert.deepEqual(result.calls, []);
    });

    test('a refusal from the server is shown, and the form can be tried again', async () => {
        const { result, errors } = await screen({
            entry: entry(), api: apiModule({}), modules,
            script: `${TYPE} await sleep(400);
                type($('#inf-login-email'), 'asha@example.com'); type($('#inf-login-password'), 'wrong'); await sleep(50);
                find(/^Sign in$/, 'button[type=submit]').click(); await sleep(300);
                return { alert: text($('[role=alert]')), button: text($('button[type=submit]')), disabled: $('button[type=submit]').disabled, entered: window.__entered || null };`
        });
        assert.deepEqual(errors, []);
        assert.equal(result.alert, 'Wrong email or password. Or continue with Google.');
        assert.equal(result.button, 'Sign in');
        assert.equal(result.disabled, false);
        assert.equal(result.entered, null);
    });

    test('a new Google account opens the account form, and Change goes back', async () => {
        const { result, errors } = await screen({
            entry: entry({ pre: PENDING }), api: apiModule({}), modules,
            script: `await sleep(400);
                const form = { heading: text($('section h2')), email: $('#inf-email').value, name: $('#inf-name').value, signIn: !!$('#inf-login-email') };
                click(/Change/); await sleep(200);
                return { form, heading: text($('section h2')), signIn: !!$('#inf-login-email'), kept: sessionStorage.getItem('influencerPendingGoogle') };`
        });
        assert.deepEqual(errors, []);
        assert.deepEqual(result.form, { heading: 'Finish your account', email: 'asha@example.com', name: 'Asha Rao', signIn: false });
        assert.equal(result.heading, 'Influencer sign in');
        assert.equal(result.signIn, true);
        assert.equal(result.kept, null, 'the Google account is forgotten');
    });
});

describe('influencers and the students’ pages', { skip: skipWithoutChrome }, () => {
    test('the sign-up page has no Influencer choice', async () => {
        const { result, errors } = await screen({
            entry: entry({ at: '/signup' }), api: apiModule({}), modules,
            script: `await sleep(500);
                return { roles: $$('[role=radiogroup][aria-label="Signing up as"] [role=radio]').map((b) => text(b)) };`
        });
        assert.deepEqual(errors, []);
        assert.deepEqual(result.roles, ['Student', 'Teacher', 'Parent']);
    });

    test('an old ?as=influencer sign-up link lands on the influencer page', async () => {
        const { result, errors } = await screen({
            entry: entry({ at: '/signup?as=influencer' }), api: apiModule({}), modules,
            script: `await sleep(500); return { heading: text($('section h2')), signIn: !!$('#inf-login-email') };`
        });
        assert.deepEqual(errors, []);
        assert.deepEqual(result, { heading: 'Influencer sign in', signIn: true });
    });

    test('the sign-in page links to the influencer page and has no Google button', async () => {
        const { result, errors } = await screen({
            entry: entry({ at: '/login' }), api: apiModule({}), modules,
            script: `await sleep(400);
                const google = !!find(/Continue with Google/);
                click(/Influencer sign in/, 'a'); await sleep(300);
                return { google, heading: text($('section h2')) };`
        });
        assert.deepEqual(errors, []);
        assert.equal(result.google, false);
        assert.equal(result.heading, 'Influencer sign in');
    });
});
