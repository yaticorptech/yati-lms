import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { drawQrPanel, drawScanReward } from './qr.js';
import { PAGE_W, PAGE_H, holderWriter, bronzeWriter, stickerCanvas, STICKER, fillFontsReady } from './fills.js';

// Physical book, built from the print PDF pages in /public/pages.
// Leaf k (1..18) carries PDF page 2k+1 on its front and 2k+2 on its back.
// Inside front cover = p2, inside back cover = p39, outer covers = p1 / p40.
export const LEAVES = 18;
const BASE = '/';
export const pageUrl = (size, n) => `${BASE}pages/${size}/p${String(n).padStart(2, '0')}.jpg`;

const BW = 1.25;
const BH = 1.742;
const CT = 0.022;
const BT = 0.008;
const G = 0.0024;
const PW = BW - 0.035;
const PH = BH - 0.05;
const PX = 0.008;

const KEY_PAGES = new Set([2, 3, 4, 5, 6, 7, 8, 9, 34, 35, 38, 39]);

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// Turn a flat cover scan into colour / roughness / metalness maps so the gold foil reads as metal.
export function coverMaps(img, seed) {
  const w = img.width;
  const h = img.height;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const color = mk();
  const rough = mk();
  const metal = mk();
  const cc = color.getContext('2d', { willReadFrequently: true });
  cc.drawImage(img, 0, 0);
  const src = cc.getImageData(0, 0, w, h);
  const rd = new ImageData(w, h);
  const md = new ImageData(w, h);
  const r = rng(seed);
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i];
    const B = d[i + 2];
    const gold = Math.min(1, Math.max(0, (R - B - 25) / 55)) * Math.min(1, Math.max(0, (R - 70) / 80));
    const n = r();
    if (gold < 0.5) {
      const k = 1 + (n - 0.5) * 0.09;
      d[i] *= k;
      d[i + 1] *= k;
      d[i + 2] *= k;
    }
    const ro = (190 + (n - 0.5) * 50) * (1 - gold) + 70 * gold;
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = ro;
    rd.data[i + 3] = 255;
    md.data[i] = md.data[i + 1] = md.data[i + 2] = gold * 255;
    md.data[i + 3] = 255;
  }
  cc.putImageData(src, 0, 0);
  rough.getContext('2d').putImageData(rd, 0, 0);
  metal.getContext('2d').putImageData(md, 0, 0);
  return { color, rough, metal };
}

export function createPassport(canvas, { onProgress } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const key = new THREE.DirectionalLight(0xfff6ea, 1.25);
  key.position.set(2.5, 3, 4.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xe3c48f, 1.1);
  rim.position.set(-4, 2, -2);
  scene.add(rim);
  const glint = new THREE.PointLight(0xffe7bd, 5, 0, 1.6);
  glint.position.set(1, 1, 2.6);
  scene.add(glint);

  const aniso = renderer.capabilities.getMaxAnisotropy();
  const prep = (t, srgb = true) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };

  // ---------- materials (filled in as images arrive) ----------
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x0c2138, roughness: 0.7 });
  const leatherOpts = { color: 0x10263f, roughness: 0.8, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.55, sheen: 0.35, sheenColor: new THREE.Color(0x4a6a92) };
  const coverMat = new THREE.MeshPhysicalMaterial(leatherOpts);
  const backMat = new THREE.MeshPhysicalMaterial(leatherOpts);
  const pageMats = {};
  const paperMat = (n) => (pageMats[n] = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.86 }));
  const paperEdge = new THREE.MeshStandardMaterial({ color: 0xece5d8, roughness: 0.95 });

  // ---------- geometry ----------
  const rig = new THREE.Group();
  const book = new THREE.Group();
  rig.add(book);
  scene.add(rig);

  // soft contact shadow behind the book (grounds it on the light background)
  const shc = document.createElement('canvas');
  shc.width = shc.height = 256;
  const shx = shc.getContext('2d');
  const shg = shx.createRadialGradient(128, 128, 10, 128, 128, 128);
  shg.addColorStop(0, 'rgba(14,38,64,0.55)');
  shg.addColorStop(0.55, 'rgba(14,38,64,0.22)');
  shg.addColorStop(1, 'rgba(14,38,64,0)');
  shx.fillStyle = shg;
  shx.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: prep(new THREE.CanvasTexture(shc)), transparent: true, depthWrite: false, toneMapped: false })
  );
  shadow.position.set(0, -0.09, -0.12);
  shadow.renderOrder = -1;
  rig.add(shadow);

  const back = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, CT), [edgeMat, edgeMat, edgeMat, edgeMat, edgeMat, backMat]);
  back.position.set(BW / 2, 0, 0);
  book.add(back);

  const block = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, BT), [paperEdge, paperEdge, paperEdge, paperEdge, paperMat(39), paperEdge]);
  block.position.set(PX + PW / 2, 0, CT / 2 + BT / 2);
  book.add(block);
  const top = CT / 2 + BT;

  const pageGeo = new THREE.PlaneGeometry(PW, PH);
  const leaves = [];
  const leafBacks = [];
  const zR = [];
  const zL = [];
  for (let k = 1; k <= LEAVES; k++) {
    const pivot = new THREE.Group();
    const f = new THREE.Mesh(pageGeo, paperMat(2 * k + 1));
    f.position.x = PX + PW / 2;
    const b = new THREE.Mesh(pageGeo, paperMat(2 * k + 2));
    b.position.set(PX + PW / 2, 0, -0.0008);
    b.rotation.y = Math.PI;
    pivot.add(f, b);
    book.add(pivot);
    leaves[k] = pivot;
    leafBacks[k] = b;
    zR[k] = top + (LEAVES - k + 1) * G;
    zL[k] = CT / 2 + k * G;
  }

  // iridescent laminate over the holder-details page (p4, back of leaf 1)
  const laminate = new THREE.Mesh(
    pageGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.12,
      roughness: 0.12,
      iridescence: 1,
      iridescenceIOR: 1.35,
      iridescenceThicknessMinimum: 120,
      iridescenceThicknessMaximum: 900,
      clearcoat: 1,
      depthWrite: false,
    })
  );
  laminate.position.set(PX + PW / 2, 0, -0.002);
  laminate.rotation.y = Math.PI;
  leaves[1].add(laminate);

  // verification scan beam, sweeps the holder-details page
  const sc = document.createElement('canvas');
  sc.width = 8;
  sc.height = 256;
  const sctx = sc.getContext('2d');
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0, 'rgba(227,196,143,0)');
  sg.addColorStop(0.44, 'rgba(227,196,143,0.25)');
  sg.addColorStop(0.5, 'rgba(255,244,214,1)');
  sg.addColorStop(0.53, 'rgba(120,170,230,0.35)');
  sg.addColorStop(1, 'rgba(120,170,230,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 8, 256);
  const scanMat = new THREE.MeshBasicMaterial({ map: prep(new THREE.CanvasTexture(sc)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.02, 0.34), scanMat);
  scan.position.set(-(PX + PW / 2), 0, zL[1] + 0.004);
  book.add(scan);

  // ---------- handwriting demo: tracing row 001 on the Certificates page (p7, front of leaf 3) ----------
  // Dot-guide positions measured on the 1200px render of p7.
  const TR_W = 1200;
  const TR_H = 1672;
  const ROW_Y = [284.5, 311, 337.5]; // top / middle / bottom dot rows
  const CELLS = [
    [343, 372.5], [390.5, 420.5], [437.5, 467.5], [485, 514.5], [532.5, 562], [579.5, 609.5],
    [626.5, 656.5], [674.5, 704], [721.5, 751.5], [768.5, 798.5], [816.5, 845.5], [863.5, 893.5],
    [966.5, 996.5], [1013.5, 1043.5], [1061.5, 1091],
  ];
  const DIGITS = '240100011106' + '001';
  // seven-segment pen paths on a 2×3 dot grid: points are [col, row]
  const P = { TL: [0, 0], TR: [1, 0], ML: [0, 1], MR: [1, 1], BL: [0, 2], BR: [1, 2] };
  const GLYPH = {
    0: [['TL', 'TR', 'BR', 'BL', 'TL']],
    1: [['TR', 'MR', 'BR']],
    2: [['TL', 'TR', 'MR', 'ML', 'BL', 'BR']],
    3: [['TL', 'TR', 'MR', 'BR', 'BL'], ['ML', 'MR']],
    4: [['TL', 'ML', 'MR'], ['TR', 'MR', 'BR']],
    5: [['TR', 'TL', 'ML', 'MR', 'BR', 'BL']],
    6: [['TR', 'TL', 'BL', 'BR', 'MR', 'ML']],
    7: [['TL', 'TR', 'BR']],
    8: [['TL', 'TR', 'BR', 'BL', 'TL'], ['ML', 'MR']],
    9: [['MR', 'ML', 'TL', 'TR', 'BR', 'BL']],
  };
  const BX0 = 320;
  const BY0 = 262;
  const BW_ = 800;
  const BH_ = 100;
  const strokes = []; // each stroke: array of [x, y] in band canvas px
  DIGITS.split('').forEach((d, i) => {
    const [xl, xr] = CELLS[i];
    GLYPH[d].forEach((path) =>
      strokes.push(path.map((k) => [(P[k][0] ? xr : xl) - BX0, ROW_Y[P[k][1]] - BY0]))
    );
  });
  const segs = [];
  let totalLen = 0;
  strokes.forEach((st, si) =>
    st.slice(1).forEach((p, j) => {
      const a = st[j];
      const len = Math.hypot(p[0] - a[0], p[1] - a[1]);
      segs.push({ a, b: p, len, si, first: j === 0 });
      totalLen += len;
    })
  );
  const tc = document.createElement('canvas');
  tc.width = BW_ * 2;
  tc.height = BH_ * 2;
  const tx = tc.getContext('2d');
  tx.scale(2, 2);
  const traceTex = prep(new THREE.CanvasTexture(tc));
  const trace = new THREE.Mesh(
    new THREE.PlaneGeometry(PW * (BW_ / TR_W), PH * (BH_ / TR_H)),
    new THREE.MeshBasicMaterial({ map: traceTex, transparent: true, depthWrite: false, toneMapped: false })
  );
  trace.position.set(PX + PW * ((BX0 + BW_ / 2) / TR_W), PH / 2 - PH * ((BY0 + BH_ / 2) / TR_H), 0.0007);
  leaves[3].add(trace);
  let lastWrite = -1;
  function drawTrace(w) {
    if (Math.abs(w - lastWrite) < 0.0005) return;
    lastWrite = w;
    tx.clearRect(0, 0, BW_, BH_);
    if (w <= 0) {
      traceTex.needsUpdate = true;
      return;
    }
    let left = w * totalLen;
    const INK = '#1d3f9e';
    tx.strokeStyle = INK;
    tx.fillStyle = INK;
    tx.lineWidth = 4.2;
    tx.lineCap = 'round';
    tx.lineJoin = 'round';
    let pen = null;
    tx.beginPath();
    for (const s of segs) {
      if (left <= 0) break;
      const t = Math.min(1, left / s.len);
      const x = s.a[0] + (s.b[0] - s.a[0]) * t;
      const y = s.a[1] + (s.b[1] - s.a[1]) * t;
      if (s.first) tx.moveTo(s.a[0], s.a[1]);
      tx.lineTo(x, y);
      pen = [x, y];
      left -= s.len;
    }
    tx.stroke();
    // joined dots get inked
    const done = w * totalLen;
    let acc = 0;
    for (const s of segs) {
      if (acc > done) break;
      tx.beginPath();
      tx.arc(s.a[0], s.a[1], 3.4, 0, Math.PI * 2);
      tx.fill();
      acc += s.len;
      if (acc <= done) {
        tx.beginPath();
        tx.arc(s.b[0], s.b[1], 3.4, 0, Math.PI * 2);
        tx.fill();
      }
    }
    // pen tip while writing
    if (pen && w < 0.999) {
      tx.fillStyle = 'rgba(29,63,158,0.18)';
      tx.beginPath();
      tx.arc(pen[0], pen[1], 11, 0, Math.PI * 2);
      tx.fill();
      tx.fillStyle = INK;
      tx.beginPath();
      tx.arc(pen[0], pen[1], 4.5, 0, Math.PI * 2);
      tx.fill();
    }
    traceTex.needsUpdate = true;
  }

  // ---------- handwritten dummy entries + bronze badge sticker ----------
  // overlays sit on the BACK side of a leaf (p4 = back of leaf 1, p8 = back of leaf 3)
  // phones have a tight canvas-memory budget (the writer keeps one layer per entry)
  const fillScale = window.innerWidth >= 900 ? 1 : 0.85;
  function backOverlay(leaf, z) {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, opacity: 0.94 });
    const m = new THREE.Mesh(pageGeo, mat);
    m.position.set(PX + PW / 2, 0, z);
    m.rotation.y = Math.PI;
    m.visible = false;
    leaf.add(m);
    return m;
  }
  const holderMesh = backOverlay(leaves[1], -0.0013);
  const bronzeMesh = backOverlay(leaves[3], -0.0013);
  let holderW = null;
  let bronzeW = null;
  const stickerMat = new THREE.MeshPhysicalMaterial({
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.32,
    metalness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    side: THREE.DoubleSide,
  });
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(PW * (STICKER.w / PAGE_W), PH * (STICKER.h / PAGE_H)), stickerMat);
  sticker.visible = false;
  leaves[3].add(sticker);
  const shc2 = document.createElement('canvas');
  shc2.width = shc2.height = 128;
  const sh2 = shc2.getContext('2d');
  const sg2 = sh2.createRadialGradient(64, 64, 4, 64, 64, 64);
  sg2.addColorStop(0, 'rgba(20,20,40,0.5)');
  sg2.addColorStop(1, 'rgba(20,20,40,0)');
  sh2.fillStyle = sg2;
  sh2.fillRect(0, 0, 128, 128);
  const stickerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(PW * (STICKER.w / PAGE_W) * 1.3, PH * (STICKER.h / PAGE_H) * 1.3),
    new THREE.MeshBasicMaterial({ map: prep(new THREE.CanvasTexture(shc2)), transparent: true, depthWrite: false, toneMapped: false, opacity: 0 })
  );
  stickerShadow.rotation.y = Math.PI;
  stickerShadow.visible = false;
  leaves[3].add(stickerShadow);
  const stX = PX + PW - PW * (STICKER.cx / PAGE_W);
  const stY = PH / 2 - PH * (STICKER.cy / PAGE_H);
  fillFontsReady().then(() => {
    holderW = holderWriter(fillScale);
    bronzeW = bronzeWriter(fillScale);
    holderMesh.material.map = prep(new THREE.CanvasTexture(holderW.canvas));
    bronzeMesh.material.map = prep(new THREE.CanvasTexture(bronzeW.canvas));
    holderMesh.material.needsUpdate = bronzeMesh.material.needsUpdate = true;
    stickerMat.map = prep(new THREE.CanvasTexture(stickerCanvas()));
    stickerMat.needsUpdate = true;
  });
  function updateFills(s) {
    if (holderW) {
      holderMesh.visible = s.fill > 0;
      if (holderW.render(s.fill)) holderMesh.material.map.needsUpdate = true;
    }
    if (bronzeW) {
      bronzeMesh.visible = s.bfill > 0;
      if (bronzeW.render(s.bfill)) bronzeMesh.material.map.needsUpdate = true;
    }
    const b = Math.min(1, Math.max(0, s.badge));
    sticker.visible = b > 0 && !!stickerMat.map;
    stickerShadow.visible = sticker.visible;
    if (sticker.visible) {
      const e = 1 - Math.pow(1 - b, 3);
      const press = b > 0.82 ? Math.sin(((b - 0.82) / 0.18) * Math.PI) * 0.05 : 0;
      const lift = (1 - e) * 0.32;
      sticker.position.set(stX, stY + (1 - e) * 0.05, -0.0016 - lift);
      sticker.rotation.set(0, Math.PI, -0.06 - 0.38 * (1 - e));
      sticker.scale.setScalar(1 + 0.55 * (1 - e) - press);
      stickerMat.opacity = Math.min(1, b * 4);
      stickerShadow.position.set(stX - 0.015 * (1 - e) - 0.006, stY - 0.02 - 0.03 * (1 - e), -0.0015);
      stickerShadow.scale.setScalar(1 + (1 - e) * 0.5);
      stickerShadow.material.opacity = 0.18 + 0.25 * e * (1 - press * 4);
    }
  }

  const coverPivot = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, CT), [edgeMat, edgeMat, edgeMat, edgeMat, coverMat, paperMat(2)]);
  cover.position.x = BW / 2;
  coverPivot.add(cover);
  book.add(coverPivot);
  const coverZR = top + (LEAVES + 1) * G + CT / 2;

  const spineDepth = coverZR + CT;
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, BH, 24, 1, false, Math.PI, Math.PI), edgeMat);
  spine.scale.set(0.028, 1, spineDepth / 2);
  spine.position.set(0.002, 0, spineDepth / 2 - CT / 2);
  book.add(spine);

  const ease = (t) => t * t * (3 - 2 * t);
  function place(pivot, t, zr, zl) {
    pivot.rotation.y = -Math.PI * t;
    pivot.position.z = zr + (zl - zr) * t + Math.sin(t * Math.PI) * 0.06;
  }

  // ---------- texture loading ----------
  // sharp pages everywhere unless the device reports very little memory
  const big = (navigator.deviceMemory || 4) >= 4 ? 'hi' : 'md';
  const sizeFor = (n) => (KEY_PAGES.has(n) ? big : 'lo');
  let loaded = 0;
  const total = 40;
  const tick = () => onProgress && onProgress(++loaded / total);

  async function loadCover(n, mat, seed) {
    const img = await loadImage(pageUrl(big, n));
    const m = coverMaps(img, seed);
    mat.map = prep(new THREE.CanvasTexture(m.color));
    mat.roughnessMap = prep(new THREE.CanvasTexture(m.rough), false);
    mat.metalnessMap = prep(new THREE.CanvasTexture(m.metal), false);
    mat.color.set(0xffffff);
    mat.roughness = 1;
    mat.metalness = 1;
    mat.needsUpdate = true;
    tick();
  }
  const texLoader = new THREE.TextureLoader();
  // printed p36 ("For verification and activation") carries the scan-to-activate QR code
  const QR_PAGE = 38;
  async function qrPageTexture(n) {
    const img = await loadImage(pageUrl(sizeFor(n), n));
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const k = img.width / PAGE_W;
    drawQrPanel(ctx, 600 * k, 760 * k, 300 * k);
    drawScanReward(ctx, 600 * k, 1010 * k, k);
    return new THREE.CanvasTexture(c);
  }
  async function loadPage(n) {
    const t = n === QR_PAGE ? await qrPageTexture(n) : await texLoader.loadAsync(pageUrl(sizeFor(n), n));
    const mat = pageMats[n];
    mat.map = prep(t);
    mat.emissiveMap = t;
    mat.emissive.set(0xffffff);
    mat.emissiveIntensity = 0.42;
    mat.color.set(0xffffff);
    mat.needsUpdate = true;
    tick();
  }
  const order = [2, 3, 4, 5, 6, 7, 8, 9, 34, 35, 38, 39];
  for (let n = 10; n <= 37; n++) if (!order.includes(n)) order.push(n);
  const ready = Promise.all([loadCover(1, coverMat, 7), loadPage(2), loadPage(3)]);
  ready
    .then(async () => {
      await loadCover(40, backMat, 21);
      for (let i = 2; i < order.length; i += 4) {
        await Promise.all(order.slice(i, i + 4).filter((n) => n > 3).map((n) => loadPage(n).catch(() => tick())));
      }
    })
    .catch((e) => console.warn('page textures', e));

  // ---------- state & render loop ----------
  const state = {
    x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1,
    zoom: 1, camX: 0, camY: 0,
    cover: 0, flips: 0, close: 0, scan: 0, scanY: 1, write: 0, fill: 0, bfill: 0, badge: 0,
    float: 1, tilt: 0,
    spin: 0, sway: 0, // spin: extra turn from dragging the hero book · sway: slow hero turntable
  };

  let fitDist = 6;
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    fitDist = Math.max(2.1 / t, 2.8 / (t * camera.aspect));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let visible = true;
  let drawn = true; // false while the canvas is hidden: nothing is drawn, so scrolling the hero costs no 3D work
  const timer = new THREE.Timer();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    timer.update();
    const t = still ? 0 : timer.getElapsed();
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;
    const s = state;
    const f = still ? 0 : s.float;

    // `close` swings everything on the left (cover + turned leaves) back over as one bundle
    const keep = 1 - ease(Math.min(1, Math.max(0, s.close)));
    const cov = s.cover * keep;
    book.position.x = (-BW / 2) * (1 - cov);
    place(coverPivot, cov, coverZR, 0);
    for (let k = 1; k <= LEAVES; k++) {
      place(leaves[k], ease(Math.min(1, Math.max(0, s.flips - (k - 1)))) * keep, zR[k], zL[k]);
    }
    spine.visible = cov < 0.08;
    shadow.scale.set(BW * (1 + cov) * 1.45, BH * 1.4, 1);
    drawTrace(Math.min(1, Math.max(0, s.write)));
    updateFills(s);
    scanMat.opacity = s.scan;
    scan.visible = s.scan > 0.001;
    scan.position.y = s.scanY * (PH / 2);

    rig.position.set(s.x, s.y + Math.sin(t * 0.8) * 0.03 * f, 0);
    rig.rotation.set(
      s.rx - pointer.sy * 0.12 * s.tilt + Math.sin(t * 0.6) * 0.025 * f,
      s.ry + s.spin + pointer.sx * 0.2 * s.tilt + Math.sin(t * 0.45) * 0.03 * f,
      s.rz
    );
    rig.scale.setScalar(s.scale);
    glint.position.set(pointer.sx * 3 * s.tilt + 0.6, -pointer.sy * 2 * s.tilt + 0.8, 2.6);

    camera.position.set(s.camX, s.camY, fitDist * s.zoom);
    camera.lookAt(s.camX, s.camY, 0);
    // the scene above is always kept up to date (the hero props are measured from it); drawing it is skipped while
    // the canvas is hidden — in the hero the book is invisible and only shows in the tour popup (see setDrawn)
    if (drawn) renderer.render(scene, camera);
  }
  frame();

  // screen position (CSS px, viewport) of pixel (px, py) on an even page printed on a leaf back
  const tmpV = new THREE.Vector3();
  function pageToScreen(n, px, py) {
    const m = leafBacks[(n - 2) / 2];
    if (!m) return null;
    m.updateWorldMatrix(true, false);
    tmpV.set((px / PAGE_W - 0.5) * PW, (0.5 - py / PAGE_H) * PH, 0);
    m.localToWorld(tmpV);
    tmpV.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((tmpV.x + 1) / 2) * r.width, y: r.top + ((1 - tmpV.y) / 2) * r.height };
  }

  // on-screen box (viewport CSS px) of the book's front cover — used to pin hero props to its corners
  const coverBox = new THREE.Box3();
  const corner = new THREE.Vector3();
  function bookScreenRect() {
    cover.updateWorldMatrix(true, false);
    coverBox.setFromObject(cover);
    const r = canvas.getBoundingClientRect();
    let l = Infinity, t = Infinity, rt = -Infinity, b = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? coverBox.max.x : coverBox.min.x, i & 2 ? coverBox.max.y : coverBox.min.y, i & 4 ? coverBox.max.z : coverBox.min.z);
      corner.project(camera);
      const x = r.left + ((corner.x + 1) / 2) * r.width;
      const y = r.top + ((1 - corner.y) / 2) * r.height;
      l = Math.min(l, x); rt = Math.max(rt, x); t = Math.min(t, y); b = Math.max(b, y);
    }
    return { left: l, top: t, right: rt, bottom: b };
  }

  return {
    state,
    ready,
    pageToScreen,
    bookScreenRect,
    setVisible(v) {
      visible = v;
    },
    setDrawn(v) {
      drawn = v;
    },
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
  };
}
