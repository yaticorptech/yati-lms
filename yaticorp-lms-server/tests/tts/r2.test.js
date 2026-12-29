/**
 * Voice clips kept in Cloudflare R2 (src/tts/r2.js, store.js; 2026-12-16): a fake bucket stands in for R2 (global
 * fetch), and a fake voice service for Railway (axios.post). A clip made once is put into R2; another server with an
 * empty disk finds it there and never asks the voice service again.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r2-test-'));
Object.assign(process.env, { INDIC_TTS_CACHE: dir, INDIC_TTS_URL: 'http://voice.test', R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'AKID', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'yati-audio' });

const bucket = new Map();
const seen = [];
const realFetch = global.fetch;
before(() => {
    global.fetch = async (url, opts = {}) => {
        const u = new URL(url);
        seen.push({ method: opts.method, host: u.host, path: u.pathname, auth: opts.headers.Authorization, date: opts.headers['x-amz-date'] });
        const key = decodeURIComponent(u.pathname.replace('/yati-audio/', ''));
        if (opts.method === 'PUT') { bucket.set(key, Buffer.from(opts.body)); return new Response(null, { status: 200 }); }
        if (!bucket.has(key)) return new Response(null, { status: 404 });
        return new Response(opts.method === 'HEAD' ? null : bucket.get(key), { status: 200 });
    };
});
after(() => { global.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); });

const axios = require('axios');
const r2 = require('../../src/tts/r2');
const store = require('../../src/tts/store');

test('requests go to the account\'s R2 endpoint, signed for region "auto"', async () => {
    await r2.put('tts/hello.wav', Buffer.from('abc'), 'audio/wav');
    assert.equal(await r2.exists('tts/hello.wav'), true);
    assert.equal(await r2.exists('tts/nothing.wav'), false);
    assert.deepEqual(await r2.get('tts/hello.wav'), Buffer.from('abc'));
    assert.equal(await r2.get('tts/nothing.wav'), null);
    const put = seen.find((s) => s.method === 'PUT');
    assert.equal(put.host, 'acct.r2.cloudflarestorage.com');
    assert.equal(put.path, '/yati-audio/tts/hello.wav');
    assert.match(put.auth, new RegExp(`^AWS4-HMAC-SHA256 Credential=AKID/${put.date.slice(0, 8)}/auto/s3/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$`));
});

test('a clip made once goes into R2; another server with an empty disk gets it from there, not from the voice service', async () => {
    let voiceCalls = 0;
    const realPost = axios.post;
    // A real, playable clip: what the service sends is checked before it is kept (validate.js, 2026-12-23).
    const { writeWav } = require('../../src/tts/tidy');
    const tone = new Int16Array(11025).map((_, i) => Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / 22050)));
    const sent = writeWav({ rate: 22050, channels: 1, data: tone });
    axios.post = async () => { voiceCalls += 1; return { data: sent }; };
    try {
        const clip = store.clean('ಅ', 'kn', 'f');
        assert.equal(await store.find(clip), null, 'nowhere yet');
        const file = await store.make(clip);
        assert.equal(voiceCalls, 1, 'the first student: the voice service makes it');
        assert.ok(bucket.has(store.r2Key(clip)), 'and it is kept in R2');

        fs.rmSync(file); // a fresh Vercel instance: nothing on its disk
        const again = await store.find(clip);
        assert.ok(again && fs.existsSync(again), 'found in R2 and brought here');
        assert.deepEqual(fs.readFileSync(again), bucket.get(store.r2Key(clip)));
        fs.rmSync(again);
        await store.make(clip);
        assert.equal(voiceCalls, 1, 'the second student: never made again');
        // A clip that is not playable speech is refused: never kept here, never put in R2.
        axios.post = async () => { voiceCalls += 1; return { data: Buffer.from('RIFF-fake-wav') }; };
        const bad = store.clean('ಆ', 'kn', 'f');
        await assert.rejects(store.make(bad), (e) => e.code === 'TTS_BAD_AUDIO');
        assert.equal(fs.existsSync(store.fileOf(bad)), false);
        assert.equal(bucket.has(store.r2Key(bad)), false);
    } finally { axios.post = realPost; }
});

test('without the R2 settings nothing is sent anywhere', async () => {
    const saved = process.env.R2_BUCKET; delete process.env.R2_BUCKET;
    try {
        assert.equal(r2.on(), false);
        const before = seen.length;
        assert.equal(await store.find(store.clean('ಆ', 'kn', 'f')), null);
        assert.equal(seen.length, before);
    } finally { process.env.R2_BUCKET = saved; }
});
