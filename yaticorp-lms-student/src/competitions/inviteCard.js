import { groupArt } from './api';
/**
 * A group room's invitation as a picture (2026-11-03): the game's picture, its name and what it is, the room code,
 * the link (it opens Group games with the code filled in), and "Powered by YATICORPX3" — shared to
 * WhatsApp, Instagram or email as a card, not just a line of text.
 */
// Portrait (2026-11-04): the game's picture across the top, then the words, the code and the link.
const W = 1080;
const H = 1830;

/** The link in an invitation: Group games, its Join box holding the code. */
export const inviteLink = (code) => `${window.location.origin}/games?mode=group&code=${encodeURIComponent(code)}`;
export const inviteText = (label, code) => `Join my ${label} room on YATICORPX3! Room code: ${code}\nOpen ${inviteLink(code)} and paste the code.`;

const load = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
});

const rounded = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

/** The card, drawn: a PNG Blob. */
/** Words wrapped into lines no wider than `max`, at most `limit` lines (the last ends in … when cut). */
const wrap = (ctx, text, max, limit) => {
    const lines = [];
    let line = '';
    for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width <= max || !line) line = next;
        else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length > limit) { lines.length = limit; lines[limit - 1] = `${lines[limit - 1].replace(/\s+\S*$/, '')}…`; }
    return lines;
};

export async function drawInviteCard({ game, label, blurb, players, code, host }) {
    // Drawn at twice its size (2026-11-04), so the picture and the words stay sharp on a phone's screen.
    const SCALE = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE; canvas.height = H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const [art, logo, mascot] = await Promise.all([(groupArt(game) ? load(groupArt(game)) : null), load('/assets/YATICORP.png'), load('/mascot/stills/wave-hi.png')]);
    const SANS = 'system-ui, -apple-system, Segoe UI, sans-serif';
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
    const M = 70;                 // the side margin every block keeps
    const IW = W - M * 2;         // and so the width every block has

    // Redesigned 2026-11-30 (the user: "everything should fit properly"): a colourful frame round a night-sky card;
    // every block on the same margins; the room code in its own panel; the whole YATICORPX3 logo in the footer.
    const frame = ctx.createLinearGradient(0, 0, W, H);
    frame.addColorStop(0, '#38bdf8'); frame.addColorStop(0.34, '#2563eb'); frame.addColorStop(0.7, '#7c3aed'); frame.addColorStop(1, '#f59e0b');
    ctx.fillStyle = frame; ctx.fillRect(0, 0, W, H);
    const F = 20;
    ctx.save();
    rounded(ctx, F, F, W - F * 2, H - F * 2, 60); ctx.clip();
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0b1030'); bg.addColorStop(0.55, '#1e1356'); bg.addColorStop(1, '#2a0f4f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, 760, 40, W / 2, 760, 700);
    glow.addColorStop(0, 'rgba(99,102,241,.40)'); glow.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    for (let yy = 40; yy < H; yy += 40) for (let xx = 40; xx < W; xx += 40) { ctx.beginPath(); ctx.arc(xx, yy, 2.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();

    // The game's picture, in its own shape (8 : 5) so all of it shows; its name along the bottom.
    const ax = M; const ay = M; const aw = IW; const ah = Math.round(aw / 1.6);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
    rounded(ctx, ax, ay, aw, ah, 44); ctx.fillStyle = '#1b1745'; ctx.fill();
    ctx.restore();
    ctx.save();
    rounded(ctx, ax, ay, aw, ah, 44); ctx.clip();
    if (art) {
        const sc = Math.max(aw / art.width, ah / art.height);
        ctx.filter = 'contrast(1.08) saturate(1.12)';
        ctx.drawImage(art, ax + (aw - art.width * sc) / 2, ay + (ah - art.height * sc) / 2, art.width * sc, art.height * sc);
        ctx.filter = 'none';
    }
    const fade = ctx.createLinearGradient(0, ay + ah * 0.55, 0, ay + ah);
    fade.addColorStop(0, 'rgba(11,16,48,0)'); fade.addColorStop(1, 'rgba(11,16,48,.94)');
    ctx.fillStyle = fade; ctx.fillRect(ax, ay, aw, ah);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 3; rounded(ctx, ax, ay, aw, ah, 44); ctx.stroke();
    // "GROUP GAME": a gold chip in the picture's corner, clear of the name.
    ctx.textAlign = 'left';
    ctx.font = `900 28px ${SANS}`;
    const chipW = ctx.measureText('GROUP GAME').width + 52;
    rounded(ctx, ax + 30, ay + 30, chipW, 58, 29); ctx.fillStyle = '#fbbf24'; ctx.fill();
    ctx.fillStyle = '#451a03'; ctx.fillText('GROUP GAME', ax + 56, ay + 69);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 76px ${SANS}`; ctx.fillText(label, ax + 40, ay + ah - 40, aw - 80);

    // The invitation, with the mascot waving beside it (it stands on the code panel below).
    const codeTop = 930;
    const mw = 200; const mh = mascot ? Math.round(mascot.height * (mw / mascot.width)) : 0;
    const textW = mascot ? IW - mw - 30 : IW;
    ctx.fillStyle = '#ffffff'; ctx.font = `800 48px ${SANS}`;
    ctx.fillText(host ? `${host} invites you to play` : 'You are invited to play', M, 745, textW);
    ctx.fillStyle = '#fcd34d'; ctx.font = `700 34px ${SANS}`;
    ctx.fillText(players || 'Group game', M, 796, textW);
    if (blurb) {
        ctx.fillStyle = 'rgba(233,229,255,.9)'; ctx.font = `500 35px ${SANS}`;
        wrap(ctx, blurb, textW, 2).forEach((l, i) => ctx.fillText(l, M, 852 + i * 46));
    }
    if (mascot) ctx.drawImage(mascot, W - M - mw, codeTop - mh + 12, mw, mh);

    // The room code, how to join and the link: one panel.
    const codeH = 440;
    rounded(ctx, M, codeTop, IW, codeH, 44); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center';
    const chars = String(code).split('');
    const gap = 16; const kw = Math.min(124, (IW - 80 - gap * (chars.length - 1)) / chars.length); const kh = 140; const ky = codeTop + 86;
    const kx = (W - (chars.length * kw + gap * (chars.length - 1))) / 2;
    ctx.fillStyle = '#fcd34d'; ctx.font = `800 32px ${SANS}`; ctx.fillText('ROOM CODE', W / 2, codeTop + 58);
    chars.forEach((ch, i) => {
        const x = kx + i * (kw + gap);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 14;
        rounded(ctx, x, ky + 12, kw, kh, 24); ctx.fillStyle = '#92400e'; ctx.fill();
        ctx.restore();
        const face = ctx.createLinearGradient(0, ky, 0, ky + kh);
        face.addColorStop(0, '#fde68a'); face.addColorStop(1, '#f59e0b');
        rounded(ctx, x, ky, kw, kh, 24); ctx.fillStyle = face; ctx.fill();
        ctx.fillStyle = '#451a03'; ctx.font = `900 88px ${MONO}`;
        ctx.fillText(ch, x + kw / 2, ky + 100);
    });
    ctx.fillStyle = '#ffffff'; ctx.font = `800 40px ${SANS}`; ctx.fillText('Open the link, paste the code, join!', W / 2, codeTop + 302, IW - 80);
    // The link in a pill, sized to it and never wider than the panel.
    const url = inviteLink(code).replace(/^https?:\/\//, '');
    ctx.font = `700 30px ${MONO}`;
    const pw = Math.min(IW - 60, ctx.measureText(url).width + 80);
    rounded(ctx, (W - pw) / 2, codeTop + 334, pw, 70, 35); ctx.fillStyle = '#0b1030'; ctx.fill();
    ctx.fillStyle = '#fcd34d'; ctx.fillText(url, W / 2, codeTop + 380, pw - 50);

    // About the platform (2026-11-06): a few lines that make a student want to look around.
    let y = codeTop + codeH + 86;
    ctx.fillStyle = '#fcd34d'; ctx.font = `900 44px ${SANS}`;
    ctx.fillText('Play smarter. Grow faster.', W / 2, y, IW);
    ctx.fillStyle = 'rgba(233,229,255,.9)'; ctx.font = `500 34px ${SANS}`;
    wrap(ctx, 'Brain games, live competitions and certificates — earn XP every day. Get a personal guide that learns your strengths and shows the career path that fits you — one step at a time.', IW - 40, 5)
        .forEach((l) => ctx.fillText(l, W / 2, (y += 50)));

    // The footer: a thin rule, then "Powered by" and the whole YATICORPX3 logo (white letters, blue O), centred
    // together. The logo file is the wordmark edge to edge, so all of it is drawn, at its own proportions.
    const fy = H - 78;
    const rule = ctx.createLinearGradient(M, 0, W - M, 0);
    rule.addColorStop(0, 'rgba(196,181,253,0)'); rule.addColorStop(0.5, 'rgba(196,181,253,.55)'); rule.addColorStop(1, 'rgba(196,181,253,0)');
    ctx.fillStyle = rule; ctx.fillRect(M, fy - 84, IW, 2);
    ctx.textAlign = 'left';
    ctx.font = `600 34px ${SANS}`;
    const lead = 'Powered by';
    const leadW = ctx.measureText(lead).width;
    const lh = 54; const lw = logo ? Math.round(logo.width * (lh / logo.height)) : 0;
    const gapL = 22;
    const x = (W - (leadW + (logo ? gapL + lw : 0))) / 2;
    ctx.fillStyle = 'rgba(233,229,255,.8)'; ctx.fillText(lead, x, fy);
    if (logo) ctx.drawImage(logo, x + leadW + gapL, fy - lh + 10, lw, lh);
    else { ctx.fillStyle = '#ffffff'; ctx.font = `900 40px ${SANS}`; ctx.fillText(' YATICORPX3', x + leadW, fy); }

    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
