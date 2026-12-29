// The evolution: X3 Card → Yaticorp X3 Kit (home page, third section; markup in index.html, styles in evolve.css).
//
// The section is one screen. Once it is on screen the story plays by itself, from a clock that runs only while
// the section is in view (so it waits for a visitor who scrolls away, and goes on when they come back):
//   scene 1  the original X3 Card, alone in a spotlight, only as long as it takes to move to the middle and light up
//            (its heading and four points are hidden on screen; screen readers still have them)
//   scene 2  the card's edges glow, cracks of light spread over it, and it breaks — from its right
//            edge to its left — into hundreds of small pieces that fly out, turn in space and fade, until the
//            screen is clear
//   the kit  a golden light, and hundreds of small pieces fly in and build the kit box in the middle of the view;
//            its lid lifts, and the Global X3 Card, the X3 Passport and the X3 Badge come out one after another and
//            sit above it; the kit is introduced in words; then the three go back in and the kit goes to scene 4
//   scene 4  the open kit stays in the middle and its 15 features appear around it one by one, each tied to it by a
//            line of light (a ring on wide screens; on phones a board of pictures with the newest one named)
//   scene 5  the five kinds of people X3 is for
//   scene 6  the Government Certificate, uncovered by a sweep of light
//   final    the golden card again with eight pictures circling it, what Yaticorp X3 is, the tagline, the logo and
//            the link on to the pricing card
// The card is a real <img>. For scene 2 it is cut into pieces once (a triangle mesh, each piece kept as a small
// picture on one hidden sheet) and the pieces are drawn on a canvas over the pinned view; nothing is a video.

const sec = document.querySelector('#evolution');
if (sec) start(sec);

function start(sec) {
  const stage = sec.querySelector('.ev-stage');
  const head = sec.querySelector('.ev-head');
  const progressCount = sec.querySelector('#evProgressCount');
  const progressLabel = sec.querySelector('#evProgressLabel');
  const progressSegments = [...sec.querySelectorAll('.ev-progress-track i')];
  const slot = sec.querySelector('.ev-slot');
  const card = sec.querySelector('#evCard');
  const img = sec.querySelector('#evCardImg');
  const floor = sec.querySelector('.ev-floor');
  const feats = [...sec.querySelectorAll('.ev-feat')];
  const canvas = sec.querySelector('#evFx');
  const ctx = canvas.getContext('2d');
  if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // the plain section stays; its pictures of the kit are fetched straight away, not when they come near
    sec.querySelectorAll('.ev-kit img, #evGold img').forEach((el) => (el.loading = 'eager'));
    sec.classList.add('ev-plain');
    return void (sec.style.minHeight = '0');
  }
  sec.classList.add('ev-live');

  const s1 = sec.querySelector('.ev-s1');
  const s3 = sec.querySelector('.ev-s3');
  const s4 = sec.querySelector('.ev-s4');
  const s5 = sec.querySelector('.ev-s5');
  const s6 = sec.querySelector('.ev-s6');
  const goldLight = sec.querySelector('.ev-gold-light');
  const goldSlot = sec.querySelector('#evGoldSlot');
  const gold = sec.querySelector('#evGold');
  const heroPh = sec.querySelector('.ev-hero-ph');
  const ecoPh = sec.querySelector('.ev-eco-ph');
  const nodes = [...sec.querySelectorAll('.ev-node')];
  const cap = sec.querySelector('.ev-cap');
  const h5 = s5.querySelector('.ev-h');
  const audView = s5.querySelector('.ev-aud-view');
  const audList = s5.querySelector('.ev-auds');
  const auds = [...s5.querySelectorAll('.ev-aud')];
  const dots = [...s5.querySelectorAll('.ev-dots i')];
  const h6 = s6.querySelector('.ev-h');
  const lede6 = s6.querySelector('.ev-cert-lede');
  const cert = s6.querySelector('#evCert');
  const msg6 = s6.querySelector('.ev-cert-msg');
  const s7 = sec.querySelector('.ev-s7');
  const finPh = s7.querySelector('.ev-fin-ph');
  const orbs = [...s7.querySelectorAll('.ev-orb')];
  const finB = ['.ev-tag', '.ev-fin-logo', '.ev-cta'].map((q) => s7.querySelector(q));
  const ecoH = sec.querySelector('.ev-eco-h');
  const kitEl = sec.querySelector('#evKit');
  const kitBox = kitEl.querySelector('.ev-kit-box');
  const kitGaps = [...kitEl.querySelectorAll('.ev-kit-gap')];
  const kitClosed = kitEl.querySelector('.ev-kit-closed');
  const kitLid = kitEl.querySelector('.ev-kit-lid');
  const kitLidOut = kitEl.querySelector('.ev-kit-lid-out');
  const kitPass = kitEl.querySelector('.ev-kit-pass');
  const kitBadge = kitEl.querySelector('.ev-kit-badge');
  const kitCopy = kitEl.querySelector('.ev-kit-copy');
  const kitPages = [...kitEl.querySelectorAll('.ev-kit-pg')]; // the introduction, a page at a time
  const kitParts = [...kitEl.querySelectorAll('.ev-kit-parts li')];
  const kitPics = [gold.querySelector('img'), kitPass.querySelector('img'), kitBadge.querySelector('img')]; // card, passport, badge
  // write a style only when its value changes
  const put = (el, prop, v) => {
    const seen = el._ev || (el._ev = {});
    if (seen[prop] === v) return;
    seen[prop] = v;
    if (prop[0] === '-') el.style.setProperty(prop, v);
    else el.style[prop] = v;
  };
  const show = (el, on) => put(el, 'visibility', on ? 'visible' : 'hidden');

  // ---- the story's clock ----
  // `t` is the time everything below is written in. It does not run evenly: SPEED says how much of it passes in a
  // second, stretch by stretch, so there is time to read what each scene shows. The kit has a clock of its own,
  // `k`, in seconds: `t` waits at KIT_AT while the kit is built, boxed, opened and introduced, and goes on from
  // KIT_END with the golden card in its place among the features.
  const TOTAL = 14.6;
  const KIT_AT = 3.88;
  const KIT_FROM = 2.75; // the kit's clock starts here, while the last pieces of the old card are still in the air
  const KIT_LEAD = (KIT_AT - KIT_FROM) / 0.5; // seconds of the kit's clock that pass before t reaches KIT_AT (at SPEED's 0.5 a second)
  const KIT = 26.0; // seconds
  const KIT_END = 6.7;
  const REST = KIT - KIT_LEAD; // the kit's seconds while t waits
  const END = KIT_AT + REST + (TOTAL - KIT_END); // the length of the whole story, on the clock `m` that frame() keeps
  const SPEED = [[1.05, 1.1], [KIT_FROM, 0.85], [KIT_AT, 0.5], [6.7, 0.4], [8.6, 0.3], [9.3, 0.36], [10.5, 0.13], [11.0, 0.4], [12.0, 0.22], [13.5, 0.3], [TOTAL, 0.42]]; // [until t, t per second]
  const HOLD = 6; // seconds the last view stays before the story starts again
  // on the kit's clock:
  const BUILT = 2.6; // the last piece of the box is in place by now
  const OPEN = [6.0, 7.0]; // the kit opens after its parts have come together
  const OUT_AT = [1e9, 1e9, 1e9]; // the three things stay in the box
  const OUT_DUR = 0.95;
  const SHIFT = [2.9, 3.8]; // the closed box, just built, goes to its place beside the words
  const HEAD_AT = 3.3; // the kit's name
  const SAY_AT = 4.1; // the words under it
  const PART_AT = [4.9, 5.3, 5.7]; // the three things are named
  const PAGE = [[3.3, 7.4], [7.4, 13.4], [13.4, 20.4], [20.4, 25.5]]; // when each page of the introduction is up
  const BACK = [25.0, 25.9]; // the three go back into the box; the words go
  const TO_RING = [24.6, 25.0]; // the open kit moves to the middle of its 15-feature scene
  // the lid's hinge, in the picture of the open box (900 x 960): along H; the lid reaches LID_OPEN from it when open
  // and LID_SHUT when it lies on the box; LID_UP is the way straight up out of the box. LID_ANGLE: how far it opens.
  const HINGE = [472.5, 225.6];
  const LID_OPEN = [58.5, -379];
  const LID_SHUT = [-265, 235];
  const LID_ANGLE = 105;
  const LID_UP = [0, 1].map((i) => (LID_OPEN[i] - LID_SHUT[i] * Math.cos((LID_ANGLE * Math.PI) / 180)) / Math.sin((LID_ANGLE * Math.PI) / 180));
  const exitBand = sec.querySelector('.ev-exit');
  const CLEAR = 3.85; // the old card is gone by now
  const LIGHT = [3.7, 4.1]; // the golden light comes up
  const RISE = [3.9, 4.7]; // the golden card comes forward
  const MOVE = [6.3, 6.7]; // the card takes its place among the features
  const NODE_AT = 6.7; // the first feature; the others follow NODE_GAP apart
  const NODE_GAP = 0.12;
  const NODE_DUR = 0.16;
  const OUT4 = [8.85, 9.1];
  const AUD_AT = 9.3;
  const OUT5 = [10.5, 10.75];
  const CERT = [11.0, 11.5]; // the light passes over the certificate
  const OUT6 = [12.0, 12.25];
  const FIN = 12.2; // the golden card comes back
  const SWAP = [13.5, 13.75]; // the statement gives way to the tagline, the logo and the link
  const RING = matchMedia('(min-width: 1100px) and (min-height: 640px)'); // features on a ring (evolve.css)
  const NARROW = matchMedia('(max-width: 899.98px)'); // scene 5 one at a time (evolve.css)
  const FEAT_AT = [0.03, 0.1, 0.17, 0.24]; // when each of the four points appears (all four are in within about a second)
  const FEAT_DUR = 0.14;
  const EXIT = [1.05, 1.35]; // text and points leave; the card stops floating, moves to the middle and grows
  const GLOW = [1.35, 1.8]; // its edges light up
  const BREAK = 1.85; // the first piece comes off
  const SWEEP = 0.8; // the break crosses the card in this long
  const LEAD = 0.4; // a piece's outline lights up (a crack) this long before it comes off
  const GROW = 1.08; // the card's size while it breaks

  const PHONE = matchMedia('(max-width: 699.98px)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => {
    const x = clamp((v - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  // the same "random" numbers every time, so the break looks the same every time it plays
  const seeded = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };

  // ---- sizes ----
  let dpr = 1;
  let cw = 0; // canvas size, in its own pixels
  let ch = 0;
  let cardX = 0; // the card's centre on the canvas while it breaks
  let cardY = 0;
  let lift = 0; // how far the card moves (CSS px) from its place in the layout to the middle of the view
  let W = 0; // the breaking card's size on the canvas
  let H = 0;
  let hero = { x: 0, y: 0, w: 1, h: 1 }; // the golden card's place in scene 3, and in scene 4 (CSS px in the view)
  let eco = { x: 0, y: 0, w: 1, h: 1 };
  let fin = { x: 0, y: 0, w: 1, h: 1 }; // and in the final scene
  let spots = []; // the middle of each feature's picture
  let kit = null; // the kit scene: the box's place, where each of its three things lies and sits, and the pieces the box is built of
  let built = null; // { key, pieces, dust, sheet, sheetBack, whole, intact, ictx, broken, count }

  function measure() {
    const s = stage.getBoundingClientRect();
    const c = slot.getBoundingClientRect();
    if (!s.width || !c.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, PHONE.matches ? 1 : 1.5); // phones repaint at native CSS resolution
    const w = Math.round(s.width * dpr);
    const h = Math.round(s.height * dpr);
    if (w !== cw || h !== ch) {
      canvas.width = cw = w;
      canvas.height = ch = h;
    }
    const midY = (c.top + c.height / 2 - s.top);
    // in the middle of the view, a little below it on desktop where the header covers the top
    const targetY = s.height / 2 + (PHONE.matches ? 10 : 6);
    lift = targetY - midY;
    cardX = Math.round((c.left + c.width / 2 - s.left) * dpr);
    cardY = Math.round(targetY * dpr);
    W = Math.round(c.width * GROW * dpr);
    H = Math.round(c.height * GROW * dpr);
    if (built && built.key !== `${W}x${H}`) build();

    // scenes 3 and 4
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, w: r.width, h: r.height };
    };
    hero = rel(heroPh);
    goldSlot.style.width = `${hero.w}px`;
    goldSlot.style.height = `${hero.h}px`;
    const box = s4.getBoundingClientRect();
    if (RING.matches) {
      // 15 features on an oval around the card, the first at the top, going round clockwise
      const rx = Math.min(box.width / 2 - 254, 540);
      const DOWN = 30; // the ring sits a little lower: its heading is above it (evolve.css moves the kit's place the same)
      const ry = box.height / 2 - 118 - DOWN;
      s4.style.setProperty('--tw', `${clamp(rx * 0.407 - 12, 120, 180).toFixed(0)}px`);
      nodes.forEach((n, i) => {
        const a = ((-90 + (i * 360) / nodes.length) * Math.PI) / 180;
        n.style.left = `${(box.width / 2 + Math.cos(a) * rx).toFixed(1)}px`;
        n.style.top = `${(box.height / 2 + DOWN + Math.sin(a) * ry).toFixed(1)}px`;
        const side = Math.cos(a) > 0.5 ? 'is-r' : Math.cos(a) < -0.5 ? 'is-l' : Math.sin(a) < 0 ? 'is-t' : 'is-b';
        n.classList.remove('is-r', 'is-l', 'is-t', 'is-b');
        n.classList.add(side);
        n.classList.toggle('is-low', side !== 'is-t' && side !== 'is-b' && Math.sin(a) > 0.45); // its words sit a little lower, clear of the picture above
        n.classList.toggle('is-high', side !== 'is-t' && side !== 'is-b' && Math.sin(a) < -0.45);
      });
    } else {
      // phones and small screens: the same idea, upright. The heading on top, the name of the newest feature at the
      // bottom, and between them the kit with the 15 pictures on an oval round it (evenly spaced along the oval).
      const T = clamp(box.width * 0.15, 42, 70); // a picture's size
      const from = ecoH.offsetHeight + 12;
      const to = box.height - cap.offsetHeight - 10;
      const rx = Math.min(box.width / 2 - T / 2 - 2, 300);
      const ry = clamp((to - from) / 2 - T / 2, 60, rx * 1.7);
      const cy = (from + to) / 2;
      s4.style.setProperty('--rt', `${T.toFixed(1)}px`);
      s4.style.setProperty('--rcy', `${cy.toFixed(1)}px`);
      s4.style.setProperty('--rw', `${Math.max(90, Math.min(2 * rx - T - 16, (2 * ry - T - 16) * 1.05) * 1.02).toFixed(1)}px`);
      // angles that share the oval's length out equally
      const STEPS = 720;
      const len = [0];
      for (let j = 1; j <= STEPS; j++) {
        const a = (j / STEPS) * 2 * Math.PI;
        len.push(len[j - 1] + Math.hypot(rx * Math.cos(a), ry * Math.sin(a))); // a is counted from the top of the oval
      }
      let j = 0;
      nodes.forEach((n, i) => {
        const want = (i / nodes.length) * len[STEPS];
        while (j < STEPS && len[j + 1] < want) j++;
        const a = -Math.PI / 2 + ((j + (want - len[j]) / Math.max(1e-6, len[j + 1] - len[j])) / STEPS) * 2 * Math.PI;
        n.style.left = `${(box.width / 2 + Math.cos(a) * rx).toFixed(1)}px`;
        n.style.top = `${(cy + Math.sin(a) * ry).toFixed(1)}px`;
        n.classList.remove('is-r', 'is-l', 'is-t', 'is-b', 'is-low', 'is-high');
      });
    }
    // the kit scene: the box is built and opened in the middle of the view (kit.home), then it makes room for the
    // words: beside them, or under them on a narrow screen (kit.say). Its three things stay inside it.
    const RATIO = 960 / 900; // the picture of the open box
    const cs = getComputedStyle(stage);
    const top = parseFloat(cs.paddingTop) || 0;
    const room = s.height - (parseFloat(cs.paddingBottom) || 0) - top;
    let oh = Math.min(room * 0.9, s.width * 0.84 * RATIO, 620);
    let ow = oh / RATIO;
    const home = { cx: s.width / 2, cy: top + room / 2, s: 1 };
    const bx = home.cx - ow / 2;
    const by = home.cy - oh / 2;
    const say = { cx: s.width * 0.29, cy: home.cy, s: Math.min(1, (s.width * 0.46) / ow) }; // beside the words
    if (s.width < 900) {
      const from = kitCopy.offsetTop + kitCopy.offsetHeight + 6; // under the words
      const left = Math.max(120, Math.max(top + room, s.height - 56) - from); // down to just above the chat button
      Object.assign(say, { cx: s.width / 2, cy: from + left / 2, s: clamp(left / oh, 0.3, 1) });
    }
    // where each lies in the picture of the open box (its middle, how long its long side is, how it is turned)
    const LIE = [[0.268, 0.567, 0.25, -56], [0.448, 0.637, 0.33, 38], [0.58, 0.742, 0.108, 31.5]];
    const cardW = clamp(ow * 0.5, 120, 250);
    const sizes = [[cardW, (cardW * 745) / 1200], [cardW * 0.52, cardW * 0.52 * (502 / 360)], [cardW * 0.42, cardW * 0.42]];
    const key = `${Math.round(ow)}/${Math.round(s.width)}x${Math.round(s.height)}`;
    const old = kit;
    kit = {
      key, w: ow, h: oh, home, say,
      box: { x: home.cx, y: home.cy }, // the middle of the picture of the open box
      shut: { x: bx + ow * 0.42, y: by + oh * 0.685, w: ow * 0.86, h: (ow * 0.86 * 769) / 1000 }, // the picture of the closed box in it
      rise: { x: ow * 0.08, y: -oh * 0.185 }, // while it is closed the whole is moved by this, so the closed box is in the middle
      items: sizes.map(([w, h], i) => ({ w, h, x: bx + ow * LIE[i][0], y: by + oh * LIE[i][1], tilt: LIE[i][3], x0: bx + ow * LIE[i][0], y0: by + oh * LIE[i][1], s0: (ow * LIE[i][2]) / Math.max(w, h), rz: LIE[i][3] })),
      pieces: old?.key === key ? old.pieces : null,
      glitter: old?.key === key ? old.glitter : null,
    };
    kitBox.style.width = `${ow.toFixed(1)}px`;
    [kitPass, kitBadge].forEach((el, i) => ((el.style.width = `${sizes[i + 1][0].toFixed(1)}px`), (el.style.height = `${sizes[i + 1][1].toFixed(1)}px`)));
    eco = rel(ecoPh);
    fin = rel(finPh);
    spots = nodes.map((n) => {
      const th = n.querySelector('.ev-thumb');
      return { ...rel(th), rad: th.offsetWidth / 2 };
    });
  }

  // ---- the pieces the kit box is built of ----
  // The picture of the closed box is cut into a grid of small tiles. A tile starts far out as a speck of light, flies
  // in on a curve, turning, and becomes its part of the picture as it lands. Loose specks of light travel with them.
  function pieces() {
    if (!kitClosed.complete || !kitClosed.naturalWidth) return;
    const rand = seeded(909);
    const far = Math.hypot(stage.offsetWidth, stage.offsetHeight);
    const [cols, rows] = PHONE.matches ? [13, 10] : [20, 15];
    const COLOURS = ['#ffcf66', '#ffe9b0', '#ffffff', '#ffd27a', '#9cc9ff', '#f5b93a'];
    const fly = () => {
      const a = rand() * 6.283;
      const d = far * (0.2 + rand() * 0.38);
      return { sx: Math.cos(a) * d, sy: Math.sin(a) * d * 0.8, spin: (rand() - 0.5) * 8, z: 0.35 + rand() * 1.7, bend: (rand() - 0.5) * far * 0.16, col: COLOURS[Math.floor(rand() * COLOURS.length)], tri: rand() < 0.4 };
    };
    // only the tiles the box is in (the picture's corners are empty)
    const tiny = sheetOf(cols, rows);
    const tctx = tiny.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(kitClosed, 0, 0, cols, rows);
    const solid = tctx.getImageData(0, 0, cols, rows).data;
    const b = kit.shut;
    kit.pieces = [];
    for (let j = 0; j < rows; j++) {
      for (let c = 0; c < cols; c++) {
        if (solid[(j * cols + c) * 4 + 3] < 40) continue;
        kit.pieces.push({
          lx: ((c + 0.5) / cols - 0.5) * b.w, ly: ((j + 0.5) / rows - 0.5) * b.h, w: b.w / cols, h: b.h / rows,
          u: c / cols, v: j / rows, uw: 1 / cols, vh: 1 / rows,
          at: 0.1 + (1 - j / rows) * 0.75 + rand() * 0.6, dur: 0.8 + rand() * 0.35, ...fly(), // from the ground up
        });
      }
    }
    kit.glitter = Array.from({ length: PHONE.matches ? 70 : 150 }, () => ({
      tx: (rand() - 0.5) * 1.3, ty: (rand() - 0.5) * 1.1, at: rand() * 2.0, dur: 1 + rand() * 0.7, size: 1.2 + rand() * rand() * 3.4, ph: rand() * 6.283, ...fly(),
    }));
  }

  // the box being built, on the canvas (k = the kit's clock)
  function assemble(time) {
    const gone = smooth(BUILT, BUILT + 0.3, k); // the real box takes over from the pieces
    if (!kit || gone >= 1) return;
    if (!kit.pieces) pieces();
    if (!kit.pieces) return;
    const b = { ...kit.shut, x: kit.shut.x + kit.rise.x, y: kit.shut.y + kit.rise.y };
    const state = (p, tx, ty) => {
      const u = clamp((k - p.at) / p.dur);
      const e = 1 - Math.pow(1 - u, 3);
      const len = Math.hypot(p.sx, p.sy) || 1;
      const bend = Math.sin(Math.PI * e) * p.bend * (1 - e);
      return { u, e, x: tx + p.sx * (1 - e) - (p.sy / len) * bend, y: ty + p.sy * (1 - e) + (p.sx / len) * bend };
    };
    const place = kit.pieces.map((p) => {
      const st = state(p, b.x + p.lx, b.y + p.ly);
      st.a = p.spin * (1 - st.e);
      st.s = p.z + (1 - p.z) * st.e;
      return st;
    });
    // the pictures of the pieces
    ctx.globalCompositeOperation = 'source-over';
    const nw = kitClosed.naturalWidth;
    const nh = kitClosed.naturalHeight;
    kit.pieces.forEach((p, n) => {
      const st = place[n];
      const show = smooth(0.5, 0.92, st.e) * (1 - gone);
      if (show <= 0.01) return;
      const c = Math.cos(st.a) * st.s * dpr;
      const sn = Math.sin(st.a) * st.s * dpr;
      ctx.setTransform(c, sn, -sn, c, st.x * dpr, st.y * dpr);
      ctx.globalAlpha = show;
      ctx.drawImage(kitClosed, p.u * nw, p.v * nh, p.uw * nw, p.vh * nh, -p.w / 2, -p.h / 2, p.w + 0.6, p.h + 0.6);
    });
    // the specks of light they start as, a flash as each lands, and the loose specks
    ctx.globalCompositeOperation = 'lighter';
    const speck = (p, st, size, alpha) => {
      if (alpha <= 0.01) return;
      const c = Math.cos(st.a) * dpr;
      const sn = Math.sin(st.a) * dpr;
      ctx.setTransform(c, sn, -sn, c, st.x * dpr, st.y * dpr);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.col;
      if (p.tri) {
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.9, size * 0.7);
        ctx.lineTo(-size * 0.9, size * 0.7);
        ctx.closePath();
        ctx.fill();
      } else ctx.fillRect(-size / 2, -size / 2, size, size);
    };
    kit.pieces.forEach((p, n) => {
      const st = place[n];
      speck(p, st, clamp(p.w * 0.34, 2, 6) * (0.6 + 0.4 * p.z), smooth(p.at - 0.45, p.at, k) * (1 - smooth(0.6, 0.95, st.e)) * (0.7 + 0.3 * Math.sin(time * 7 + p.spin)));
      const landed = (k - p.at - p.dur) / 0.3;
      if (landed > 0 && landed < 1) {
        ctx.globalAlpha = 0.3 * (1 - landed) * (1 - gone);
        ctx.fillStyle = '#fff3c8';
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
    });
    for (const p of kit.glitter) {
      const st = state(p, b.x + p.tx * b.w, b.y + p.ty * b.h);
      st.a = p.spin * (1 - st.e) + time * 0.6;
      speck(p, st, p.size, smooth(p.at - 0.3, p.at + 0.1, k) * (1 - smooth(0.7, 1, st.u)) * (0.55 + 0.45 * Math.sin(time * 6 + p.ph)));
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // where the kit is, as one thing: at home in the middle, beside (or under) the words, or among the features.
  // { cx, cy, s }: the middle of the view's picture of the kit goes to (cx, cy), drawn s times its size
  function frameOf() {
    const ring = { s: ((RING.matches ? 2.05 : 1.5) * eco.h) / kit.h };
    ring.cx = eco.x - (kit.box.x - kit.home.cx) * ring.s;
    ring.cy = eco.y - (kit.box.y + kit.h * 0.04 - kit.home.cy) * ring.s;
    const shut = 1 - smooth(OPEN[0] + 0.25, OPEN[1], k); // closed: its middle is the view's; open: the open box's is
    const a = smooth(SHIFT[0], SHIFT[1], k);
    const b = smooth(TO_RING[0], TO_RING[1], k);
    const mix = (q) => (kit.home[q] + (kit.say[q] - kit.home[q]) * a) * (1 - b) + ring[q] * b;
    const f = { cx: mix('cx') + kit.rise.x * shut, cy: mix('cy') + kit.rise.y * shut, s: mix('s') };
    f.at = (x, y) => [f.cx + (x - kit.home.cx) * f.s, f.cy + (y - kit.home.cy) * f.s];
    return f;
  }

  // ---- cutting the card into pieces ----
  function mesh(rand) {
    const cols = PHONE.matches ? 7 : 13;
    const rows = PHONE.matches ? 5 : 8;
    const pts = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const jx = i > 0 && i < cols ? (rand() - 0.5) * 0.78 : 0;
        const jy = j > 0 && j < rows ? (rand() - 0.5) * 0.78 : 0;
        pts.push([((i + jx) * W) / cols, ((j + jy) * H) / rows]);
      }
    }
    const out = [];
    const SPLIT = PHONE.matches ? [0.28, 0.08, 0] : [0.62, 0.36, 0.2]; // fewer fragments on phones
    const cut = (a, b, c, depth) => {
      if (depth >= SPLIT.length || rand() > SPLIT[depth]) return out.push([a, b, c]);
      if (rand() < 0.24) {
        // three pieces around a point inside
        let u = 0.25 + rand() * 0.3;
        let v = 0.25 + rand() * 0.3;
        const m = [a[0] * (1 - u - v) + b[0] * u + c[0] * v, a[1] * (1 - u - v) + b[1] * u + c[1] * v];
        cut(a, b, m, depth + 1);
        cut(b, c, m, depth + 1);
        cut(c, a, m, depth + 1);
        return;
      }
      // two pieces: across the longest side
      const d = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      let [p, q, r] = [a, b, c];
      if (d(b, c) > d(p, q)) [p, q, r] = [b, c, a];
      if (d(c, a) > d(p, q)) [p, q, r] = [c, a, b];
      const f = 0.34 + rand() * 0.32;
      const m = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      cut(p, m, r, depth + 1);
      cut(m, q, r, depth + 1);
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = pts[j * (cols + 1) + i];
        const b = pts[j * (cols + 1) + i + 1];
        const c = pts[(j + 1) * (cols + 1) + i + 1];
        const d = pts[(j + 1) * (cols + 1) + i];
        if (rand() < 0.5) cut(a, b, c, 0), cut(a, c, d, 0);
        else cut(a, b, d, 0), cut(b, c, d, 0);
      }
    }
    return out;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  const sheetOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  function build() {
    if (!W || !H || !img.complete || !img.naturalWidth) return;
    const rand = seeded(20260);
    // the whole card at the size it breaks at, with its round corners
    const whole = sheetOf(W, H);
    const wctx = whole.getContext('2d');
    roundRect(wctx, 0, 0, W, H, W * 0.042);
    wctx.clip();
    wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(img, 0, 0, W, H);

    const far = Math.hypot(cw, ch); // how far a piece can fly, from the size of the view
    const GROWN = 0.7 * dpr; // each piece is this much bigger than its cut, so no hairlines show between pieces
    const pieces = mesh(rand).map((tri) => {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
      const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const area = Math.abs((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1])) / 2;
      const small = clamp(1 - Math.sqrt(area) / (W * 0.07)); // 1 = a tiny piece, 0 = a big one
      const pts = tri.map(([x, y]) => {
        const l = Math.hypot(x - cx, y - cy) || 1;
        return [x + ((x - cx) / l) * GROWN, y + ((y - cy) / l) * GROWN];
      });
      const nx = cx / W - 0.5;
      const ny = cy / H - 0.5;
      // the break runs from the right edge to the left, a little ragged
      const order = clamp((0.5 - nx) * 0.86 + rand() * 0.22 + Math.abs(ny) * 0.1 - 0.02);
      // out from the card's middle, carried to the right and up, each piece with its own turn
      const out = Math.atan2(ny * H, nx * W);
      const turn = (rand() - 0.5) * 1.5;
      let dx = Math.cos(out) * 0.5 + 0.44 + Math.cos(out + turn) * 0.42;
      let dy = Math.sin(out) * 0.5 - 0.16 + Math.sin(out + turn) * 0.42;
      const dl = Math.hypot(dx, dy) || 1;
      const dist = far * (0.16 + Math.pow(rand(), 1.3) * 0.5) * (1 + small * 0.3);
      const x0 = Math.max(0, Math.floor(Math.min(pts[0][0], pts[1][0], pts[2][0])) - 1);
      const y0 = Math.max(0, Math.floor(Math.min(pts[0][1], pts[1][1], pts[2][1])) - 1);
      const x1 = Math.min(W, Math.ceil(Math.max(pts[0][0], pts[1][0], pts[2][0])) + 1);
      const y1 = Math.min(H, Math.ceil(Math.max(pts[0][1], pts[1][1], pts[2][1])) + 1);
      return {
        tri, pts, cx, cy,
        bx: x0, by: y0, bw: x1 - x0, bh: y1 - y0, ax: 0, ay: 0,
        at: BREAK + order * SWEEP,
        life: 0.82 + rand() * 0.34 - small * 0.12,
        dx: (dx / dl) * dist,
        dy: (dy / dl) * dist,
        rz: (rand() - 0.5) * (3 + rand() * 6),
        fx: (rand() - 0.5) * (4 + rand() * 10),
        fy: (rand() - 0.5) * (4 + rand() * 10),
        tw: (rand() - 0.5) * 1.4,
        z: rand() * 1.25 - 0.42,
        sway: (6 + rand() * 16) * dpr,
        fade: 0.56 - small * 0.3, // small pieces start fading sooner
        ph: rand() * 6.283,
      };
    });
    pieces.sort((a, b) => a.z - b.z); // far pieces first, near ones over them

    // every piece's picture on one sheet (rows of pieces, tallest first)
    const SHEET_W = Math.min(2048, Math.max(512, W * 2));
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (const p of [...pieces].sort((a, b) => b.bh - a.bh)) {
      if (x + p.bw > SHEET_W) (x = 0), (y += rowH + 1), (rowH = 0);
      p.ax = x;
      p.ay = y;
      x += p.bw + 1;
      rowH = Math.max(rowH, p.bh);
    }
    const sheet = sheetOf(SHEET_W, y + rowH + 1);
    const sctx = sheet.getContext('2d');
    for (const p of pieces) {
      sctx.save();
      sctx.beginPath();
      p.pts.forEach(([px, py], i) => sctx[i ? 'lineTo' : 'moveTo'](px - p.bx + p.ax, py - p.by + p.ay));
      sctx.closePath();
      sctx.clip();
      sctx.drawImage(whole, p.bx, p.by, p.bw, p.bh, p.ax, p.ay, p.bw, p.bh);
      sctx.restore();
    }
    // the back of every piece: the same shapes in the card's dark navy
    const sheetBack = sheetOf(sheet.width, sheet.height);
    const bctx = sheetBack.getContext('2d');
    bctx.drawImage(sheet, 0, 0);
    bctx.globalCompositeOperation = 'source-atop';
    const back = bctx.createLinearGradient(0, 0, sheet.width, sheet.height);
    back.addColorStop(0, 'rgba(10, 22, 58, 0.9)');
    back.addColorStop(0.5, 'rgba(4, 9, 26, 0.93)');
    back.addColorStop(1, 'rgba(16, 34, 84, 0.88)');
    bctx.fillStyle = back;
    bctx.fillRect(0, 0, sheet.width, sheet.height);

    // sparks of light: some lift off the card's edges before it breaks, the rest follow the break
    const dust = [];
    const DUST = PHONE.matches ? 110 : 260;
    for (let i = 0; i < DUST; i++) {
      const early = i < DUST * 0.22;
      let px = rand() * W;
      let py = rand() * H;
      if (early) {
        if (rand() < 0.5) py = rand() < 0.5 ? 0 : H;
        else px = rand() < 0.5 ? 0 : W;
      }
      const a = Math.atan2(py - H / 2, px - W / 2) + (rand() - 0.5) * 1.2;
      const reach = far * (early ? 0.05 + rand() * 0.07 : 0.2 + rand() * 0.55);
      dust.push({
        x: px, y: py,
        at: early ? GLOW[0] + 0.1 + rand() * (BREAK - GLOW[0]) : BREAK + clamp(1 - px / W + (rand() - 0.5) * 0.2) * SWEEP + rand() * 0.15,
        life: early ? 0.5 + rand() * 0.4 : 0.6 + rand() * 0.7,
        dx: (Math.cos(a) * 0.6 + (early ? 0 : 0.5)) * reach,
        dy: (Math.sin(a) * 0.6 - (early ? 0.25 : 0.2)) * reach,
        size: (0.8 + rand() * rand() * 2.6) * dpr,
        ph: rand() * 6.283,
        warm: rand() < 0.18,
      });
    }

    const intact = sheetOf(W, H);
    built = { key: `${W}x${H}`, pieces, dust, sheet, sheetBack, whole, intact, ictx: intact.getContext('2d'), broken: new Uint8Array(pieces.length), count: 0, redo: true };
  }

  // sparks of gold thrown out as the golden card arrives
  const burst = Array.from({ length: PHONE.matches ? 70 : 150 }, (_, i) => {
    const r = seeded(4100 + i * 7);
    return { a: r() * 6.283, d: 0.08 + Math.pow(r(), 1.4) * 0.42, at: RISE[0] + 0.05 + r() * 0.7, life: 0.7 + r() * 0.8, s: 0.8 + r() * r() * 2.8, ph: r() * 6.283 };
  });

  // dust in the air, all through the section
  const air = Array.from({ length: PHONE.matches ? 22 : 44 }, (_, i) => {
    const r = seeded(77 + i * 13);
    return { x: r(), y: r(), v: 0.006 + r() * 0.016, s: 0.6 + r() * 1.5, a: 0.07 + r() * 0.2, ph: r() * 6.283 };
  });

  // ---- one frame ----
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let hiddenImg = false;

  // The story starts by itself as soon as the section is on screen, and starts in the break itself: the card (alone:
  // its heading and four points are hidden, evolve.css; and it is not shown at all before this script runs) is
  // already in the middle, its edges light up, cracks run over it at once and the first piece comes off about 0.4s
  // after the section arrives. Nothing waits for a scroll or a click; the page scrolls as usual while the story
  // plays. The only wait is for the card's picture: until its pieces are cut (build(), as soon as the picture has
  // loaded) the story holds at START, for READY_WAIT seconds at most.
  const START = GLOW[0] - 0.05;
  const READY_WAIT = 2.5;
  let waited = 0;
  let m = START; // how far the story has played: t up to KIT_AT, then the rest of the kit's seconds, then t again
  let last = 0;
  let again = false; // it has played through at least once
  const FAST = 1.6; // the whole story, start to end, plays this much faster than the times written in SPEED and the kit
  let k = 0;
  let shownProgress = -1;
  let secTop = 0; // the section's top on the page, read from the layout twice a second rather than every frame
  let topAt = -1e9;
  function frame(now) {
    const time = now / 1000;
    if (now - topAt > 500) (secTop = sec.getBoundingClientRect().top + window.scrollY), (topAt = now);
    const r = { top: secTop - window.scrollY };
    const view = stage.offsetHeight || window.innerHeight;
    const enter = clamp((window.innerHeight - r.top) / window.innerHeight); // the section coming into view
    const exitP = clamp(-r.top / Math.max(1, window.innerHeight)); // and leaving: it is one screen tall and scrolls away as it is

    // the clock runs while at least half of the view is on screen
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const inKit = m >= KIT_AT && m < KIT_AT + REST;
    if (sec.dataset.at) m = +sec.dataset.at; // data-at holds the story still at one moment (for checking a scene)
    else if (enter > 0.5 && exitP < 0.5) {
      const tm = m < KIT_AT ? m : KIT_END + (m - KIT_AT - REST);
      // at the end the last view stays a while, fades, and the story starts again from the beginning
      if (m >= END) m += dt * FAST;
      else if (!built && m <= START && waited < READY_WAIT) (m = START), (waited += dt); // the card's pieces are not cut yet
      else m = Math.min(END, m + dt * FAST * (inKit ? 1 : SPEED.find(([until]) => tm < until)?.[1] ?? 0.4));
      if (m >= END + HOLD) (m = START), (again = true); // back to the card, which breaks again
    }
    // most of the section is off the screen (the visitor has gone to another section): the story goes back to its
    // beginning, so it never picks up in the middle when they come back
    else if (Math.min(enter, 1 - exitP) < 0.4) m = START;
    const intro = again ? smooth(START, START + 0.12, m) : 1; // the card coming back when the story starts again
    put(stage, '--exit', smooth(END + HOLD - 0.9, END + HOLD - 0.1, m).toFixed(3)); // the last view fades before the story starts again
    const t = m < KIT_AT ? m : m < KIT_AT + REST ? KIT_AT : Math.min(TOTAL, KIT_END + (m - KIT_AT - REST));
    k = m < KIT_AT ? Math.max(0, (m - KIT_FROM) / 0.5) : clamp(KIT_LEAD + m - KIT_AT, 0, KIT);
    const progress = t < BREAK ? 0 : t < 6.7 ? 1 : t < 9.1 ? 2 : t < 10.75 ? 3 : 4;
    if (progress !== shownProgress) {
      shownProgress = progress;
      progressCount.textContent = `0${progress + 1} / 05`;
      progressLabel.textContent = ['The original X3 Card', 'The X3 Kit takes shape', 'Explore 15 features', 'Made for every learner', 'Your future, made ready'][progress];
      progressSegments.forEach((segment, index) => segment.classList.toggle('is-on', index <= progress));
    }

    // --- the page's own elements: heading, the four points, the card ---
    const exit = smooth(EXIT[0], EXIT[1], t);
    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;
    // scene 1 (heading, four points, floating card): only while it is on screen, and only the values that changed
    if (t < CLEAR) {
      put(head, '--h', (smooth(0.3, 0.85, enter) * (1 - exit) * intro).toFixed(3));
      feats.forEach((f, i) => put(f, '--r', (smooth(FEAT_AT[i], FEAT_AT[i] + FEAT_DUR, t) * (1 - smooth(EXIT[0], EXIT[0] + 0.2 + i * 0.02, t))).toFixed(3)));
      const free = 1 - exit; // how much the card still floats
      const y = Math.sin(time * 0.9) * 9 * free + lift * exit;
      const rx = (Math.sin(time * 0.7) * 2.4 - mouse.y * 9) * free;
      const ry = (Math.cos(time * 0.55) * 3.6 + mouse.x * 12) * free;
      const scale = (0.93 + 0.07 * smooth(0.25, 0.9, enter)) * (1 + (GROW - 1) * exit);
      const gone = smooth(BREAK, BREAK + 0.45, t);
      put(card, 'transform', `translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(4)})`);
      put(card, 'opacity', (smooth(0.2, 0.7, enter) * (1 - gone) * intro).toFixed(3));
      put(card, '--gl', (0.62 * free).toFixed(3));
      put(card, '--gx', `${(42 + ry * 6 + Math.sin(time * 0.5) * 14).toFixed(1)}%`);
      put(floor, '--fl', (0.9 * intro * smooth(0.2, 0.7, enter) * (1 - gone) * (1 - exit * 0.5)).toFixed(3));
      put(floor, '--fs', (1 - Math.sin(time * 0.9) * 0.04 * free).toFixed(3));
    }
    // once the card is still, the canvas draws it (in the same place) and the <img> steps aside
    const cover = !!built && t >= EXIT[1];
    if (cover !== hiddenImg) img.style.opacity = (hiddenImg = cover) ? '0' : '';

    // --- the canvas ---
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cw, ch);

    const golden = t > CLEAR && t < OUT4[1];
    ctx.fillStyle = golden ? '#ffdf9a' : '#bcd8ff';
    for (const p of air) {
      const py = (((p.y - time * p.v) % 1) + 1) % 1;
      ctx.globalAlpha = p.a * (0.55 + 0.45 * Math.sin(time * 0.8 + p.ph)) * smooth(0.1, 0.6, enter);
      const s = p.s * dpr;
      ctx.fillRect((p.x + Math.sin(time * 0.2 + p.ph) * 0.01) * cw, py * ch, s, s);
    }
    show(s1, t < CLEAR);
    if (cover && t < CLEAR) shatter(t, time);
    after(t, time);
  }

  // scene 2 on the canvas: the card and its pieces
  function shatter(t, time) {
    const b = built;
    const ox = cardX - W / 2;
    const oy = cardY - H / 2;

    // which pieces have come off: cut each one out of the still-whole part of the card as it goes
    let back = b.redo;
    for (let i = 0; i < b.pieces.length; i++) {
      const off = t >= b.pieces[i].at ? 1 : 0;
      if (off === b.broken[i]) continue;
      b.broken[i] = off;
      b.count += off ? 1 : -1;
      if (off) erase(b.ictx, b.pieces[i]);
      else back = true; // played again: put pieces back
    }
    if (back) {
      b.redo = false;
      b.ictx.globalCompositeOperation = 'source-over';
      b.ictx.clearRect(0, 0, W, H);
      b.ictx.drawImage(b.whole, 0, 0);
      for (let i = 0; i < b.pieces.length; i++) if (b.broken[i]) erase(b.ictx, b.pieces[i]);
    }

    // glow around the card's edge: grows before the break, goes as the card does
    const glow = smooth(GLOW[0], GLOW[1], t) * (1 - smooth(BREAK, BREAK + 0.3, t)) * (0.86 + 0.14 * Math.sin(time * 3.2));
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = `rgba(80, 160, 255, ${glow})`;
      ctx.shadowBlur = 34 * dpr * glow;
      ctx.strokeStyle = `rgba(170, 220, 255, ${0.85 * glow})`;
      ctx.lineWidth = 2.2 * dpr;
      roundRect(ctx, ox, oy, W, H, W * 0.042);
      ctx.stroke();
      ctx.shadowBlur = 80 * dpr * glow;
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    if (b.count < b.pieces.length) ctx.drawImage(b.intact, ox, oy);

    // cracks: the outline of each piece lights up shortly before it comes off
    ctx.save();
    roundRect(ctx, ox, oy, W, H, W * 0.042); // not past the card's round corners
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(1, 0.9 * dpr);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#a9dcff';
    for (let i = 0; i < b.pieces.length; i++) {
      const p = b.pieces[i];
      if (b.broken[i] || t < p.at - LEAD) continue;
      const k = (t - (p.at - LEAD)) / LEAD;
      ctx.globalAlpha = k * k * 0.95;
      ctx.beginPath();
      ctx.moveTo(ox + p.tri[0][0], oy + p.tri[0][1]);
      ctx.lineTo(ox + p.tri[1][0], oy + p.tri[1][1]);
      ctx.lineTo(ox + p.tri[2][0], oy + p.tri[2][1]);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';

    // a soft light where the card is breaking
    const front = (t - BREAK) / SWEEP;
    if (front > -0.3 && front < 1.2) {
      const fx = ox + W * (1 - clamp(front));
      const a = 0.34 * smooth(-0.3, 0.05, front) * (1 - smooth(0.85, 1.2, front));
      const g = ctx.createRadialGradient(fx, cardY, 0, fx, cardY, H * 0.95);
      g.addColorStop(0, `rgba(150, 205, 255, ${a})`);
      g.addColorStop(0.4, `rgba(70, 130, 255, ${a * 0.35})`);
      g.addColorStop(1, 'rgba(40, 90, 255, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(fx - H, cardY - H, H * 2, H * 2);
    }

    // the pieces in the air
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < b.pieces.length; i++) {
      if (!b.broken[i]) continue;
      const p = b.pieces[i];
      const u = (t - p.at) / p.life;
      if (u >= 1) continue;
      const e = 1 - Math.pow(1 - u, 2.2);
      const m = e * 0.78 + u * 0.22; // fast off the card, then a slow drift
      const ang = p.rz * m + Math.sin(time * 0.5 + p.ph) * 0.16 * u;
      let sx = Math.cos(p.fx * m + time * p.tw * u); // a turn about one axis squeezes the piece along the other
      let sy = Math.cos(p.fy * m + time * p.tw * 0.7 * u);
      const flipped = sx * sy < 0;
      if (Math.abs(sx) < 0.06) sx = sx < 0 ? -0.06 : 0.06;
      if (Math.abs(sy) < 0.06) sy = sy < 0 ? -0.06 : 0.06;
      const zs = Math.max(0.2, 1 + p.z * m); // nearer pieces grow, farther ones shrink
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const px = ox + p.cx + p.dx * m + Math.sin(time * 0.8 + p.ph) * p.sway * u;
      const py = oy + p.cy + p.dy * m + Math.cos(time * 0.7 + p.ph) * p.sway * u;
      const alpha = u < p.fade ? 1 : 1 - smooth(p.fade, 1, u);
      ctx.setTransform(c * sx * zs, s * sx * zs, -s * sy * zs, c * sy * zs, px, py);
      ctx.globalAlpha = alpha;
      ctx.drawImage(flipped ? b.sheetBack : b.sheet, p.ax, p.ay, p.bw, p.bh, p.bx - p.cx, p.by - p.cy, p.bw, p.bh);
      if (u < 0.3) {
        // the freshly broken edge still glows for a moment
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - u / 0.3) * 0.8;
        ctx.lineWidth = (1.1 * dpr) / zs;
        ctx.beginPath();
        ctx.moveTo(p.tri[0][0] - p.cx, p.tri[0][1] - p.cy);
        ctx.lineTo(p.tri[1][0] - p.cx, p.tri[1][1] - p.cy);
        ctx.lineTo(p.tri[2][0] - p.cx, p.tri[2][1] - p.cy);
        ctx.closePath();
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // sparks
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const d of b.dust) {
      const u = (t - d.at) / d.life;
      if (u <= 0 || u >= 1) continue;
      const e = 1 - Math.pow(1 - u, 1.8);
      ctx.globalAlpha = Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(time * 6 + d.ph));
      ctx.fillStyle = d.warm ? '#ffe7b0' : '#b8e0ff';
      const s = d.size * (1 - u * 0.5);
      ctx.fillRect(ox + d.x + d.dx * e + Math.sin(time + d.ph) * 4 * dpr, oy + d.y + d.dy * e, s, s);
    }
  }

  // ---- scenes 3 to 6 ----
  let newest = -2;
  function after(t, time) {
    const lerp = (a, b, f) => a + (b - a) * f;
    const stageH = ch / dpr || 1;

    // the golden light, and the golden card
    const move = smooth(MOVE[0], MOVE[1], t);
    const out4 = smooth(OUT4[0], OUT4[1], t);
    const gx = lerp(hero.x, eco.x, move);
    const gy = lerp(hero.y, eco.y, move);
    const back = smooth(FIN, FIN + 0.4, t); // the card's return in the final scene
    const light = Math.max(smooth(LIGHT[0], LIGHT[1], t), smooth(0, 1.2, k)) * (1 - 0.72 * out4) * (1 - 0.3 * move) + 0.3 * smooth(10.75, 11.2, t) + 0.3 * back;
    // the glow clears while the open kit takes center stage, then returns as the story closes
    const noGold = k > 0 && k < KIT ? smooth(SHIFT[0], SHIFT[1], k) * (1 - smooth(TO_RING[0], TO_RING[1], k)) : 0;
    put(goldLight, '--gl2', (light * (1 - noGold)).toFixed(3));
    put(goldLight, '--gy', `${((t > FIN ? fin.y / stageH : t > OUT4[1] ? 0.52 : k > 0 && k < KIT && kit ? lerp(kit.box.y, gy, smooth(TO_RING[0], TO_RING[1], k)) / stageH : gy / stageH) * 100).toFixed(1)}%`);
    const onKit = k > 0 && t < OUT4[1] && !!kit; // the kit: built, opened, introduced, then the middle of scene 4
    show(kitEl, onKit || (t > FIN && !!kit));
    show(goldSlot, onKit && k > OUT_AT[0] && k < BACK[1]);
    let kf = null; // where the kit is this frame
    if (onKit) {
      const f = (kf = frameOf());
      const words = 1 - smooth(BACK[0], BACK[0] + 0.5, k);
      // the box: its pieces give way to the real one, its lid lifts on its hinge
      const real = smooth(BUILT, BUILT + 0.3, k);
      // the lid turns about its hinge: flat on the box, up, a little past open, and back. The hinge stays where it
      // is in the picture and the lid's far edge goes round; while the lid is low its outside is what shows.
      const lift = smooth(OPEN[0] + 0.25, OPEN[1], k);
      const phi = ((LID_ANGLE * lift + 5 * Math.sin(Math.PI * smooth(0.72, 1, lift))) * Math.PI) / 180;
      const vx = LID_SHUT[0] * Math.cos(phi) + LID_UP[0] * Math.sin(phi);
      const vy = LID_SHUT[1] * Math.cos(phi) + LID_UP[1] * Math.sin(phi);
      const det = HINGE[0] * LID_OPEN[1] - LID_OPEN[0] * HINGE[1];
      const turn = `matrix(${((HINGE[0] * LID_OPEN[1] - vx * HINGE[1]) / det).toFixed(5)}, ${((HINGE[1] * LID_OPEN[1] - vy * HINGE[1]) / det).toFixed(5)}, ${((vx - LID_OPEN[0]) * HINGE[0] / det).toFixed(5)}, ${((vy * HINGE[0] - HINGE[1] * LID_OPEN[0]) / det).toFixed(5)}, 0, 0)`;
      const inside = (HINGE[0] * vy - HINGE[1] * vx) / det > 0; // which face of the lid is towards the viewer
      put(kitLid, 'transform', turn);
      put(kitLidOut, 'transform', turn);
      put(kitLid, 'opacity', inside ? '1' : '0');
      put(kitLidOut, 'opacity', inside ? '0' : '1');
      const shake = 0;
      const [bx, by] = f.at(kit.box.x, kit.box.y);
      kitBox.style.transform = `translate3d(${(bx - kit.w / 2).toFixed(1)}px, ${(by - kit.h / 2 + Math.sin(time * 0.9) * 3 * real).toFixed(1)}px, 0) rotate(${shake.toFixed(2)}deg) scale(${(f.s * (1 - 0.3 * out4)).toFixed(4)})`;
      // Keep the actual opening kit visible so the transformation reads clearly on every screen.
      put(kitBox, 'opacity', (real * (1 - out4)).toFixed(3));
      put(kitBox, '--kc', (1 - smooth(OPEN[0] + 0.22, OPEN[0] + 0.5, k)).toFixed(3)); // under the flash, the picture of the closed box gives way
      put(kitBox, '--ko', smooth(OPEN[0] + 0.2, OPEN[0] + 0.34, k).toFixed(3));
      put(kitBox, '--lb', (0.55 + 0.45 * smooth(0.45, 1, lift)).toFixed(3)); // its inside comes into the light
      put(kitBox, '--kf', Math.sin(Math.PI * smooth(OPEN[0], OPEN[0] + 0.75, k)).toFixed(3));
      // its three things: each up out of its place in the box to its place in the row, and at the end back in
      const places = kit.items.map((it, i) => {
        const back = smooth(BACK[0] + i * 0.1, BACK[1] - 0.2 + i * 0.1, k);
        const u = clamp((k - OUT_AT[i]) / OUT_DUR);
        const e = (1 - Math.pow(1 - u, 3)) * (1 - back);
        const [x0, y0] = f.at(it.x0, it.y0);
        const [x1, y1] = f.at(it.x, it.y);
        put(kitGaps[i], '--g', (smooth(OUT_AT[i], OUT_AT[i] + 0.22, k) * (1 - smooth(BACK[1] - 0.3 + i * 0.1, BACK[1] - 0.1 + i * 0.1, k))).toFixed(3));
        return {
          x: lerp(x0, x1, e), y: lerp(y0, y1, e) - Math.sin(Math.PI * e) * 26 * f.s + Math.sin(time * 0.9 + i * 1.3) * 4 * e,
          s: lerp(it.s0, 1, e) * f.s, rz: lerp(it.rz, it.tilt, e), rx: 50 * (1 - e),
          o: smooth(OUT_AT[i], OUT_AT[i] + 0.16, k) * (1 - smooth(BACK[1] - 0.25 + i * 0.1, BACK[1] - 0.05 + i * 0.1, k)),
        };
      });
      [kitPass, kitBadge].forEach((el, i) => {
        const p = places[i + 1];
        const it = kit.items[i + 1];
        el.style.transform = `translate3d(${(p.x - it.w / 2).toFixed(2)}px, ${(p.y - it.h / 2).toFixed(2)}px, 0) perspective(900px) rotateX(${p.rx.toFixed(2)}deg) rotate(${p.rz.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
        put(el, 'opacity', p.o.toFixed(3));
      });
      const p = places[0]; // the golden card is the first of them
      goldSlot.style.transform = `translate3d(${(p.x - hero.w / 2).toFixed(2)}px, ${(p.y - hero.h / 2).toFixed(2)}px, 0) scale(${((p.s * kit.items[0].w) / hero.w).toFixed(4)})`;
      gold.style.transform = `rotateX(${p.rx.toFixed(2)}deg) rotate(${p.rz.toFixed(2)}deg)`;
      put(gold, 'opacity', p.o.toFixed(3));
      put(goldSlot, '--gg', (p.o * 0.45 * (0.82 + 0.18 * Math.sin(time * 1.7))).toFixed(3));
      put(goldSlot, '--gs', '0.6');
      put(gold, '--gx', `${(125 - clamp((k - OUT_AT[0] - 0.5) / 0.7) * 150).toFixed(1)}%`);
      // the words
      kitPages.forEach((el, i) => {
        const [from, to] = PAGE[i];
        put(el, '--o', (smooth(from + (i ? 0.3 : 0), from + (i ? 0.8 : 0.5), k) * (1 - smooth(to - 0.2, to + 0.3, k)) * words).toFixed(3));
        put(el, '--r', clamp((k - from - (i ? 0.3 : 0)) / 1.8).toFixed(3)); // its lines come one after another
      });
      kitParts.forEach((el, i) => {
        put(el, '--o', (smooth(PART_AT[i], PART_AT[i] + 0.3, k) * words).toFixed(3));
        put(el, '--p', Math.sin(Math.PI * clamp((k - PART_AT[i]) / 1.1)).toFixed(3)); // each lights up as it is named
      });
    } else if (t > FIN && kit) {
      // the final scene: the open kit comes back, smaller, in the middle of the eight pictures
      const size = ((fin.h * 1.5) / kit.h) * (0.7 + 0.3 * back);
      kitBox.style.transform = `translate3d(${(fin.x - kit.w * 0.47).toFixed(1)}px, ${(fin.y - kit.h * 0.54 + Math.sin(time * 0.9) * 5).toFixed(1)}px, 0) scale(${size.toFixed(4)})`;
      put(kitBox, 'opacity', back.toFixed(3));
      put(kitBox, '--kc', '0.000');
      put(kitBox, '--ko', '1.000');
      put(kitBox, '--kf', '0.000');
      put(kitBox, '--lb', '1.000');
      put(kitLid, 'transform', 'none');
      put(kitLid, 'opacity', '1');
      put(kitLidOut, 'opacity', '0');
      kitGaps.forEach((g) => put(g, '--g', '0.000'));
      [kitPass, kitBadge].forEach((el) => put(el, 'opacity', '0.000'));
      [...kitPages, ...kitParts].forEach((el) => put(el, '--o', '0.000'));
    }

    // scene 4: the 15 features
    const on4 = t > MOVE[0] && t < OUT4[1];
    show(s4, on4);
    const ring = true; // every screen has the ring now (phones had a board of pictures)
    let now = -1;
    if (on4) {
      put(ecoH, '--o', (smooth(MOVE[0], MOVE[1] + 0.2, t) * (1 - out4)).toFixed(3));
      nodes.forEach((n, i) => {
        const at = NODE_AT + i * NODE_GAP;
        const r = smooth(at, at + NODE_DUR, t);
        if (t >= at) now = i;
        put(n, '--r', (r * (1 - out4)).toFixed(3));
        put(n, '--p', (r > 0 && r < 1 ? Math.sin(Math.PI * r) : 0).toFixed(3));
      });
      if (now !== newest) {
        nodes[newest]?.classList.remove('is-now');
        nodes[(newest = now)]?.classList.add('is-now');
        if (now >= 0) {
          cap.children[0].textContent = `${String(now + 1).padStart(2, '0')} / ${nodes.length}`;
          cap.children[1].textContent = nodes[now].querySelector('b').textContent;
          cap.children[2].textContent = nodes[now].querySelector('small').textContent;
        }
      }
      put(cap, 'opacity', (now < 0 ? 0 : 1 - out4).toFixed(3));
    }

    // scene 5: who it is for
    const on5 = t > OUT4[1] - 0.02 && t < OUT5[1];
    show(s5, on5);
    if (on5) {
      const out5 = smooth(OUT5[0], OUT5[1], t);
      put(h5, '--o', (smooth(9.1, 9.35, t) * (1 - out5)).toFixed(3));
      if (NARROW.matches) {
        // one at a time: each stays a while, then slides away to the next
        const x = clamp((t - 9.45) / (10.45 - 9.45)) * (auds.length - 1);
        const i = Math.min(auds.length - 2, Math.floor(x));
        const at = i + smooth(0.5, 1, x - i);
        put(audList, '--ai', at.toFixed(4));
        put(audView, 'opacity', (smooth(9.25, 9.45, t) * (1 - out5)).toFixed(3));
        dots.forEach((d, k) => d.classList.toggle('is-on', k === Math.round(at)));
        put(dots[0].parentElement, 'opacity', (1 - out5).toFixed(3));
      } else {
        put(audList, '--ai', '0');
        put(audView, 'opacity', '1');
        auds.forEach((a, k) => put(a, '--r', (smooth(AUD_AT + k * 0.16, AUD_AT + k * 0.16 + 0.24, t) * (1 - out5)).toFixed(3)));
      }
    }

    // scene 6: the certificate
    const on6 = t > OUT5[1] - 0.02 && t < OUT6[1];
    show(s6, on6);
    if (on6) {
      const keep = 1 - smooth(OUT6[0], OUT6[1], t);
      put(h6, '--o', (smooth(10.75, 11.0, t) * keep).toFixed(3));
      put(lede6, '--o', (smooth(10.82, 11.07, t) * keep).toFixed(3));
      const cv = smooth(CERT[0], CERT[1], t);
      put(cert, '--o', (smooth(CERT[0] - 0.08, CERT[0] + 0.1, t) * keep).toFixed(3));
      put(cert, '--cv', clamp(cv * 1.15).toFixed(3));
      put(cert, '--sw', `${(150 - cv * 190).toFixed(1)}%`);
      cert.style.transform = `rotateX(${(Math.sin(time * 0.6) * 2.4 - mouse.y * 7).toFixed(2)}deg) rotateY(${(Math.cos(time * 0.5) * 5 + mouse.x * 10 - 10 * (1 - cv)).toFixed(2)}deg) scale(${(0.9 + 0.1 * cv).toFixed(4)})`;
      put(msg6, '--o', (smooth(11.4, 11.65, t) * keep).toFixed(3));
    }

    // final scene: the eight pictures circle the card; the statement, then the tagline, the logo and the link
    const on7 = t > FIN - 0.02;
    show(s7, on7);
    if (on7) {
      // the eight pictures: each comes up into its place beside the kit (evolve.css lays them out) and floats a little
      orbs.forEach((o, i) => {
        const r = smooth(FIN + 0.2 + i * 0.08, FIN + 0.6 + i * 0.08, t);
        const tilt = [-4, 3, -3, 4, 3, -3, 4, -4][i] ?? 0;
        o.style.transform = `translate3d(0, ${((1 - r) * 26 + Math.sin(time * 0.9 + i * 1.7) * 4).toFixed(1)}px, 0) rotate(${(tilt * (2 - r)).toFixed(2)}deg) scale(${(0.86 + 0.14 * r).toFixed(3)})`;
        put(o, '--r', r.toFixed(3));
      });
      const swap = smooth(SWAP[0], SWAP[1], t);
      // the closing words come with the kit: the tagline, the logo and the link
      finB.forEach((el, i) => put(el, '--o', smooth(FIN + 0.4 + i * 0.14, FIN + 0.65 + i * 0.14, t).toFixed(3)));
      put(finB[2], 'pointerEvents', t > FIN + 0.7 ? 'auto' : 'none');
    }

    // --- on the canvas: the gold sparks, and the lines of light from the card to each feature ---
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    if (k > 0 && k < KIT) assemble(time);
    ctx.globalCompositeOperation = 'lighter';
    const tb = RISE[0] + (k - OPEN[0] - 0.35) * 0.9; // thrown out as the box opens
    if (kf && k > OPEN[0] + 0.35 && k < TO_RING[0]) {
      const far = Math.hypot(cw, ch);
      const bx = kit.box.x * dpr;
      const by = (kit.box.y + kit.h * 0.1) * dpr;
      for (const p of burst) {
        const u = (tb - p.at) / p.life;
        if (u <= 0 || u >= 1) continue;
        const e = 1 - Math.pow(1 - u, 2);
        ctx.globalAlpha = Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(time * 5 + p.ph));
        ctx.fillStyle = p.ph > 4.4 ? '#fff6d8' : '#ffcf66';
        const s = p.s * dpr * (1 - u * 0.4);
        ctx.fillRect(bx + Math.cos(p.a) * p.d * far * e, by + Math.sin(p.a) * p.d * far * e - u * u * 30 * dpr, s, s);
      }
    }
    if (on4 && spots.length) {
      // from the edge of the kit in the middle
      const hw = kf ? kit.w * kf.s * 0.4 : (eco.w / 2) * 1.05;
      const hh = kf ? kit.h * kf.s * 0.4 : (eco.h / 2) * 1.08;
      ctx.lineCap = 'round';
      spots.forEach((sp, i) => {
        const at = NODE_AT + i * NODE_GAP;
        const r = smooth(at - 0.04, at + NODE_DUR, t);
        if (r <= 0) return;
        const dx = sp.x - gx;
        const dy = sp.y - gy;
        const len = Math.hypot(dx, dy) || 1;
        const k0 = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6)); // where the line leaves the card
        const k1 = 1 - (sp.rad + 5) / len; // and where it meets the picture
        if (k1 <= k0) return;
        const k = lerp(k0, k1, r);
        // on the ring the lines stay; on the board a line flashes to each new picture
        const a = (ring ? 0.2 + 0.5 * Math.sin(Math.PI * r) : Math.sin(Math.PI * r) * 0.8) * (1 - out4);
        if (a <= 0.01) return;
        const x0 = (gx + dx * k0) * dpr;
        const y0 = (gy + dy * k0) * dpr;
        const x1 = (gx + dx * k) * dpr;
        const y1 = (gy + dy * k) * dpr;
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, 'rgba(255, 214, 120, 0.05)');
        g.addColorStop(1, 'rgba(255, 214, 120, 1)');
        ctx.globalAlpha = a;
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        // a bead of light: at the head of the line as it is drawn, then travelling out along it now and then
        const bead = r < 1 ? 1 : ((time * 0.35 + i * 0.137) % 1);
        const bk = lerp(k0, k, bead);
        ctx.globalAlpha = (r < 1 ? 0.95 : 0.7 * Math.sin(Math.PI * bead)) * (ring || r < 1 ? 1 : 0) * (1 - out4);
        ctx.fillStyle = '#fff1c4';
        ctx.beginPath();
        ctx.arc((gx + dx * bk) * dpr, (gy + dy * bk) * dpr, 2.1 * dpr, 0, 6.283);
        ctx.fill();
      });
    }
  }

  function erase(g, p) {
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(p.pts[0][0], p.pts[0][1]);
    g.lineTo(p.pts[1][0], p.pts[1][1]);
    g.lineTo(p.pts[2][0], p.pts[2][1]);
    g.closePath();
    g.fill();
  }

  // ---- run only while the section is on screen ----
  let raf = 0;
  const off = new AbortController(); // every listener below goes with it
  let lastPhoneFrame = 0;
  const loop = (now) => {
    if (!sec.isConnected) return stop(); // the page was swapped out: let go of everything
    if (PHONE.matches && now - lastPhoneFrame < 33) {
      raf = requestAnimationFrame(loop);
      return;
    }
    lastPhoneFrame = now;
    frame(now);
    raf = requestAnimationFrame(loop);
  };
  const play = (on) => {
    if (on && !raf) raf = requestAnimationFrame(loop);
    else if (!on && raf) (cancelAnimationFrame(raf), (raf = 0));
  };
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && !sec.dataset.at) m = START; // gone from the screen: when it comes back the story starts from the beginning
    play(e.isIntersecting && !document.hidden);
  });
  seen.observe(sec);
  document.addEventListener('visibilitychange', () => {
    const r = sec.getBoundingClientRect();
    play(!document.hidden && r.bottom > 0 && r.top < window.innerHeight);
  }, { signal: off.signal });

  // the card's picture is fetched, and the card cut up, a little before the section comes into view
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    img.loading = 'eager';
    kitEl.querySelectorAll(PHONE.matches ? '.ev-kit-box img, .ev-kit-item img' : 'img').forEach((el) => (el.loading = 'eager'));
    kitPics[0].loading = 'eager';
    const ready = () => (measure(), build());
    if (img.complete && img.naturalWidth) ready();
    else img.addEventListener('load', ready, { once: true, signal: off.signal });
  }, { rootMargin: '1200px 0px' });
  near.observe(sec);

  let resizeTimer = 0;
  const sized = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 120);
  });
  sized.observe(stage);
  sized.observe(kitCopy); // its height settles when the fonts and its pictures load
  measure();

  // the card leans towards the mouse while it floats
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const s = stage.getBoundingClientRect();
    mouse.tx = (e.clientX - s.left) / s.width - 0.5;
    mouse.ty = (e.clientY - s.top) / s.height - 0.5;
  }, { signal: off.signal });
  stage.addEventListener('pointerleave', () => (mouse.tx = mouse.ty = 0), { signal: off.signal });

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(resizeTimer);
    off.abort();
    seen.disconnect();
    near.disconnect();
    sized.disconnect();
    built = null; // the sheets of pieces
  }
}
