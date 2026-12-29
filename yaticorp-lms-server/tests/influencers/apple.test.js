/**
 * Sign in with Apple's token check (src/influencers/apple.js): Apple's keys are stubbed with a key pair made
 * here, so no Apple or database is needed.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const axios = require('axios');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.APPLE_BUNDLE_ID = 'com.yaticorp.x3';
process.env.APPLE_SERVICE_ID = 'com.yaticorp.x3.web';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
axios.get = async () => ({ data: { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'K1', alg: 'RS256', use: 'sig' }] } });

const apple = require('../../src/influencers/apple');

const token = (claims = {}, { key = privateKey, kid = 'K1', ...options } = {}) => jwt.sign(
    { sub: 'apple-user-1', email: 'Asha@Example.com', email_verified: 'true', ...claims },
    key,
    { algorithm: 'RS256', keyid: kid, issuer: 'https://appleid.apple.com', audience: 'com.yaticorp.x3', expiresIn: '5m', ...options }
);
const fails = (promise, pattern) => assert.rejects(promise, (e) => e instanceof apple.AppleError && pattern.test(e.message));

test('a token from Apple, for this app, with our nonce', async () => {
    const { nonce, proof } = apple.newNonce();
    assert.deepStrictEqual(await apple.verifyAppleToken(token({ nonce }), proof), { sub: 'apple-user-1', email: 'asha@example.com', privateEmail: false });
    // The website's Services ID is accepted too, and a hidden email is said to be one.
    const web = await apple.verifyAppleToken(token({ nonce, is_private_email: true, email: 'x@privaterelay.appleid.com' }, { audience: 'com.yaticorp.x3.web' }), proof);
    assert.deepStrictEqual(web, { sub: 'apple-user-1', email: 'x@privaterelay.appleid.com', privateEmail: true });
});

test('an unverified or missing email comes back empty', async () => {
    const { nonce, proof } = apple.newNonce();
    assert.strictEqual((await apple.verifyAppleToken(token({ nonce, email_verified: 'false' }), proof)).email, '');
    assert.strictEqual((await apple.verifyAppleToken(token({ nonce, email: undefined }), proof)).email, '');
});

test('refused: another app, another signer, another nonce, expired, no proof', async () => {
    const { nonce, proof } = apple.newNonce();
    await fails(apple.verifyAppleToken(token({ nonce }, { audience: 'com.someone.else' }), proof), /not made for this app/);
    await fails(apple.verifyAppleToken(token({ nonce }, { key: other.privateKey }), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({ nonce }, { issuer: 'https://evil.example' }), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({ nonce }, { kid: 'unknown' }), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({ nonce: 'stale' }), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({}), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({ nonce }, { expiresIn: '-1m' }), proof), /could not confirm/);
    await fails(apple.verifyAppleToken(token({ nonce }), ''), /took too long/);
    await fails(apple.verifyAppleToken(token({ nonce }), jwt.sign({ kind: 'something-else', nonce }, process.env.JWT_SECRET)), /took too long/);
    await fails(apple.verifyAppleToken('', proof), /did not finish/);
    // Signed with our own secret instead of Apple's key (the "alg" swap).
    await fails(apple.verifyAppleToken(jwt.sign({ sub: 'x', nonce }, process.env.JWT_SECRET, { keyid: 'K1', issuer: 'https://appleid.apple.com', audience: 'com.yaticorp.x3' }), proof), /could not confirm/);
});
