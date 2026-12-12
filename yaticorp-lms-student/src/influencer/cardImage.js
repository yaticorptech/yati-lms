/**
 * The creator ID card as an image (2026-12-12): drawn on a canvas to match CreatorIdCard.jsx, at 2× so it stays sharp
 * when shared. No library: the card is drawn shape by shape, and a logo the browser may not read (no CORS) is drawn
 * as their initial instead, so the canvas never taints.
 *
 *   cardBlob(me)  → PNG Blob
 *   downloadCard(me), shareCard(me)  (shareCard → false when this device cannot share files)
 */
import { LETTERS, RING } from './landing/logoPaths';

export const PLATFORM = {
    youtube: { label: 'YouTube', bg: '#ff0033', stops: ['#ff0033'], unit: 'subscribers' },
    instagram: { label: 'Instagram', bg: 'linear-gradient(135deg,#feda75,#fa7e1e 30%,#d62976 60%,#962fbf 85%,#4f5bd5)', stops: ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'], unit: 'followers' },
    linkedin: { label: 'LinkedIn', bg: '#0a66c2', stops: ['#0a66c2'], unit: 'followers' },
    facebook: { label: 'Facebook', bg: '#1877f2', stops: ['#1877f2'], unit: 'followers' }
};
export const compact = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/** A short, stable ID from the account id, e.g. "YC-4F7A-21C9". */
export const idNumber = (id) => {
    const src = String(id || '');
    let h = 2166136261;
    for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
    const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
    return `YC-${hex.slice(0, 4)}-${hex.slice(4)}`;
};

/** The channels to show: from the server's check, else every linked platform. */
export const channelsOf = (me) => {
    if (Array.isArray(me.channels) && me.channels.length) return me.channels.filter((c) => c.found !== false && PLATFORM[c.platform]);
    const s = me.profile?.socials || {};
    return Object.keys(PLATFORM).filter((k) => s[k]).map((k) => ({ platform: k, url: s[k], followers: null }));
};

export const sinceOf = (me) => (me.decidedAt ? new Date(me.decidedAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : null);

const GLYPH = {
    youtube: 'M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z',
    linkedin: 'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.05c.53-1 1.84-2.05 3.78-2.05 4.04 0 4.79 2.66 4.79 6.12v5.43h-4v-4.81c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.89h-4v-11Z',
    facebook: 'M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.25-1.46 1.5-1.46h1.55V4.47A20 20 0 0 0 14.3 4.3c-2.25 0-3.8 1.37-3.8 3.9v2.3H8v3h2.5V21h3Z'
};

const W = 1012, H = 638, S = 2;

const loadImage = (src) => new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    const t = setTimeout(() => resolve(null), 5000);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
});

const fit = (ctx, text, max) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
};
const wrap = (ctx, text, max, lines) => {
    const words = String(text).split(/\s+/);
    const out = [];
    let line = '';
    for (let i = 0; i < words.length; i++) {
        const next = line ? `${line} ${words[i]}` : words[i];
        if (ctx.measureText(next).width <= max || !line) { line = next; continue; }
        out.push(line);
        line = words[i];
        if (out.length === lines - 1) { line = words.slice(i).join(' '); break; }
    }
    out.push(line);
    out[out.length - 1] = fit(ctx, out[out.length - 1], max);
    return out;
};
const spaced = (ctx, px) => { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; };

function glyph(ctx, platform, cx, cy, size) {
    ctx.save();
    ctx.translate(cx - size / 2, cy - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    if (platform === 'instagram') {
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(3, 3, 18, 18, 5); ctx.stroke();
        ctx.beginPath(); ctx.arc(12, 12, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(17.5, 6.5, 1.2, 0, Math.PI * 2); ctx.fill();
    } else if (GLYPH[platform]) ctx.fill(new Path2D(GLYPH[platform]));
    ctx.restore();
}

function tick(ctx, cx, cy, r, ring) {
    ctx.beginPath(); ctx.arc(cx, cy, r + ring, 0, Math.PI * 2); ctx.fillStyle = '#0f141e'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#10b981'; ctx.fill();
    ctx.save();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.28; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.42, cy + r * 0.02); ctx.lineTo(cx - r * 0.1, cy + r * 0.34); ctx.lineTo(cx + r * 0.45, cy - r * 0.3); ctx.stroke();
    ctx.restore();
}

export async function cardBlob(me) {
    try { await document.fonts?.ready; } catch { /* fonts API missing */ }
    const p = me.profile || {};
    const name = p.channelName || me.name || 'Creator';
    const place = [p.city, p.state].filter(Boolean).join(', ');
    const since = sinceOf(me);
    const channels = channelsOf(me);
    const reach = channels.reduce((n, c) => n + (typeof c.followers === 'number' ? c.followers : 0), 0);
    const sans = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
    const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const logo = await loadImage(p.logo);

    const canvas = document.createElement('canvas');
    canvas.width = W * S; canvas.height = H * S;
    const ctx = canvas.getContext('2d');
    ctx.scale(S, S);

    // Card shape and background.
    ctx.save();
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 40); ctx.clip();
    // Obsidian base, a Yaticorp-blue glow, an ice glow, brushed texture, the ice hairline, the ring watermark.
    let g = ctx.createLinearGradient(0, 0, W * 0.6, H);
    g.addColorStop(0, '#141a26'); g.addColorStop(0.55, '#0c1018'); g.addColorStop(1, '#111723');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.8);
    g.addColorStop(0, 'rgba(0,149,218,.34)'); g.addColorStop(1, 'rgba(0,149,218,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W, H, 0, W, H, W * 0.6);
    g.addColorStop(0, 'rgba(125,211,252,.10)'); g.addColorStop(1, 'rgba(125,211,252,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.028)'; ctx.lineWidth = 1;
    const slant = H * Math.tan((25 * Math.PI) / 180);
    ctx.beginPath();
    for (let t = -slant; t < W + slant; t += 3) { ctx.moveTo(t, 0); ctx.lineTo(t + slant, H); }
    ctx.stroke();
    g = ctx.createLinearGradient(32, 0, W - 32, 0);
    g.addColorStop(0, 'rgba(186,230,253,0)'); g.addColorStop(0.5, 'rgba(186,230,253,.7)'); g.addColorStop(1, 'rgba(186,230,253,0)');
    ctx.fillStyle = g; ctx.fillRect(32, 0, W - 64, 1.5);
    ctx.save();
    const k = (W * 0.30) / 190;
    ctx.translate(W * 0.95 - (190 * k) / 2, H / 2);
    ctx.scale(k, k);
    ctx.translate(-793.3, -115.25);
    const ring = new Path2D(RING);
    ctx.fillStyle = 'rgba(125,211,252,.06)'; ctx.fill(ring, 'evenodd');
    ctx.strokeStyle = 'rgba(224,242,254,.14)'; ctx.lineWidth = 1.2; ctx.stroke(ring);
    ctx.restore();

    const pad = 52;
    // Wordmark.
    ctx.save();
    const wmH = 26;
    ctx.translate(pad, pad + 4);
    ctx.scale(wmH / 229, wmH / 229);
    ctx.fillStyle = '#fff'; ctx.fill(new Path2D(LETTERS), 'evenodd');
    ctx.fillStyle = '#38bdf8'; ctx.fill(new Path2D(RING), 'evenodd');
    ctx.restore();

    // "Verified creator" badge.
    ctx.font = `600 15px ${sans}`; spaced(ctx, 3);
    const bt = 'VERIFIED CREATOR';
    const bw = ctx.measureText(bt).width + 64;
    const bx = W - pad - bw, by = pad - 2;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 38, 19);
    ctx.fillStyle = 'rgba(52,211,153,.10)'; ctx.fill();
    ctx.strokeStyle = 'rgba(110,231,183,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    tick(ctx, bx + 24, by + 19, 8, 0);
    ctx.fillStyle = '#6ee7b7'; ctx.textBaseline = 'middle'; ctx.fillText(bt, bx + 42, by + 20);
    spaced(ctx, 0);

    // Logo with its tick.
    const L = 136, lx = pad, ly = 214;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(lx - 1.5, ly - 1.5, L + 3, L + 3, 33.5); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(lx, ly, L, L, 32); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(lx, ly, L, L);
    if (logo) {
        const r = Math.max(L / logo.width, L / logo.height);
        ctx.drawImage(logo, lx + (L - logo.width * r) / 2, ly + (L - logo.height * r) / 2, logo.width * r, logo.height * r);
    } else {
        ctx.fillStyle = '#0369a1'; ctx.font = `600 60px ${sans}`; ctx.textAlign = 'center';
        ctx.fillText(name[0].toUpperCase(), lx + L / 2, ly + L / 2 + 4);
        ctx.textAlign = 'left';
    }
    ctx.restore();
    tick(ctx, lx + L - 4, ly + L - 4, 17, 4);

    // Category, name, place.
    const tx = lx + L + 36, tw = W - tx - pad;
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 15px ${sans}`; spaced(ctx, 4);
    ctx.fillStyle = 'rgba(186,230,253,.7)';
    ctx.fillText(fit(ctx, (p.category || 'Creator partner').toUpperCase(), tw), tx, ly + 22);
    spaced(ctx, 0);
    ctx.font = `600 42px ${sans}`; ctx.fillStyle = '#fff';
    const lines = wrap(ctx, name, tw, 2);
    lines.forEach((l, i) => ctx.fillText(l, tx, ly + 74 + i * 48));
    if (place) {
        ctx.font = `400 20px ${sans}`; ctx.fillStyle = '#94a3b8';
        ctx.fillText(fit(ctx, `⌖  ${place}`, tw), tx, ly + 74 + lines.length * 48 + 4);
    }

    // Verified platforms.
    const vy = 470;
    ctx.font = `600 13px ${sans}`; spaced(ctx, 4);
    ctx.fillStyle = '#94a3b8';
    const head = 'VERIFIED ON';
    ctx.fillText(head, pad, vy);
    if (reach > 0) { const hw = ctx.measureText(head).width; ctx.fillStyle = '#e2e8f0'; ctx.fillText(` · ${compact(reach)} REACH`, pad + hw, vy); }
    spaced(ctx, 0);
    let px = pad;
    const py = vy + 20, ph = 60, idW = 210;
    for (const c of channels) {
        const P = PLATFORM[c.platform];
        const count = typeof c.followers === 'number' ? `${compact(c.followers)} ${P.unit}` : '';
        ctx.font = `600 19px ${sans}`;
        const lw = ctx.measureText(P.label).width;
        ctx.font = `500 14px ${sans}`;
        const cw = count ? ctx.measureText(count).width : 0;
        const w = 58 + Math.max(lw, cw) + 22;
        if (px + w > W - pad - idW) break;
        ctx.beginPath(); ctx.roundRect(px, py, w, ph, ph / 2);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1.5; ctx.stroke();
        const ccx = px + 30, ccy = py + ph / 2;
        const cg = ctx.createLinearGradient(ccx - 26, ccy - 26, ccx + 26, ccy + 26);
        P.stops.forEach((s, i, a) => cg.addColorStop(a.length > 1 ? i / (a.length - 1) : 0, s));
        ctx.beginPath(); ctx.arc(ccx, ccy, 26, 0, Math.PI * 2); ctx.fillStyle = cg; ctx.fill();
        glyph(ctx, c.platform, ccx, ccy, 26);
        tick(ctx, ccx + 19, ccy + 19, 7, 2);
        ctx.fillStyle = '#fff'; ctx.font = `600 19px ${sans}`;
        ctx.fillText(P.label, px + 66, count ? py + 27 : py + 37);
        if (count) { ctx.font = `500 14px ${sans}`; ctx.fillStyle = '#94a3b8'; ctx.fillText(count, px + 66, py + 47); }
        px += w + 12;
    }

    // ID number and since.
    ctx.textAlign = 'right'; ctx.font = `500 19px ${mono}`; spaced(ctx, 3);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(idNumber(me._id), W - pad, since ? py + 26 : py + 38);
    if (since) { ctx.fillStyle = '#64748b'; ctx.font = `500 15px ${mono}`; ctx.fillText(`SINCE ${since.toUpperCase()}`, W - pad, py + 52); }
    spaced(ctx, 0); ctx.textAlign = 'left';
    ctx.restore();

    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png'));
}

const fileName = (me) => `yaticorp-creator-id-${String(me.profile?.channelName || me.name || 'card').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'card'}.png`;

export async function downloadCard(me) {
    const url = URL.createObjectURL(await cardBlob(me));
    const a = document.createElement('a');
    a.href = url; a.download = fileName(me);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const canShareFiles = () => {
    try { return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; }
};

/** Opens the device's share sheet with the card image. False when this device cannot share files. */
export async function shareCard(me) {
    const file = new File([await cardBlob(me)], fileName(me), { type: 'image/png' });
    if (!navigator.canShare?.({ files: [file] })) return false;
    try {
        await navigator.share({ files: [file], title: 'My Yaticorp creator ID', text: `I'm a verified Yaticorp creator partner · ${idNumber(me._id)}` });
    } catch (e) { if (e?.name !== 'AbortError') throw e; }
    return true;
}
