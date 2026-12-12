/**
 * Social media app icons for the hero's falling-icons layer (2026-12-12), drawn on 128 px canvases so no image files
 * are needed. Simple marks in each platform's colours, not exact logos.
 */
const S = 128;
// A phone handset in a 24 × 24 box.
const HANDSET = 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';

const rounded = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

/** The app tile: a rounded square with a soft top highlight. */
const tile = (ctx, fill) => {
    rounded(ctx, 8, 8, 112, 112, 30);
    ctx.fillStyle = fill;
    ctx.fill();
    const hi = ctx.createLinearGradient(0, 8, 0, 70);
    hi.addColorStop(0, 'rgba(255,255,255,0.22)');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hi;
    ctx.fill();
};

const text = (ctx, t, size, y, x = 64) => {
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(t, x, y);
};

const DRAW = {
    instagram(ctx) {
        const g = ctx.createLinearGradient(16, 120, 112, 8);
        g.addColorStop(0, '#feda75'); g.addColorStop(0.3, '#fa7e1e'); g.addColorStop(0.55, '#d62976'); g.addColorStop(0.8, '#962fbf'); g.addColorStop(1, '#4f5bd5');
        tile(ctx, g);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 8;
        rounded(ctx, 34, 34, 60, 60, 18); ctx.stroke();
        ctx.beginPath(); ctx.arc(64, 64, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(82, 46, 5, 0, Math.PI * 2); ctx.fill();
    },
    youtube(ctx) {
        tile(ctx, '#ff0033');
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(52, 42); ctx.lineTo(90, 64); ctx.lineTo(52, 86); ctx.closePath(); ctx.fill();
    },
    facebook(ctx) {
        tile(ctx, '#1877f2');
        text(ctx, 'f', 96, 112, 70);
    },
    linkedin(ctx) {
        tile(ctx, '#0a66c2');
        text(ctx, 'in', 62, 88);
    },
    x(ctx) {
        tile(ctx, '#0f1419');
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; rounded(ctx, 9, 9, 110, 110, 29); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
        ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(42, 38); ctx.lineTo(86, 90); ctx.stroke();
        ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(86, 38); ctx.lineTo(42, 90); ctx.stroke();
    },
    whatsapp(ctx) {
        tile(ctx, '#25d366');
        // The speech bubble: a ring with its tail at the bottom left.
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(65, 62, 30, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(32, 98); ctx.lineTo(39, 75); ctx.lineTo(53, 89); ctx.closePath(); ctx.fill();
        // The handset inside it.
        ctx.save();
        ctx.translate(65 - 16.5, 62 - 16.5);
        ctx.scale(1.38, 1.38);
        ctx.fill(new Path2D(HANDSET));
        ctx.restore();
    },
    telegram(ctx) {
        tile(ctx, '#229ed9');
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(30, 62); ctx.lineTo(96, 36); ctx.lineTo(84, 94); ctx.lineTo(62, 78); ctx.lineTo(54, 92); ctx.lineTo(52, 72); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c8e7f7';
        ctx.beginPath(); ctx.moveTo(52, 72); ctx.lineTo(90, 44); ctx.lineTo(62, 78); ctx.closePath(); ctx.fill();
    },
    threads(ctx) {
        tile(ctx, '#101010');
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; rounded(ctx, 9, 9, 110, 110, 29); ctx.stroke();
        text(ctx, '@', 74, 90);
    },
    heart(ctx) {
        const g = ctx.createLinearGradient(20, 20, 108, 108);
        g.addColorStop(0, '#7dd3fc'); g.addColorStop(1, '#0095da');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(64, 108);
        ctx.bezierCurveTo(18, 78, 12, 44, 36, 30);
        ctx.bezierCurveTo(50, 22, 61, 31, 64, 42);
        ctx.bezierCurveTo(67, 31, 78, 22, 92, 30);
        ctx.bezierCurveTo(116, 44, 110, 78, 64, 108);
        ctx.fill();
    }
};

export const SOCIAL_KINDS = Object.keys(DRAW);

/** A 128 × 128 canvas with the icon drawn on it. */
export function drawSocialIcon(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    DRAW[kind](c.getContext('2d'));
    return c;
}
