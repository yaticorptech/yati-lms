// The Sheru Bhai Club Card, drawn from its blank art (/club/card-template.jpg, 1536×960): the member's photo in the
// gold frame, then MEMBER NAME, MEMBER ID and MEMBER SINCE. Used by checkout (the buyer's card) and the admin page
// (the card to print). c = { name, memberId, since, photo } — photo is a data URL or a same-site address.
export const CC_FRAME = { x: 93, y: 466, w: 180, h: 277, r: 16 };
export const ccLoad = (src) => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => no(new Error('That photo could not be opened. Please try another one.'));
  img.src = src;
});
function ccRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// the largest size (from `size` down) at which `lines` fit in `maxW`
function ccFit(ctx, lines, size, min, maxW, weight = 700) {
  for (let s = size; s >= min; s -= 1) {
    ctx.font = `${weight} ${s}px Georgia, 'Times New Roman', serif`;
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) return s;
  }
  return min;
}
export async function renderClubCard(c) {
  const [tpl, photo] = await Promise.all([ccLoad('/club/card-template.jpg'), ccLoad(c.photo)]);
  const cv = document.createElement('canvas');
  cv.width = 1536;
  cv.height = 960;
  const ctx = cv.getContext('2d');
  ctx.drawImage(tpl, 0, 0);
  // the photo inside the gold frame
  const f = CC_FRAME;
  ctx.save();
  ccRound(ctx, f.x, f.y, f.w, f.h, f.r);
  ctx.clip();
  ctx.drawImage(photo, f.x, f.y, f.w, f.h);
  ctx.restore();
  ctx.fillStyle = '#3a2313';
  ctx.textBaseline = 'alphabetic';
  // MEMBER NAME: capitals, one line, or two when it is long
  const name = c.name.toUpperCase();
  const maxW = 222;
  let lines = [name];
  if (ccFit(ctx, lines, 42, 34, maxW) === 34 && name.includes(' ')) {
    const words = name.split(' ');
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(...two.map((l) => (ctx.measureText(l).width)));
      if (!best || w < best.w) best = { two, w };
    }
    lines = best.two;
  }
  const size = ccFit(ctx, lines, lines.length > 1 ? 40 : 42, 20, maxW);
  if (lines.length > 1) lines.forEach((l, i) => ctx.fillText(l, 358, 556 + i * (size + 4)));
  else ctx.fillText(lines[0], 358, 574);
  // MEMBER ID and MEMBER SINCE
  ctx.font = `700 ${ccFit(ctx, [c.memberId], 33, 22, 236)}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(c.memberId, 358, 698);
  ctx.font = "700 38px Georgia, 'Times New Roman', serif";
  ctx.fillText(c.since, 112, 874);
  return new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
}

// the photo, cropped to the card's photo frame (portrait), a little above centre where faces usually are
export async function cardPhoto(file) {
  if (!/^image\//.test(file.type)) throw new Error('Please choose a photo.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That photo is too large. Please choose a smaller one.');
  const url = URL.createObjectURL(file);
  try {
    const img = await ccLoad(url);
    const W = 480;
    const H = Math.round((W * CC_FRAME.h) / CC_FRAME.w);
    const want = W / H;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (sw / sh > want) { sw = sh * want; sx = (img.naturalWidth - sw) / 2; }
    else { sh = sw / want; sy = (img.naturalHeight - sh) * 0.3; }
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    let out = cv.toDataURL('image/jpeg', 0.86);
    if (out.length * 0.75 > 380 * 1024) out = cv.toDataURL('image/jpeg', 0.7);
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
