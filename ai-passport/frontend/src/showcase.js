import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { coverMaps } from './passport.js';

// Hero product showcase — a small studio scene rendered like a product shot:
// X3 Passport (hardbound book with gold foil), X3 Card (glossy laminated card with real thickness)
// and the X3 pin badge (metal coin with an enamel face), on a pearl display stand under a soft key light.
// All three are always on screen; the one in the centre stands on the stand and makes a full turn.

const BASE = '/';
const GROUND = -1.25;
const POD_H = 0.2;
const POD_TOP = GROUND + POD_H;
const HOVER = 0.012; // the hero product stands on the stand

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// ShapeGeometry keeps raw x/y as UVs — remap them to 0..1 over the shape's box
function planarUV(geo, w, h) {
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return geo;
}

export function createShowcase(canvas, { reduce = false, onFocus = () => {}, onOpen = () => {}, onLayout = () => {}, dpr = null, hq = false, still = false, mode = 'showcase' } = {}) {
  const FILM = mode === 'film';
  // phones / small GPUs get the light version (no floor reflection, no bloom, lower resolution)
  const lite = !hq && (window.matchMedia('(max-width: 899.98px)').matches || (navigator.hardwareConcurrency || 8) <= 4);
  const DPR = dpr ?? Math.min(window.devicePixelRatio, lite ? 1.5 : 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = lite ? 1.15 : 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const aniso = renderer.capabilities.getMaxAnisotropy();

  // ---------- the set: a seamless studio cove (floor fades into the backdrop through fog) ----------
  const BG = new THREE.Color('#0a1019'); // night studio, like a car-commercial set
  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 9, 20);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const target = new THREE.Vector3(0, -0.45, 0);

  // ---------- lights: overhead key (short, soft shadows), two coloured rims, low fill, a moving glint ----------
  const key = new THREE.SpotLight(0xfff3df, 48, 24, Math.PI / 7.5, 0.85, 1.6);
  key.position.set(-1.4, 6.6, 3.2);
  key.target.position.set(0, -0.8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  key.shadow.bias = -0.0003;
  key.shadow.radius = 8;
  scene.add(key, key.target);
  const rimL = new THREE.SpotLight(0x8fb4ff, 70, 18, Math.PI / 5, 0.7, 1.5);
  rimL.position.set(-4.2, 2.6, -3.6);
  rimL.target.position.set(0, -0.2, 0);
  const rimR = new THREE.SpotLight(0xffcf8a, 55, 18, Math.PI / 5, 0.7, 1.5);
  rimR.position.set(4.2, 2.2, -3.4);
  rimR.target.position.set(0, -0.2, 0);
  scene.add(rimL, rimL.target, rimR, rimR.target);
  scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x1a2230, 0.32));
  const glint = new THREE.PointLight(0xffffff, 0, 5, 2); // sweeps across the hero product each shot
  glint.position.set(-2, 0.4, 1.6);
  scene.add(glint);

  // ---------- floor: matte studio floor with a faint glossy reflection underneath ----------
  if (!lite) {
    const mirror = new Reflector(new THREE.PlaneGeometry(40, 40), {
      textureWidth: Math.round(canvas.clientWidth * DPR * 0.5) || 512,
      textureHeight: Math.round(canvas.clientHeight * DPR * 0.5) || 512,
      color: 0x5b6573,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.y = GROUND - 0.002;
    scene.add(mirror);
  }
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ color: 0x0d141f, roughness: 0.55, metalness: 0.2, transparent: !lite, opacity: lite ? 1 : 0.72 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND;
  ground.receiveShadow = true;
  scene.add(ground);

  const podium = new THREE.Group();
  const podMat = new THREE.MeshPhysicalMaterial({ color: 0x1b2230, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }); // graphite stand for the night set
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.3, POD_H, 128), podMat);
  pod.castShadow = true;
  pod.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.222, 0.012, 12, 160),
    new THREE.MeshStandardMaterial({ color: 0xd8b77f, metalness: 1, roughness: 0.22 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = POD_H / 2;
  podium.add(pod, ring);
  podium.position.y = GROUND + POD_H / 2;
  scene.add(podium);
  if (FILM) podium.visible = false; // the reveal film has no stand: products stand on the studio floor

  // ---------- chrome X3 logo (film opening) ----------
  const LOGO_W = 3.2;
  const LOGO_H = LOGO_W * (601 / 1066);
  const logo = new THREE.Group();
  const logoMats = [];
  const logoFace = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.95, roughness: 0.2, clearcoat: 1, transparent: true, alphaTest: 0.02, opacity: 0, side: THREE.DoubleSide });
  logoMats.push(logoFace);
  const logoGeo = new THREE.PlaneGeometry(LOGO_W, LOGO_H);
  logo.add(new THREE.Mesh(logoGeo, logoFace));
  for (let i = 1; i <= 8; i++) {
    // a few stacked layers behind the face read as real thickness when the camera arcs
    const m = new THREE.MeshStandardMaterial({ color: 0x59626f, metalness: 1, roughness: 0.35, transparent: true, alphaTest: 0.02, opacity: 0 });
    logoMats.push(m);
    const layer = new THREE.Mesh(logoGeo, m);
    layer.position.z = -0.006 * i;
    logo.add(layer);
  }
  const LOGO_Y = GROUND + 0.4 + LOGO_H / 2;
  logo.position.set(0, LOGO_Y, 0);
  logo.visible = false;
  scene.add(logo);
  const logoFade = { v: 0 };
  const setLogoOpacity = () => logoMats.forEach((m) => (m.opacity = logoFade.v));

  // ---------- products ----------
  const products = []; // { outer, inner, halfH, idx }
  const pickables = [];
  function addProduct(mesh, halfH, idx) {
    const inner = new THREE.Group();
    inner.add(mesh);
    const outer = new THREE.Group();
    outer.add(inner);
    outer.visible = false;
    mesh.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.userData.idx = idx;
        pickables.push(o);
      }
    });
    scene.add(outer);
    products[idx] = { outer, inner, halfH, idx };
  }
  const tex = (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const loader = new THREE.TextureLoader();

  // X3 Passport — 1.25 × 1.742 × 0.16 hardbound book
  const BW = 1.25;
  const BH = 1.742;
  const BD = 0.16;
  const pagesSide = canvasTex(64, 512, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      g.fillStyle = x % 3 === 0 ? '#d8cfb8' : '#f5eedc';
      g.fillRect(x, 0, 1, h);
    }
    g.fillStyle = '#1a2b44';
    g.fillRect(0, 0, 5, h);
    g.fillRect(w - 5, 0, 5, h);
  });
  const pagesTop = canvasTex(512, 64, (g, w, h) => {
    for (let y = 0; y < h; y++) {
      g.fillStyle = y % 3 === 0 ? '#d8cfb8' : '#f5eedc';
      g.fillRect(0, y, w, 1);
    }
    g.fillStyle = '#1a2b44';
    g.fillRect(0, 0, w, 5);
    g.fillRect(0, h - 5, w, 5);
  });
  const spineTex = canvasTex(128, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#0f1d31');
    grd.addColorStop(0.5, '#24395a');
    grd.addColorStop(1, '#0f1d31');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(Math.PI / 2);
    g.fillStyle = '#e3c48f';
    g.font = '600 44px Manrope, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('X 3   P A S S P O R T', 0, 0);
    g.restore();
  });
  const navyBoard = new THREE.MeshPhysicalMaterial({ color: 0x18263b, roughness: 0.6, clearcoat: 0.15 });
  const bookMats = [
    new THREE.MeshStandardMaterial({ map: pagesSide, roughness: 0.85 }), // +x  page edge
    new THREE.MeshPhysicalMaterial({ map: spineTex, roughness: 0.55, clearcoat: 0.15 }), // -x  spine
    new THREE.MeshStandardMaterial({ map: pagesTop, roughness: 0.85 }), // +y
    new THREE.MeshStandardMaterial({ map: pagesTop, roughness: 0.85 }), // -y
    navyBoard.clone(), // +z  front (map set below)
    navyBoard.clone(), // -z  back
  ];
  addProduct(new THREE.Mesh(new THREE.BoxGeometry(BW, BH, BD), bookMats), BH / 2, 0);

  // X3 Card — 1.6 wide, real-card proportions, glossy laminate
  const CW = 1.6;
  const CH = CW * 0.6323;
  const CD = 0.022;
  const cardShape = roundedRect(CW, CH, 0.075);
  const cardBody = new THREE.ExtrudeGeometry(cardShape, { depth: CD, bevelEnabled: false, curveSegments: 16 });
  cardBody.translate(0, 0, -CD / 2);
  const card = new THREE.Group();
  card.add(new THREE.Mesh(cardBody, new THREE.MeshPhysicalMaterial({ color: 0x0c1a3c, roughness: 0.35, clearcoat: 0.6 })));
  const cardFaceGeo = planarUV(new THREE.ShapeGeometry(cardShape, 16), CW, CH);
  const cardFront = new THREE.Mesh(cardFaceGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }));
  cardFront.position.z = CD / 2 + 0.0008;
  const cardBack = new THREE.Mesh(cardFaceGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.18 }));
  cardBack.rotation.y = Math.PI;
  cardBack.position.z = -CD / 2 - 0.0008;
  card.add(cardFront, cardBack);
  addProduct(card, CH / 2, 1);

  // AI India pin badge — rounded-square plate: polished silver rim, domed enamel front,
  // brushed-steel back with the round magnet clasp
  const PS = 1.2; // plate size
  const PR = 0.16; // corner radius
  const PD = 0.07; // plate thickness
  const BR = PS / 2 + 0.02; // half height (incl. bevel) — used for placement
  const badge = new THREE.Group();
  const silver = new THREE.MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.18, clearcoat: 0.4 });
  const plate = new THREE.ExtrudeGeometry(roundedRect(PS, PS, PR), {
    depth: PD,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 6,
    curveSegments: 24,
  });
  plate.translate(0, 0, -PD / 2);
  badge.add(new THREE.Mesh(plate, silver));
  // enamel face: the photo of the badge front, under a glossy epoxy dome
  const FACE_R = 0.13; // corner radius as a fraction of the face size (texture uses the same)
  const faceShape = roundedRect(PS * 0.93, PS * 0.93, PS * 0.93 * FACE_R);
  const faceGeo = new THREE.ShapeGeometry(faceShape, 24);
  {
    const p = faceGeo.attributes.position;
    const uv = faceGeo.attributes.uv;
    const w = PS * 0.93;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / w + 0.5);
    uv.needsUpdate = true;
  }
  const badgeFront = new THREE.Mesh(faceGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 }));
  badgeFront.position.z = PD / 2 + 0.019;
  // brushed-steel back + magnet clasp
  const brushed = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9cdd2';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 190 + Math.random() * 40;
      g.fillStyle = `rgba(${v},${v + 3},${v + 6},0.35)`;
      g.fillRect(0, y, w, 1);
    }
  });
  const steel = new THREE.MeshStandardMaterial({ map: brushed, metalness: 1, roughness: 0.42 });
  const badgeBack = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(faceShape, 24), PS * 0.93, PS * 0.93), steel);
  badgeBack.rotation.y = Math.PI;
  badgeBack.position.z = -PD / 2 - 0.019;
  const magBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 64), silver);
  magBase.rotation.x = Math.PI / 2;
  magBase.position.z = -PD / 2 - 0.045;
  const magCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.06, 64), new THREE.MeshStandardMaterial({ color: 0xd4d8dd, metalness: 1, roughness: 0.25 }));
  magCap.rotation.x = Math.PI / 2;
  magCap.position.z = -PD / 2 - 0.1;
  badge.add(badgeFront, badgeBack, magBase, magCap);
  addProduct(badge, BR, 2);

  // textures (the scene shows as soon as they're in)
  const ready = Promise.all([
    FILM
      ? loadImage(`${BASE}x3-logo.png`).then((img) => {
          // silver logo that keeps the blue accents of the original
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height);
          for (let i = 0; i < d.data.length; i += 4) {
            const r = d.data[i];
            const gg = d.data[i + 1];
            const b = d.data[i + 2];
            const blue = b > r + 50 && b > gg + 10;
            if (blue) {
              d.data[i] = 90;
              d.data[i + 1] = 160;
              d.data[i + 2] = 255;
            } else {
              d.data[i] = d.data[i + 1] = d.data[i + 2] = 236;
            }
          }
          g.putImageData(d, 0, 0);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = aniso;
          logoMats.forEach((m) => {
            m.map = t;
            m.needsUpdate = true;
          });
        })
      : Promise.resolve(),
    loadImage(`${BASE}pages/hi/p01.jpg`).then((img) => {
      const m = coverMaps(img, 7);
      const mat = bookMats[4];
      mat.map = tex(new THREE.CanvasTexture(m.color));
      mat.roughnessMap = new THREE.CanvasTexture(m.rough);
      mat.metalnessMap = new THREE.CanvasTexture(m.metal);
      mat.roughness = 1;
      mat.metalness = 1;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    }),
    loader.loadAsync(`${BASE}pages/md/p40.jpg`).then((t) => {
      bookMats[5].map = tex(t);
      bookMats[5].color.set(0xffffff);
      bookMats[5].needsUpdate = true;
    }),
    loader.loadAsync(`${BASE}ai-card.jpg`).then((t) => {
      cardFront.material.map = tex(t);
      cardFront.material.needsUpdate = true;
    }),
    loader.loadAsync(`${BASE}ai-card-back.jpg`).then((t) => {
      cardBack.material.map = tex(t);
      cardBack.material.needsUpdate = true;
    }),
    loadImage(`${BASE}ai-badge.jpg`).then((img) => {
      // Clean enamel face: zoom past the photo's own rim, clip to the same corner radius as the
      // 3D face (FACE_R), and fill behind with the enamel navy — no stray rim pixels in the corners.
      const N = 1024;
      const t = canvasTex(N, N, (g) => {
        g.fillStyle = '#0c1d42';
        g.fillRect(0, 0, N, N);
        const r = FACE_R * N;
        g.beginPath();
        g.roundRect(0, 0, N, N, r);
        g.clip();
        const z = 1.07;
        g.drawImage(img, (N - N * z) / 2, (N - N * z) / 2, N * z, N * z);
      });
      t.anisotropy = aniso;
      badgeFront.material.map = t;
      badgeFront.material.needsUpdate = true;
    }),
  ]).catch((e) => console.warn('showcase textures', e));

  // ---------- layout ----------
  let narrow = false;
  const slots = () => (narrow ? { sx: 1.3, ss: 0.45, sz: -0.9 } : { sx: 1.95, ss: 0.55, sz: -1.0 });
  const centreY = (p) => POD_TOP + HOVER + p.halfH;
  const sideY = (p, s) => GROUND + 0.03 + p.halfH * s; // side products stand on the floor
  let fitDist = 9;

  let started = false;
  // ---------- camera rig (animated per shot) ----------
  // push: 1 = wide, <1 = closer · orbit: arc around the set (radians) · rise: camera height · look: aim height
  const rig = { push: 1, orbit: 0, rise: 0.55, look: -0.45, tx: 0 };
  const WIDE = () => ({ push: 1, orbit: 0, rise: narrow ? 0.9 : 0.55, look: narrow ? -1.9 : -0.4, tx: narrow ? 0 : -1.25 });

  // ---------- post: depth of field (focus on the hero product), soft bloom, tone map ----------
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(DPR);
  composer.addPass(new RenderPass(scene, camera));
  const bokeh = new BokehPass(scene, camera, { focus: 9, aperture: lite ? 0.0012 : 0.0016, maxblur: lite ? 0.005 : 0.007 });
  composer.addPass(bokeh);
  let bloom = null;
  if (!lite) {
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.16, 0.4, 0.95);
    composer.addPass(bloom);
  }
  composer.addPass(new OutputPass());
  const focusPt = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    narrow = camera.aspect < 1;
    camera.fov = narrow ? 40 : 30; // a touch wider lens on tall screens
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const S = slots();
    if (narrow) {
      // tall screens: frame the hero product big; the side products may sit partly off the edges
      fitDist = Math.max(2.6 / t, 1.45 / (t * camera.aspect));
    } else {
      const halfW = S.sx + (CW * S.ss) / 2 + 0.35 + 1.25;
      fitDist = Math.max(1.9 / t, halfW / (t * camera.aspect));
    }
    // fog starts just behind the set, wherever the camera is
    scene.fog.near = fitDist + 1.5;
    scene.fog.far = fitDist + 13;
    camera.updateProjectionMatrix();
    // caption sits below the floor line of the WIDE shot
    const keep = { ...rig };
    Object.assign(rig, WIDE());
    placeCamera(0);
    camera.updateMatrixWorld();
    const v = new THREE.Vector3(0, GROUND, 0).project(camera);
    onLayout(((1 - v.y) / 2) * h);
    Object.assign(rig, started ? keep : WIDE());
  }
  function placeCamera(time) {
    const drift = reduce || still ? 0 : 1; // still: no free drift (recording a seamless loop)
    const d = fitDist * rig.push;
    const a = rig.orbit + Math.sin(time * 0.11) * 0.04 * drift;
    camera.position.set(Math.sin(a) * d + rig.tx, rig.rise + Math.sin(time * 0.09) * 0.04 * drift, Math.cos(a) * d);
    target.set(rig.tx, rig.look, 0);
    camera.lookAt(target);
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();
  requestAnimationFrame(resize); // layout may not be final on the first call (phones)
  // if the GPU drops the context (phones / tab switches), re-measure once it's back
  canvas.addEventListener('webglcontextrestored', () => requestAnimationFrame(resize));

  // ---------- focus / showcase ----------
  let current = -1;
  let stepTl = null;
  let loopCall = null;
  let paused = false;

  function arrange(k, dur = 0.9) {
    const S = slots();
    const left = (k + 2) % 3;
    const right = (k + 1) % 3;
    const tl = gsap.timeline();
    const put = (p, x, y, z, s, ry) => {
      tl.to(p.outer.position, { x, y, z, duration: dur, ease: 'power3.inOut' }, 0).to(p.outer.scale, { x: s, y: s, z: s, duration: dur, ease: 'power3.inOut' }, 0);
      if (ry != null) tl.to(p.inner.rotation, { y: ry, duration: dur, ease: 'power3.inOut' }, 0);
    };
    // keep every turn within one revolution so nobody spins back the long way
    products.forEach((p) => {
      let a = p.inner.rotation.y % (Math.PI * 2);
      if (a > Math.PI) a -= Math.PI * 2;
      if (a < -Math.PI) a += Math.PI * 2;
      p.inner.rotation.y = a;
    });
    put(products[k], 0, centreY(products[k]), 0, 1, reduce ? 0 : null);
    put(products[left], -S.sx, sideY(products[left], S.ss), S.sz, S.ss, 0.38);
    put(products[right], S.sx, sideY(products[right], S.ss), S.sz, S.ss, -0.38);
    return tl;
  }

  function focus(k) {
    current = k;
    stepTl?.kill();
    loopCall?.kill();
    onFocus(k);
    stepTl = gsap.timeline();
    stepTl.add(arrange(k), 0);
    if (!reduce) {
      const p = products[k];
      const dir = k % 2 ? -1 : 1; // alternate the arc direction shot to shot
      const SHOT = 4.6;
      // 1) pull back to the wide while the products trade places
      stepTl.to(rig, { ...WIDE(), duration: 0.9, ease: 'power2.inOut' }, 0);
      // 2) slow push-in, low hero angle, arcing round the product as it turns
      stepTl.to(rig, { push: 0.84, look: centreY(p) - (narrow ? 1.35 : 0.15), tx: narrow ? 0 : -0.7, rise: narrow ? 0.6 : 0.25, duration: SHOT - 1.2, ease: 'sine.inOut' }, 0.8);
      stepTl.fromTo(rig, { orbit: -0.32 * dir }, { orbit: 0.32 * dir, duration: SHOT - 0.9, ease: 'sine.inOut', immediateRender: false }, 0.7);
      // the product's full turn: front → back → front
      const from = p.inner.rotation.y;
      stepTl.fromTo(p.inner.rotation, { y: from }, { y: Math.PI * 2, duration: SHOT - 0.8, ease: 'expo.inOut', immediateRender: false }, 0.5);
      // a light sweep across its face mid-shot
      stepTl.fromTo(glint.position, { x: -2.2 * dir }, { x: 2.2 * dir, duration: 2.2, ease: 'sine.inOut', immediateRender: false }, 1.4);
      stepTl.fromTo(glint, { intensity: 0 }, { intensity: 2.2, duration: 0.6, yoyo: true, repeat: 1, repeatDelay: 1.0, ease: 'sine.inOut', immediateRender: false }, 1.4);
      loopCall = gsap.delayedCall(SHOT, () => focus((k + 1) % 3));
    }
    if (paused) {
      stepTl.pause();
      loopCall?.pause();
    }
  }

  // products fall onto the stage — a physical drop with a settle
  function drop() {
    const S = slots();
    const tl = gsap.timeline();
    tl.fromTo(podium.scale, { y: 0.001 }, { y: 1, duration: 0.7, ease: 'power3.out' }, 0);
    tl.fromTo(podium.position, { y: GROUND }, { y: GROUND + POD_H / 2, duration: 0.7, ease: 'power3.out' }, 0);
    const plan = [
      [1, -S.sx, S.sz, S.ss, 0.38],
      [2, S.sx, S.sz, S.ss, -0.38],
      [0, 0, 0, 1, 0],
    ];
    plan.forEach(([i, x, z, s, ry], n) => {
      const p = products[i];
      const y = i === 0 ? centreY(p) : sideY(p, s);
      p.outer.visible = true;
      p.outer.position.set(x, y + 4.5, z);
      p.outer.scale.setScalar(s);
      p.inner.rotation.set(0, ry, [0.5, -0.4, 0.25][n]);
      tl.to(p.outer.position, { y, duration: 1.05, ease: 'bounce.out' }, 0.35 + n * 0.22);
      tl.to(p.inner.rotation, { z: 0, duration: 0.9, ease: 'power2.out' }, 0.45 + n * 0.22);
    });
    current = 0;
    return tl;
  }

  function showStatic() {
    const S = slots();
    podium.scale.y = 1;
    products.forEach((p) => (p.outer.visible = true));
    [
      [1, -S.sx, S.sz, S.ss, 0.38],
      [2, S.sx, S.sz, S.ss, -0.38],
      [0, 0, 0, 1, -0.3],
    ].forEach(([i, x, z, s, ry]) => {
      const p = products[i];
      p.outer.position.set(x, i === 0 ? centreY(p) : sideY(p, s), z);
      p.outer.scale.setScalar(s);
      p.inner.rotation.set(0, ry, 0);
    });
  }

  // ---------- the 15-second reveal film ----------
  let filmTl = null;
  function sweep(tl, x0, x1, y, z, at, dur = 1.6, peak = 3) {
    tl.fromTo(glint.position, { x: x0, y, z }, { x: x1, duration: dur, ease: 'sine.inOut', immediateRender: false }, at);
    tl.fromTo(glint, { intensity: 0 }, { intensity: peak, duration: dur / 2, yoyo: true, repeat: 1, ease: 'sine.inOut', immediateRender: false }, at);
  }
  function film() {
    started = true;
    current = -1;
    filmTl?.kill();
    const W = WIDE();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const logoScale = narrow ? 0.62 : 1;
    const logoPush = Math.min(0.95, ((LOGO_W * logoScale) / 2 / 0.72 / (t * camera.aspect)) / fitDist);
    const sx = narrow ? 1.25 : 1.65;
    const ss = narrow ? 0.62 : 1;
    const plan = [
      // [product, x, z, turn, scale]
      [1, -sx, 0.45, 0.38, ss],
      [2, sx, 0.35, -0.42, ss],
      [0, 0, -0.05, 0, narrow ? 0.8 : 1],
    ];
    // reset
    products.forEach((p) => (p.outer.visible = false));
    logo.visible = true;
    logo.position.set(0, LOGO_Y, 0);
    logo.scale.setScalar(logoScale * 0.92);
    logoFade.v = 0;
    setLogoOpacity();
    Object.assign(rig, { push: logoPush, orbit: -0.28, rise: LOGO_Y + 0.15, look: LOGO_Y, tx: 0 });

    const tl = gsap.timeline();
    // 0–3.5s · the logo appears out of the dark, a light runs across it
    tl.to(logoFade, { v: 1, duration: 1.4, ease: 'power2.out', onUpdate: setLogoOpacity }, 0.2)
      .to(logo.scale, { x: logoScale, y: logoScale, z: logoScale, duration: 2.8, ease: 'power2.out' }, 0.2)
      .to(rig, { orbit: 0.1, push: logoPush * 0.93, duration: 3.4, ease: 'sine.inOut' }, 0);
    sweep(tl, -2.6, 2.6, LOGO_Y + 0.4, 1.3, 0.9, 1.9, 5);
    tl.to(logo.position, { y: LOGO_Y + 1.6, duration: 1.0, ease: 'power2.in' }, 3.2)
      .to(logoFade, { v: 0, duration: 0.8, ease: 'power1.in', onUpdate: setLogoOpacity }, 3.35)
      .call(() => (logo.visible = false), null, 4.3)
      // pull back to a low wide shot
      .to(rig, { push: 1.05, orbit: -0.3, rise: narrow ? 0.7 : 0.3, look: narrow ? -1.7 : -0.6, tx: W.tx * 0.4, duration: 2.2, ease: 'power2.inOut' }, 3.4);
    // 4–6s · the three products drop onto the floor
    plan.forEach(([i, x, z, ry, sc], n) => {
      const p = products[i];
      const y = GROUND + p.halfH * sc + 0.002;
      const at = 4.0 + n * 0.35;
      tl.call(() => {
        p.outer.visible = true;
        p.outer.position.set(x, y + 5, z);
        p.outer.scale.setScalar(sc);
        p.inner.rotation.set(0, ry, [0.5, -0.4, 0.25][n]);
      }, null, at - 0.01);
      tl.to(p.outer.position, { y, duration: 1.1, ease: 'bounce.out' }, at);
      tl.to(p.inner.rotation, { z: 0, duration: 0.9, ease: 'power2.out' }, at + 0.1);
    });
    // 6–12.5s · slow low arc around the trio, a light sweeps across each product in turn
    tl.to(rig, { orbit: 0.3, push: 0.9, rise: narrow ? 0.5 : 0.15, duration: 6.3, ease: 'sine.inOut' }, 6.0)
      .to(products[0].inner.rotation, { y: -0.28, duration: 6, ease: 'sine.inOut' }, 6.3)
      .to(products[1].inner.rotation, { y: 0.12, duration: 6, ease: 'sine.inOut' }, 6.3)
      .to(products[2].inner.rotation, { y: -0.16, duration: 6, ease: 'sine.inOut' }, 6.3);
    sweep(tl, -sx - 1.2, -sx + 1.2, GROUND + 0.9, 1.6, 7.0);
    sweep(tl, -1.2, 1.2, GROUND + 1.3, 1.5, 8.8);
    sweep(tl, sx - 1.2, sx + 1.2, GROUND + 1.0, 1.6, 10.6);
    // 12.5–15s · settle on the hero composition and hold
    tl.to(rig, { ...W, duration: 2.4, ease: 'power2.inOut' }, 12.4).to({}, { duration: 0.2 }, 14.8);
    filmTl = tl;
    if (paused) tl.pause();
    return tl;
  }
  // compile every shader up front so nothing hitches mid-film (and before recording)
  function warm() {
    const was = products.map((p) => p.outer.visible);
    products.forEach((p) => (p.outer.visible = true));
    const lv = logo.visible;
    logo.visible = true;
    renderer.compile(scene, camera);
    products.forEach((p, i) => (p.outer.visible = was[i]));
    logo.visible = lv;
  }

  // ---------- picking: centre product opens, a side product comes forward ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData.idx : -1;
  }
  canvas.addEventListener('click', (e) => {
    if (!started) return;
    const i = pick(e);
    if (i < 0) return;
    if (FILM) return onOpen(i); // in the film every product opens straight away
    if (i === current) onOpen(i);
    else focus(i);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !started) return;
    canvas.style.cursor = pick(e) >= 0 ? 'pointer' : '';
  });

  // ---------- render loop ----------
  let visible = true;
  new IntersectionObserver(([en]) => (visible = en.isIntersecting)).observe(canvas);
  const timer = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    timer.update();
    const t = timer.getElapsed();
    placeCamera(t);
    // keep the hero product in focus (the side products fall into a soft blur)
    if (FILM && logo.visible) focusPt.copy(logo.position);
    else products[current < 0 ? 0 : current].outer.getWorldPosition(focusPt);
    bokeh.uniforms.focus.value = camera.position.distanceTo(focusPt);
    composer.render();
  });

  return {
    ready,
    drop,
    film,
    warm,
    start() {
      started = true;
      if (reduce) {
        showStatic();
        current = 0;
        onFocus(0);
        return;
      }
      focus(current < 0 ? 0 : current);
    },
    showStatic,
    get current() {
      return current;
    },
    setPaused(p) {
      if (p === paused) return;
      paused = p;
      if (p) {
        stepTl?.pause();
        loopCall?.pause();
        filmTl?.pause();
      } else {
        stepTl?.resume();
        loopCall?.resume();
        if (filmTl && filmTl.progress() < 1) filmTl.resume();
      }
    },
  };
}
