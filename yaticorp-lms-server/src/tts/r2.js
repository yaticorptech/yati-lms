/**
 * Cloudflare R2 for the voice clips (2026-12-16). The server runs on Vercel, whose disk is thrown away after each
 * request, and the voice model runs on Railway: a clip made once is kept here, in R2, so every later student gets it
 * from here instead of the model making it again. Off until all four settings are in the environment:
 *
 *   R2_ACCOUNT_ID         the Cloudflare account id
 *   R2_ACCESS_KEY_ID      an R2 API token's access key id (read and write on the bucket)
 *   R2_SECRET_ACCESS_KEY  that token's secret
 *   R2_BUCKET             the bucket's name, e.g. yati-audio
 *
 * R2 speaks the S3 API; requests are signed here (AWS Signature V4, region "auto"), so no SDK is needed.
 */
const crypto = require('crypto');

// Spaces and line breaks pasted into a host's settings are dropped (2026-12-18): none of these values has any.
const val = (name) => String(process.env[name] || '').replace(/\s+/g, '');
const cfg = () => ({
    account: val('R2_ACCOUNT_ID'),
    key: val('R2_ACCESS_KEY_ID'),
    secret: val('R2_SECRET_ACCESS_KEY'),
    bucket: val('R2_BUCKET')
});
/** Whether R2 is set up. */
const on = () => { const c = cfg(); return Boolean(c.account && c.key && c.secret && c.bucket); };

const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest();
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** One signed request to the bucket. `key` is the object's name, e.g. "tts/ab12….wav". */
const send = async (method, key, body = null, type = null) => {
    const c = cfg();
    const host = `${c.account}.r2.cloudflarestorage.com`;
    const pathname = `/${c.bucket}/${String(key).split('/').map(encodeURIComponent).join('/')}`;
    const amz = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const day = amz.slice(0, 8);
    const payload = sha(body || '');
    const headers = { host, 'x-amz-content-sha256': payload, 'x-amz-date': amz, ...(type ? { 'content-type': type } : {}) };
    const names = Object.keys(headers).sort();
    const canonical = [method, pathname, '', `${names.map((n) => `${n}:${headers[n]}`).join('\n')}\n`, names.join(';'), payload].join('\n');
    const scope = `${day}/auto/s3/aws4_request`;
    const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha(canonical)].join('\n');
    const signing = hmac(hmac(hmac(hmac(`AWS4${c.secret}`, day), 'auto'), 's3'), 'aws4_request');
    const signature = crypto.createHmac('sha256', signing).update(toSign).digest('hex');
    const { host: _host, ...rest } = headers;
    return fetch(`https://${host}${pathname}`, {
        method,
        headers: { ...rest, Authorization: `AWS4-HMAC-SHA256 Credential=${c.key}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` },
        body: body || undefined,
        signal: AbortSignal.timeout(20000)
    });
};

/** The object's bytes, or null when it is not there. */
const get = async (key) => {
    const r = await send('GET', key);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`R2 GET ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
};
/** Whether the object is there. */
const exists = async (key) => {
    const r = await send('HEAD', key);
    if (r.status === 404) return false;
    if (!r.ok) throw new Error(`R2 HEAD ${r.status}`);
    return true;
};
/** Keeps `body` as the object. */
const put = async (key, body, type = 'application/octet-stream') => {
    const r = await send('PUT', key, body, type);
    if (!r.ok) throw new Error(`R2 PUT ${r.status}: ${(await r.text()).slice(0, 200)}`);
};

module.exports = { on, get, exists, put };
