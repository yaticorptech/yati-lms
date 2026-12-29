// Gallery page: a turning globe of photos, and a photo viewer.
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { linkGlide } from './smooth-scroll.js';

const $ = (s, r = document) => r.querySelector(s);
const tiles = [...document.querySelectorAll('.gl-tile')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const box = $('#glBox'); // the full-view photo viewer

// Smooth scroll, as on the other pages (phones and tablets glide too — smooth-scroll.js). A wheel event the globe has
// already used (a sideways spin) is left alone, and the page stays still while the photo viewer is open.
let glide = () => true;
// (only on the gallery page itself: the home page, which also shows the globe, runs its own smooth scroll)
const lenis = calm || !document.body.classList.contains('gl-body')
  ? null
  : new Lenis({
      lerp: 0.09,
      autoRaf: true,
      syncTouch: false, // phones scroll natively: smooth however busy the page is
      allowNestedScroll: true,
      prevent: (node) => !!node.closest?.('#glBox, [data-lenis-prevent]'),
      virtualScroll: ({ event }) => !event.defaultPrevented && glide(event),
    });

/* ---------- the globe: a real sphere made of many small photos, in soft black and white. They are wrapped around
   it in bands (like lines of latitude), more in the bands near the equator and fewer near the poles, and the whole
   sphere turns on its axis. The photo passing the centre pops forward in colour with its caption.
   It keeps turning all the time and can be spun by dragging. ---------- */
const globe = $('#glGlobe');
const stage = $('#glStage');
const sphere = $('#glGrid');
const visible = () => tiles;
tiles.forEach((t, i) => (t.dataset.i = i));
const rad = (d) => (d * Math.PI) / 180;
const BAND = 12; // each band covers 12° of latitude: many small photos, which together read as a globe
const LATS = [72, 60, 48, 36, 24, 12, 0, -12, -24, -36, -48, -60, -72];
// how many photos fit round each band (about 4:3 each): most at the equator, fewest near the poles
// (the page-layer fallback keeps this; the WebGL globe below uses the same number in every band — see AROUND)
const COUNTS_FLAT = LATS.map((lat) => Math.max(5, Math.round((2 * Math.PI * Math.cos(rad(lat))) / (2 * Math.tan(rad(BAND / 2)) * 1.32))));
// A regular grid, like the lines on a globe: every band has the same number of photos, so they line up in straight
// columns from pole to pole and narrow towards the poles.
const AROUND = 24;
const GRID = !!document.createElement('canvas').getContext('webgl2');
const COUNTS = GRID ? LATS.map(() => AROUND) : COUNTS_FLAT;
// Grid globe: which photo goes in which place. The photos come in sets that look alike (the white-background
// handovers, the classroom handovers, the groups …). Dealt out in page order, one set landed in the same column of
// every row and made a full strip of near-identical photos from pole to pole. So they are mixed here instead — the
// same mix on every visit. Every row takes a fair share of each set (the photos shown least so far, none from the row
// above), then its photos are moved about until look-alikes are not beside or above one another.
const mixed = (() => {
  let seed = 20261209;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  // the set a photo belongs to: its file name without the number ("ai-card-handover-07.webp" → "ai-card-handover")
  const set = tiles.map((t) => ($('img', t)?.getAttribute('src') || '').replace(/^.*\//, '').replace(/(-\d+)?\.\w+$/, ''));
  const size = {};
  set.forEach((s) => (size[s] = (size[s] || 0) + 1));
  const used = tiles.map(() => 0);
  const rows = [];
  const alike = (p, q) => q !== undefined && set[p] === set[q];
  // how badly a row sits: look-alikes side by side or one above the other count most, then two rows apart, then diagonal
  const clash = (row, b) => {
    const [above, above2] = [rows[b - 1] || [], rows[b - 2] || []];
    return row.reduce((sum, p, k) => {
      const [l, r] = [(k + AROUND - 1) % AROUND, (k + 1) % AROUND];
      return sum + alike(p, row[r]) * 10 + alike(p, above[k]) * 10 + alike(p, above2[k]) * 3 + alike(p, above[l]) + alike(p, above[r]);
    }, 0);
  };
  LATS.forEach((_, b) => {
    const order = tiles
      .map((_, p) => [p, used[p] + rnd()])
      .filter(([p]) => !rows[b - 1]?.includes(p))
      .sort((x, y) => x[1] - y[1])
      .map(([p]) => p);
    const taken = {};
    const row = [];
    for (const fair of [true, false]) {
      for (const p of order) {
        if (row.length === AROUND) break;
        if (row.includes(p) || (fair && (taken[set[p]] || 0) >= Math.ceil((AROUND * size[set[p]]) / tiles.length))) continue;
        taken[set[p]] = (taken[set[p]] || 0) + 1;
        row.push(p);
      }
    }
    let cost = clash(row, b);
    for (let n = 0; n < 1500 && row.length > 1; n++) {
      const [i, j] = [Math.floor(rnd() * row.length), Math.floor(rnd() * row.length)];
      [row[i], row[j]] = [row[j], row[i]];
      const next = clash(row, b);
      if (next <= cost) cost = next;
      else [row[i], row[j]] = [row[j], row[i]]; // no better: put the two back
    }
    while (row.length && row.length < AROUND) row.push(row[row.length % tiles.length]); // (fewer photos than places in a row)
    row.forEach((p) => used[p]++);
    rows.push(row);
  });
  return rows.flat();
})();
// The photos are repeated to fill every place on the sphere. `cells` is one entry per place.
const cells = [];
{
  let n = 0;
  LATS.forEach((lat, b) => {
    for (let k = 0; k < COUNTS[b]; k++, n++) {
      // Page-layer fallback: each band starts at a different photo, so repeats sit far apart.
      // Grid globe: the mixed order above.
      const photo = GRID ? mixed[n] : (n + b * 17) % tiles.length;
      let el = tiles[photo];
      if (el.dataset.used) {
        el = el.cloneNode(true); // a repeat: hidden from screen readers and the Tab key
        el.setAttribute('aria-hidden', 'true');
        $('.gl-open', el).tabIndex = -1;
        sphere.append(el);
      }
      el.dataset.used = '1';
      el.dataset.i = photo;
      // every other band is shifted by half a photo, so the joins don't line up into straight seams
      cells.push({ el, photo, lat, dir: 1, lon: // dir: every row turns the same way (the whole globe turns as one)
         ((k + (!GRID && b % 2 ? 0.5 : 0)) / COUNTS[b]) * 360, count: COUNTS[b] });
    }
  });
}
/* How the globe is drawn. All its photos are painted onto ONE surface by the graphics card (WebGL), as curved patches
   of a real sphere. Before, every photo was its own layer of the page: 200+ of them, which the browser threw away
   when the page was scrolled and then redrew piece by piece — the globe came back with empty navy patches — and
   which made the page lag. If a browser has no WebGL 2, the photos fall back to those page layers (further down). */
const R = 0.44; // the sphere's radius, as a share of the globe's box
const DIST = 3; // the eye is three box-widths away (the same view the page layers had)
// the canvas is this many box-heights tall: the globe on top, its reflection underneath. Phones get a shorter
// reflection, so the blue card under the globe still fits on the screen (keep in step with gallery.css)
const PHONE = window.matchMedia('(max-width: 699.98px)');
const tallNow = () => (PHONE.matches ? 1.22 : 1.42);
let TALL = tallNow();
const FLOOR = 0.443; // how far below the globe's centre the floor is (just under the globe)
const gl3d = (() => {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const shader = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram();
  // the sphere is turned (spin, then the lean) and seen in perspective; the centre plane of the globe fills the box
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `#version 300 es
    in vec3 pos; in vec2 uv; in float dir; uniform vec4 turn; uniform mediump vec4 view; out vec2 vUv; out float vY;
    void main() {
      // each row turns the opposite way to the rows above and below it (dir is +1 or -1)
      float x = pos.x * turn.z + pos.z * turn.w * dir;
      float z = -pos.x * turn.w * dir + pos.z * turn.z;
      float y = pos.y * turn.x - z * turn.y;
      z = pos.y * turn.y + z * turn.x;
      if (view.z > 0.5) y = -2.0 * view.w - y; // the reflection: the globe mirrored in the floor it stands on
      float w = ${DIST.toFixed(1)} - z;
      // the canvas is taller than the globe's box (room for the reflection): the globe sits in its top square
      gl_Position = vec4(x * ${(2 * DIST).toFixed(1)}, y * ${(2 * DIST).toFixed(1)} * view.x + w * view.y, -z * w, w);
      vUv = uv;
      vY = gl_Position.y / w;
    }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float; in vec2 vUv; in float vY; uniform sampler2D photo; uniform mediump vec4 view; out vec4 col;
    void main() {
      col = texture(photo, vUv);
      if (view.z > 0.5) {
        // the reflection is faint and fades away from the floor line down to nothing
        float a = 0.5 * pow(smoothstep(-1.0, view.y - 2.0 * view.w * view.x, vY), 1.6);
        col = vec4(col.rgb * a, a);
      }
    }`));
  gl.bindAttribLocation(prog, 0, 'pos');
  gl.bindAttribLocation(prog, 1, 'uv');
  gl.bindAttribLocation(prog, 2, 'dir');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  canvas.className = 'gl-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  return { canvas, gl, prog, turn: gl.getUniformLocation(prog, 'turn'), view: gl.getUniformLocation(prog, 'view'), textures: [], ranges: [], buffer: null, lost: false };
})();
const photoImg = (photo) => $('img', tiles[photo]);
// one sharp, smoothly-scaled texture per photo
function glTextures() {
  const { gl } = gl3d;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  tiles.forEach((_, photo) => {
    const img = photoImg(photo);
    if (!img.naturalWidth || gl3d.textures[photo]) return;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl3d.textures[photo] = tex;
  });
}
// Every place on the sphere becomes a small curved patch (a piece of the sphere's own surface) carrying its photo.
// A band narrows towards its pole; the photo is cropped to the patch there, not squeezed, and the gaps stay even.
function glGeometry(size) {
  const { gl } = gl3d;
  const gap = Math.max(2 / size, 0.003); // the navy line between photos, as a share of the box
  const COLS = 8;
  const ROWS = 4;
  const halfLat = rad(BAND / 2) - gap / 2 / R;
  const byPhoto = tiles.map(() => []);
  for (const { photo, lat, lon, count, dir } of cells) {
    const img = photoImg(photo);
    const la = rad(lat);
    const lo = rad(lon);
    const halfLon = (row) => Math.PI / count - gap / 2 / (R * Math.cos(la + halfLat - (row / ROWS) * 2 * halfLat));
    const widest = Math.max(halfLon(0) * Math.cos(la + halfLat), halfLon(ROWS) * Math.cos(la - halfLat)); // half-width, on the sphere
    // the photo covers the patch (like object-fit: cover), held a little above centre so faces are not cut off
    const patch = widest / halfLat;
    const shape = (img.naturalWidth || 4) / (img.naturalHeight || 3);
    const uSpan = Math.min(1, patch / shape);
    const vSpan = Math.min(1, shape / patch);
    // …or wherever the photo says its people are (data-focus on its <img>: 0 = top of the photo, 1 = bottom) — a tall
    // photo with the face lower down would otherwise show mostly wall and ceiling
    const focus = Number(img.dataset.focus ?? 0.18);
    const vTop = 1 - (1 - vSpan) * (focus >= 0 && focus <= 1 ? focus : 0.18);
    const at = (row, col) => {
      const a = la + halfLat - (row / ROWS) * 2 * halfLat;
      const h = halfLon(row);
      const o = lo + (col / COLS - 0.5) * 2 * h;
      const u = 0.5 + (col / COLS - 0.5) * uSpan * ((h * Math.cos(a)) / widest);
      return [R * Math.cos(a) * Math.sin(o), R * Math.sin(a), R * Math.cos(a) * Math.cos(o), u, vTop - (row / ROWS) * vSpan, dir];
    };
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const [tl, tr, bl, br] = [at(row, col), at(row, col + 1), at(row + 1, col), at(row + 1, col + 1)];
        byPhoto[photo].push(...tl, ...bl, ...tr, ...tr, ...bl, ...br);
      }
    }
  }
  gl3d.ranges = [];
  let first = 0;
  for (const list of byPhoto) {
    gl3d.ranges.push([first, list.length / 6]);
    first += list.length / 6;
  }
  gl3d.buffer ||= gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl3d.buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(byPhoto.flat()), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
}
function glDraw() {
  const { gl, canvas } = gl3d;
  if (gl3d.lost || !gl3d.buffer || !gl3d.textures.length) return; // nothing to show until the photos are in
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.CULL_FACE); // the far side of the globe is simply not drawn
  gl.useProgram(gl3d.prog);
  gl.uniform4f(gl3d.turn, Math.cos(rad(-tilt)), Math.sin(rad(-tilt)), Math.cos(rad(spin)), Math.sin(rad(spin)));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const k = 1 / TALL;
  // the globe, then its reflection (mirrored, so its faces wind the other way)
  for (const mirror of [0, 1]) {
    gl.uniform4f(gl3d.view, k, 1 - k, mirror, FLOOR);
    gl.frontFace(mirror ? gl.CW : gl.CCW);
    gl3d.ranges.forEach(([first, n], photo) => {
      if (!gl3d.textures[photo]) return;
      gl.bindTexture(gl.TEXTURE_2D, gl3d.textures[photo]);
      gl.drawArrays(gl.TRIANGLES, first, n);
    });
  }
}
function glLayout() {
  const size = globe.clientWidth;
  if (!size) return;
  const px = Math.round(size * Math.min(2, devicePixelRatio || 1));
  const tall = tallNow();
  if (gl3d.canvas.width !== px || tall !== TALL) {
    TALL = tall;
    gl3d.canvas.width = px;
    gl3d.canvas.height = Math.round(px * TALL);
    gl3d.canvas.style.height = `${TALL * 100}%`;
  }
  glGeometry(size);
  glDraw();
}
if (gl3d) {
  stage.append(gl3d.canvas);
  globe.classList.add('is-gl');
  // the graphics card can be taken away for a moment (a sleeping tab, a driver reset): everything is rebuilt when it returns
  gl3d.canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), (gl3d.lost = true)));
  gl3d.canvas.addEventListener('webglcontextrestored', () => location.reload());
}

let radius = 0;
function layout() {
  if (gl3d) return (radius = globe.clientWidth * R), glLayout();
  const size = globe.clientWidth;
  radius = size * 0.44;
  const gap = Math.max(2, size * 0.003);
  const height = 2 * radius * Math.tan(rad(BAND / 2)) - gap;
  // Each photo is laid out larger than it is shown and scaled back down, so faces stay sharp on the curved, turning
  // surface. A big globe already has plenty of pixels per photo, so it gets less of this: every extra pixel is
  // memory the graphics card has to hold for 100+ photos at once, and too much of it is what made the page lag.
  const detail = size > 600 ? 1.5 : 2;
  for (const cell of cells) {
    const { el, lat, lon, count } = cell;
    // A band narrows towards its pole, so each photo is a trapezium: as wide as the band's equator-side edge,
    // with the pole-side corners clipped in. That keeps the gaps between photos even (no wedges).
    const reach = (height / 2) * Math.sin(rad(Math.abs(lat)));
    const wide = 2 * (radius * Math.cos(rad(lat)) + reach) * Math.tan(Math.PI / count) - gap;
    const narrow = 2 * (radius * Math.cos(rad(lat)) - reach) * Math.tan(Math.PI / count) - gap;
    const cut = `${(((wide - narrow) / 2 / wide) * 100).toFixed(2)}%`;
    el.style.width = `${wide * detail}px`;
    el.style.height = `${height * detail}px`;
    el.style.margin = `${(-height * detail) / 2}px 0 0 ${(-wide * detail) / 2}px`;
    el.style.transform = `rotateY(${lon}deg) rotateX(${lat}deg) translateZ(${radius}px) scale(${1 / detail})`;
    el.style.clipPath = lat > 0 ? `polygon(${cut} 0, calc(100% - ${cut}) 0, 100% 100%, 0 100%)` : lat < 0 ? `polygon(0 0, 100% 0, calc(100% - ${cut}) 100%, ${cut} 100%)` : 'none';
  }
  stage.style.perspective = `${size * 3}px`;
}
// The globe is shown only once every one of its photos has been fetched and decoded — until then a soft glowing
// ball with "Loading photos…" stands in its place. That way it never appears with empty patches that fill in later.
{
  const imgs = [...new Set(cells.map(({ el }) => $('img', el)))];
  for (const img of imgs) {
    img.loading = 'eager';
    img.decoding = 'async'; // decoded off the main thread (awaited below), so the page stays smooth while they arrive
  }
  const ready = (img) =>
    (img.complete ? Promise.resolve() : new Promise((done) => ['load', 'error'].forEach((t) => img.addEventListener(t, done, { once: true }))))
      .then(() => img.decode?.())
      .catch(() => {});
  // a slow connection is not kept waiting for ever: after 12 seconds the globe shows with whatever has arrived
  Promise.race([Promise.all(imgs.map(ready)), new Promise((done) => setTimeout(done, 12000))]).then(() => {
    if (gl3d) {
      glTextures();
      glLayout(); // the photos' own shapes are known now
      // any photo that was still on its way at the 12-second mark joins the globe when it arrives
      tiles.forEach((_, photo) => photoImg(photo).naturalWidth || photoImg(photo).addEventListener('load', () => (glTextures(), glLayout()), { once: true }));
    }
    globe.classList.add('is-ready');
  });
}
globe.classList.add('is-3d');
globe.classList.remove('is-boot'); // the placeholder ball from the page's HTML hands over to the real globe
layout();
new ResizeObserver(layout).observe(globe);

// turning: one transform on the sphere per frame
let spin = 0; // degrees around the axis
const TILT_MIN = -28; // how far the globe can tip up or down: a little either side of its resting lean, never fully over
const TILT_MAX = 8;
let tilt = GRID ? 0 : -10; // seen straight on: the bands run level, the columns fan out evenly either side
let speed = calm ? 0 : 5; // degrees per second when left alone
let velocity = 0; // extra speed from a flick, fading out
let dragging = false;
let onScreen = true;
// Photos on the far side of the globe can't be seen, so they are taken out of the page until they come round again:
// the browser then draws and keeps in memory about half as many photos.
const cosLat = cells.map((c) => Math.cos(rad(c.lat)));
function cull() {
  for (let i = 0; i < cells.length; i++) {
    const away = cosLat[i] * Math.cos(rad(cells[i].lon + spin)) < -0.3; // well past the edge, allowing for the lean
    if (cells[i].away !== away) cells[i].el.hidden = cells[i].away = away;
  }
}
const paint = () => {
  sphere.style.transform = `rotateX(${tilt}deg) rotateY(${spin}deg)`; // (also read by the page's tests)
  if (gl3d) return glDraw();
  cull();
};
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!dragging && onScreen && box.hidden) {
    if (Math.abs(velocity) > 0.5) {
      spin += velocity * dt;
      velocity *= Math.pow(0.08, dt); // a flick dies away in about a second
    } else if (globe.classList.contains('is-ready')) {
      // left alone, it never stops turning — from the moment its photos are in. Until then it holds still at the
      // position of the ready-made picture of it that the page shows first (gl-still), so the hand-over is seamless.
      spin += speed * dt;
    }
    paint();
    spotlight(now);
  }
  requestAnimationFrame(frame);
}
paint();
requestAnimationFrame(frame);

/* The spotlight. Photos leave the globe in colour with their caption, rest for a moment and return to their place.
   · Desktop: one photo at a time flies out to a corner of the section, sits there and flies back in; once it is
     back in the globe the next one leaves, for a different corner.
   · Phones and tablets: one photo at a time pops forward at the centre.
   The photos shown longest ago go next, so every photo gets its turn. */
const pops = [$('#glPop')];
for (let i = 1; i < 4; i++) pops.push(globe.appendChild(pops[0].cloneNode(true)));
pops.forEach((p) => p.removeAttribute('id'));
// the photos no longer fly to the four corners: on every screen one photo at a time pops up on the globe
const cornersMode = { matches: false };
const wideScreen = matchMedia('(min-width: 1000px)');
const shownAt = new Array(tiles.length).fill(0);
let popUntil = 0;
let nextPop = performance.now() + 1400;
let corner = 0; // which corner the next photo goes to
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const anyPop = () => pops.some((p) => p.cell);
// where a photo's place on the sphere is on screen, relative to the globe's box
function placeOf(cell) {
  if (gl3d) {
    // the WebGL globe has no page element per photo: the place is worked out the way the shader draws it
    // (turned by the spin, then the lean, seen in perspective from DIST box-widths away)
    const size = globe.clientWidth;
    const a = rad(cell.lat);
    const o = rad(cell.lon + spin * cell.dir);
    const t = rad(-tilt);
    const x = R * Math.cos(a) * Math.sin(o);
    const y0 = R * Math.sin(a);
    const z0 = R * Math.cos(a) * Math.cos(o);
    const y = y0 * Math.cos(t) - z0 * Math.sin(t);
    const w = DIST - (y0 * Math.sin(t) + z0 * Math.cos(t));
    return { x: size * (0.5 + (DIST * x) / w), y: size * (0.5 - (DIST * y) / w), w: (size * DIST * R * Math.cos(a) * 2 * Math.PI) / cell.count / w };
  }
  const g = globe.getBoundingClientRect();
  const r = cell.el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - g.left, y: r.top + r.height / 2 - g.top, w: r.width };
}
// one card leaves the globe from its photo's place and comes to rest centred on (x, y)
// the path of a corner card between its photo on the globe (dx, dy away, small) and its resting place: a gentle arc,
// leaning into the turn, a touch larger than life just before it settles
const flight = (dx, dy, small, sx) => [
  { transform: `translate(${dx}px, ${dy}px) scale(${small}) rotate(0deg)`, opacity: 0 },
  { transform: `translate(${dx * 0.9}px, ${dy * 0.86}px) scale(${small * 1.5}) rotate(${sx * -4}deg)`, opacity: 1, offset: 0.14 },
  { transform: `translate(${dx * 0.42}px, ${dy * 0.24}px) scale(0.72) rotate(${sx * -9}deg)`, opacity: 1, offset: 0.56 },
  { transform: `translate(${dx * 0.04}px, ${dy * 0.02}px) scale(1.04) rotate(${sx * 1.5}deg)`, opacity: 1, offset: 0.86 },
  { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1 },
];
// A photo that shows where it was taken or what the event was carries that name (data-place / data-event on its
// <img>). It is shown as a small badge on the card that pops out of the globe and in the photo viewer.
const TAG_ICON = {
  place: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.4"/>',
  event: '<path class="is-fill" d="m12 3.2 2.6 5.5 6 .8-4.4 4.1 1.1 6L12 16.7l-5.3 2.9 1.1-6-4.4-4.1 6-.8Z"/>',
};
function setTag(el, img) {
  const kind = img.dataset.place ? 'place' : img.dataset.event ? 'event' : '';
  el.hidden = !kind;
  if (!kind) return;
  el.dataset.kind = kind;
  $('svg', el).innerHTML = TAG_ICON[kind];
  $('small', el).textContent = kind === 'place' ? 'Venue' : 'Event';
  $('b', el).textContent = img.dataset[kind];
}
function sendOut(pop, cell, x, y, w, now, fly = null) {
  pop.anim?.cancel();
  pop.fly = fly;
  pop.classList.remove('is-rest');
  const img = $('img', cell.el);
  $('img', pop).src = img.dataset.mid || img.src;
  $('img', pop).style.objectPosition = img.dataset.focus ? `50% ${Number(img.dataset.focus) * 100}%` : ''; // the same crop as on the globe
  $('.gl-pop-cap small', pop).textContent = $('.gl-cap small', cell.el)?.textContent || '';
  $('.gl-pop-cap b', pop).textContent = img.alt;
  setTag($('.gl-tag', pop), img);
  pop.dataset.i = cell.photo;
  pop.hidden = false;
  pop.style.width = `${w}px`;
  const h = pop.offsetHeight;
  const at = placeOf(cell);
  pop.style.left = `${x - w / 2}px`;
  pop.style.top = `${y - h / 2}px`;
  pop.style.transition = 'none';
  if (fly) {
    // corner card: flown along an arc, one after another, then it rests with a slow float
    pop.style.transform = 'none';
    pop.classList.add('is-on');
    pop.anim = pop.animate(flight(at.x - x, at.y - y, Math.max(0.1, at.w / w), fly.sx), { duration: 1500, delay: fly.i * 170, easing: 'cubic-bezier(0.33, 0.9, 0.3, 1)', fill: 'backwards' });
    pop.anim.onfinish = () => pop.cell === cell && pop.classList.add('is-rest');
  } else {
    pop.style.transform = `translate(${at.x - x}px, ${at.y - y}px) scale(${Math.max(0.1, at.w / w)})`;
    pop.classList.remove('is-on');
    void pop.offsetWidth; // start from the photo's own place, then grow
    pop.style.transition = '';
    pop.style.transform = 'none';
    pop.classList.add('is-on');
  }
  pop.cell = cell;
  shownAt[cell.photo] = now;
}
// every card that is out goes back to wherever its photo now is on the globe
function closePop(only = null) {
  for (const pop of only ? [only] : pops) {
    const cell = pop.cell;
    if (!cell) continue;
    pop.cell = null;
    const at = placeOf(cell);
    const w = pop.offsetWidth || 1;
    if (pop.fly) {
      // the same arc, flown backwards into the globe
      const { sx, i } = pop.fly;
      pop.classList.remove('is-rest');
      pop.anim?.cancel();
      const frames = flight(at.x - pop.offsetLeft - w / 2, at.y - pop.offsetTop - pop.offsetHeight / 2, Math.max(0.1, at.w / w), sx).reverse().map((f, n, all) => ({ ...f, offset: n === 0 ? 0 : n === all.length - 1 ? 1 : 1 - f.offset }));
      pop.anim = pop.animate(frames, { duration: 1250, delay: i * 130, easing: 'cubic-bezier(0.6, 0, 0.5, 1)', fill: 'forwards' });
      pop.anim.onfinish = () => {
        if (pop.cell) return;
        pop.hidden = true;
        pop.classList.remove('is-on');
        pop.anim?.cancel();
      };
      continue;
    }
    pop.classList.remove('is-on');
    pop.style.transform = `translate(${at.x - pop.offsetLeft - w / 2}px, ${at.y - pop.offsetTop - pop.offsetHeight / 2}px) scale(${Math.max(0.1, at.w / w)})`;
    setTimeout(() => !pop.cell && (pop.hidden = true), pop.classList.contains('is-corner') ? 950 : 420);
  }
}
// the photo shown longest ago among the places on the globe that pass `fits`
function pick(fits, taken = []) {
  let best = null;
  for (const cell of cells) {
    if (taken.includes(cell.photo) || !fits(wrap(cell.lon + spin), cell.lat + tilt, cell)) continue;
    if (!best || shownAt[cell.photo] < shownAt[best.photo]) best = cell;
  }
  return best;
}
// Only the photos that carry a place or event name pop out (with that name on the card); the rest stay on the globe.
const labelled = tiles.map((t) => { const d = $('img', t).dataset; return !!(d.place || d.event); });
function spotlight(now) {
  return; // the photos stay on the globe: none of them pops out any more
  if (calm || !globe.classList.contains('is-ready')) return;
  const size = globe.clientWidth;
  if (cornersMode.matches) {
    // Desktop: one photo at a time. It flies out to a corner, sits there, and flies back; only once it is fully back
    // in its place on the globe does the next one leave — for a different corner. The corners are taken in turn.
    if (anyPop()) {
      if (now > popUntil) {
        closePop();
        nextPop = now + 1250 + 350; // the flight home, and a short breath, before the next one leaves
      }
      return;
    }
    if (now < nextPop || pops.some((p) => !p.hidden)) return; // never before the last one has really landed in the globe
    const [sx, sy] = [[-1, -1], [1, 1], [1, -1], [-1, 1]][corner % 4]; // top left → bottom right → top right → bottom left
    // a photo from the quarter of the globe facing that corner (a place with a positive latitude is in the top half)
    const out = pops.filter((p) => p.cell).map((p) => p.cell.photo);
    const cell = pick((off, up) => off * sx > 8 && off * sx < 58 && -up * sy > 6 && -up * sy < 52, out);
    if (!cell) return;
    const g = globe.getBoundingClientRect();
    const wall = globe.parentElement.getBoundingClientRect();
    const side = g.left - wall.left; // free space beside the globe's box
    const w = Math.max(150, Math.min(250, side + size * 0.2 - 28));
    const pop = pops[corner % 4];
    pop.classList.add('is-corner');
    pop.style.setProperty('--n', 0);
    const x = sx < 0 ? -side + w / 2 + 4 : size + side - w / 2 - 4;
    sendOut(pop, cell, x, size * (sy < 0 ? 0.17 : 0.8), w, now, { sx, sy, i: 0 });
    corner++;
    popUntil = now + 1500 + 2400; // the flight out, then the rest in the corner
    return;
  }
  if (pops.some((p) => p.fly && p.cell)) closePop(); // the window was narrowed: corner cards go home
  if (anyPop()) return void (now > popUntil && closePop());
  if (now < nextPop) return;
  // one photo, the one passing the centre (not up near the poles)
  const best = pick((off, up, cell) => labelled[cell.photo] && Math.abs(off) <= 7 && Math.abs(up) <= 40);
  if (!best) return;
  const pop = pops[0];
  pop.fly = null;
  pop.classList.remove('is-corner', 'is-rest');
  const w = Math.max(150, Math.min(320, size * 0.36));
  pop.style.width = `${w}px`;
  pop.hidden = false;
  const at = placeOf(best);
  // it grows from where the photo is, towards the centre, and stays inside the globe
  // (on a desktop it comes to rest exactly at the centre of the globe)
  const x = wideScreen.matches ? size / 2 : Math.max(size * 0.2, Math.min(size * 0.8, at.x + (size / 2 - at.x) * 0.5));
  const y = wideScreen.matches ? size / 2 : Math.max(size * 0.3, Math.min(size * 0.7, at.y + (size / 2 - at.y) * 0.5));
  sendOut(pop, best, x, y, w, now);
  popUntil = now + 3200; // a little longer than before: time to read the place or event name
  nextPop = now + 3200 + 650;
}
pops.forEach((pop) =>
  pop.addEventListener('click', () => {
    const tile = tiles[+pop.dataset.i];
    closePop();
    open(tile);
  })
);

// drag to spin (sideways) and to lean the globe (up and down); a small movement still counts as a tap
let start = null;
let moved = false;
let lastMove = null;
globe.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  start = { x: e.clientX, y: e.clientY, spin, tilt };
  lastMove = { x: e.clientX, t: performance.now() };
  moved = false;
  velocity = 0;
});
window.addEventListener('pointermove', (e) => {
  if (!start) return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  if (!moved && Math.hypot(dx, dy) < 7) return;
  if (!moved && e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx)) return (start = null); // a vertical swipe scrolls the page
  moved = true;
  dragging = true;
  closePop();
  globe.classList.add('is-drag');
  const perPx = 70 / (radius || 1); // dragging across the globe's width turns it a little over a third of the way round
  spin = start.spin + dx * perPx;
  // (left / right only: dragging up or down does not tip the globe)
  const now = performance.now();
  if (now - lastMove.t > 0) velocity = ((e.clientX - lastMove.x) * perPx * 1000) / Math.max(16, now - lastMove.t);
  lastMove = { x: e.clientX, t: now };
  paint();
});
// Phones: once a sideways drag is turning the globe, the page stays put for the rest of that touch (the finger always
// drifts up or down a little). A swipe that starts up / down still scrolls the page (touch-action: pan-y, and the
// smooth scroll leaves touches on the globe to the browser: data-lenis-prevent-touch).
globe.addEventListener('touchmove', (e) => {
  if (start && moved && e.cancelable) e.preventDefault();
}, { passive: false });
const drop = () => {
  if (!start) return;
  start = null;
  dragging = false;
  globe.classList.remove('is-drag');
  velocity = Math.max(-420, Math.min(420, velocity));
};
window.addEventListener('pointerup', drop);
window.addEventListener('pointercancel', drop);
// while a finger is turning the globe the page stays where it is, however the finger wanders up or down
globe.addEventListener('touchmove', (e) => moved && start && e.cancelable && e.preventDefault(), { passive: false });
// Scrolling with the cursor ON the globe: a sideways scroll spins it left / right; an up / down scroll scrolls the
// page as usual and tips the globe a little as it goes. Anywhere else on the page the globe is not touched.
let wheelAt = 0; // when the wheel last moved on the globe
let wheelSide = false; // and whether that swipe is a sideways one
let wheelOff = 0;
globe.addEventListener('wheel', (e) => {
  if (!box.hidden) return;
  // only when the cursor really is on the round globe, not in the empty corners of its box
  const g = globe.getBoundingClientRect();
  if (Math.hypot(e.clientX - (g.left + g.width / 2), e.clientY - (g.top + g.height / 2)) > g.width * 0.45) return;
  // one swipe is one thing: it is read as sideways or as up / down when it begins and stays that until the wheel has
  // been still for a moment, so a sideways swipe that wanders up or down turns the globe and never moves the page
  const nowT = performance.now();
  if (nowT - wheelAt > 180) wheelSide = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
  wheelAt = nowT;
  // the page's smooth scrolling (main.js) leaves the page alone while this is set
  globe.classList.toggle('is-wheel', wheelSide);
  clearTimeout(wheelOff);
  wheelOff = setTimeout(() => globe.classList.remove('is-wheel'), 180);
  if (wheelSide) {
    e.preventDefault();
    const d = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    spin -= d * 0.25;
    velocity = -d * 4;
    closePop();
    return paint();
  }
  // up / down: the page scrolls exactly as it does anywhere else (it is never held back), and the globe tips a
  // little with it
}, { passive: false });
// keyboard: arrow keys turn the globe when it (or a photo on it) has focus
globe.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (!box.hidden) return;
  e.preventDefault();
  velocity = e.key === 'ArrowLeft' ? -90 : 90;
});

if (calm || !('IntersectionObserver' in window)) globe.classList.add('is-in');
else {
  const io = new IntersectionObserver(([e]) => e.isIntersecting && (globe.classList.add('is-in'), io.disconnect()), { threshold: 0.15 });
  io.observe(globe);
  new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(globe); // no turning while it is off screen
}

/* photo viewer */
let at = 0;
let opener = null;
function show(i) {
  const list = visible();
  at = (i + list.length) % list.length;
  const img = $('img', list[at]);
  $('#glBoxImg').src = img.dataset.full || img.currentSrc || img.src;
  $('#glBoxImg').alt = img.alt;
  $('#glBoxCap').textContent = `${img.alt} · ${at + 1} / ${list.length}`;
  setTag($('#glBoxTag'), img);
}
function open(tile) {
  closePop();
  opener = $('.gl-open', tile);
  show(visible().indexOf(tile));
  box.hidden = false;
  document.documentElement.classList.add('gl-lock');
  lenis?.stop();
  $('#glClose').focus();
}
function close() {
  box.hidden = true;
  document.documentElement.classList.remove('gl-lock');
  lenis?.start();
  opener?.focus();
}
// one listener for the photos and their moving copies
globe.addEventListener('click', (e) => {
  // tapping a photo does nothing: the globe is only for looking at and spinning
});
$('#glClose').addEventListener('click', close);
$('#glPrev').addEventListener('click', () => show(at - 1));
$('#glNext').addEventListener('click', () => show(at + 1));
box.addEventListener('click', (e) => e.target === box && close());
document.addEventListener('keydown', (e) => {
  if (box.hidden) return;
  if (e.key === 'Escape') close();
  if (e.key === 'ArrowLeft') show(at - 1);
  if (e.key === 'ArrowRight') show(at + 1);
});
// swipe on phones
let x0 = null;
box.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
box.addEventListener('touchend', (e) => {
  if (x0 == null) return;
  const dx = e.changedTouches[0].clientX - x0;
  if (Math.abs(dx) > 45) show(at + (dx < 0 ? 1 : -1));
  x0 = null;
});

/* footer */
$('#year').textContent = new Date().getFullYear();
$('#toTop')?.addEventListener('click', () => (lenis ? lenis.scrollTo(0, linkGlide(window.scrollY)) : scrollTo({ top: 0 })));
