import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Math Runner 3D's worlds (2026-12-19, the user's art brief): cartoon worlds built from one modular kit of models
 * made in Blender (scripts/runner-assets/kit.py → public/games/runner/kit.glb). Each piece is one mesh with painted
 * vertex colours, so a world is a handful of instanced draws, tinted per world:
 *   jungle — Jungle Falls: a stone causeway over a river, palms, great trees, cliffs with waterfalls, ruins
 *   desert — Desert Ruins: sand, cacti, pillars and stepped pyramids under a golden sky
 *   frost  — Frost Peaks: snow, pines, an iced-over river and white mountains
 * The level picks the world: five levels each, then round again. The track, water and sky are the World's
 * (./world.js); this file places the scenery and recycles it round the camera.
 */
export type EnvId = 'jungle' | 'desert' | 'frost';
export const KIT_URL = '/games/runner/kit.glb?v=6e7b5eff';

/** One kind of scenery in a world: which model, how many, and where it may stand. */
interface Spec {
  model: string;
  count: number;
  x: [number, number];        // distance from the middle of the path
  s: [number, number];        // size
  y?: number;
  tint?: number;
  face?: boolean;             // turn to face the path (cliffs) instead of any way round
  every?: number;             // evenly spaced along the road (metres) rather than scattered
  paired?: boolean;           // repeat both sides at the same depth
  centre?: boolean;           // stands over the path itself (the arch)
  near?: boolean;             // close to the runner: casts a shadow on High
  with?: string[];            // more models at the very same spots (a cliff's waterfall and foam)
  zones?: [number, number][]; // only on these stretches of the 300 m loop (see ZONE)
}

// Openings along the 300 m scenery loop.
const ZONE: Record<string, [number, number][]> = {
  open: [[60, 90], [160, 205]], grove: [[268, 300]]
};

export interface EnvLook {
  id: EnvId;
  name: string;
  tagline: string;
  sky: [number, number, number];      // top, middle, horizon
  background: number;
  fog: [number, number, number];      // colour, near, far
  hemi: [number, number, number];     // sky colour, ground colour, intensity
  sun: [number, number];              // colour, strength
  rim: number;
  ground: number;                     // the banks
  water: number | null;               // null: dry land right up to the path
  waterRough: number;
  path: number;                       // a tint over the stone path
  cloud: number;
  scenery: Spec[];
}

export const ENVS: Record<EnvId, EnvLook> = {
  jungle: {
    id: 'jungle', name: 'Jungle Falls', tagline: 'A stone causeway through the waterfalls',
    sky: [0x0099f8, 0x55c9ff, 0xd8f6ff], background: 0xa9e4ff, fog: [0xb2e4ff, 17, 138], hemi: [0xfffbf0, 0xffd4ab, 1.38], sun: [0xfff1cf, 2.6], rim: 0xffe8bd,
    ground: 0x3fcf4c, water: 0x14b4f5, waterRough: 0.18, path: 0xffffff, cloud: 0xffffff,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], near: true },
      { model: 'shrine', count: 0, every: 30, x: [0, 0], s: [1, 1], centre: true, near: true },
      { model: 'torch', count: 0, every: 15, x: [4.7, 4.7], s: [1, 1], paired: true, near: true },
      { model: 'garden', count: 0, every: 7, x: [5.63, 5.63], s: [1, 1] },
      { model: 'palm', count: 0, every: 10, x: [6.45, 6.45], s: [1.05, 1.35], near: true },
      { model: 'tree', count: 0, every: 9, x: [12, 12], s: [1.1, 1.7], y: -.34 },
      { model: 'palm', count: 30, x: [15, 30], s: [0.9, 1.5], near: true },
      { model: 'tree', count: 34, x: [20, 70], s: [1.1, 2.2] },
      { model: 'fern', count: 46, x: [13.5, 32], s: [0.9, 1.8] },
      { model: 'bush', count: 0, every: 5, x: [8.8, 8.8], s: [1.6, 2.4], y: -.32 },
      { model: 'rock', count: 22, x: [6.5, 13], s: [1.0, 2.2], y: -0.75, zones: [...ZONE.open, ...ZONE.grove] },
      { model: 'pillar', count: 8, x: [6.5, 9], s: [1.2, 1.7], y: -0.7, zones: ZONE.open },
      { model: 'cliff', count: 7, x: [27, 38], s: [1.5, 2.1], face: true, with: ['waterfall', 'foam'] },
      { model: 'arch', count: 0, every: 68, x: [0, 0], s: [1, 1], y: -0.4, centre: true },
      { model: 'pyramid', count: 2, x: [110, 150], s: [1.1, 1.6], tint: 0xb9c7a6 },
      { model: 'mountain', count: 12, x: [210, 300], s: [80, 140] }
    ]
  },
  desert: {
    id: 'desert', name: 'Desert Ruins', tagline: 'Lost pyramids under a golden sky',
    sky: [0x2496ff, 0xffae80, 0xffe6aa], background: 0xffdc9c, fog: [0xffd592, 18, 165], hemi: [0xfff4dc, 0xe6b877, 1.2], sun: [0xffe2a8, 2.8], rim: 0xffe0b0,
    ground: 0xf7b93e, water: null, waterRough: 0.3, path: 0xfff5e0, cloud: 0xfff1dc,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], tint: 0xf1d5a0, near: true },
      { model: 'torch', count: 0, every: 15, x: [4.7, 4.7], s: [1, 1], paired: true, near: true },
      { model: 'sun_gate', count: 0, every: 42, x: [0, 0], s: [1, 1], centre: true, near: true },
      { model: 'cactus', count: 0, every: 12, x: [7, 7], s: [0.8, 1.5], near: true },
      { model: 'palm', count: 0, every: 22, x: [10, 10], s: [1, 1.45], near: true },
      { model: 'dunes', count: 0, every: 20, x: [23, 23], s: [0.75, 1.08] },
      { model: 'pyramid', count: 0, every: 52, x: [34, 34], s: [0.68, 1] },
      { model: 'rock', count: 44, x: [11, 70], s: [0.9, 2.8], tint: 0xf0a85a },
      { model: 'pillar', count: 20, x: [11, 34], s: [1.0, 1.8], tint: 0xffd08a },
      { model: 'bush', count: 16, x: [11, 26], s: [0.7, 1.2], tint: 0xd8d27a }
    ]
  },
  frost: {
    id: 'frost', name: 'Frost Peaks', tagline: 'Across the frozen river',
    sky: [0x324ad9, 0x80ccff, 0xffdcf4], background: 0xcfe4ff, fog: [0xcde3ff, 20, 175], hemi: [0xffffff, 0xcfe3ff, 1.25], sun: [0xffffff, 2.3], rim: 0xbfe0ff,
    ground: 0xf3f8ff, water: 0x6fcfff, waterRough: 0.08, path: 0xffffff, cloud: 0xffffff,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], tint: 0xd6e6f7, near: true },
      { model: 'torch', count: 0, every: 15, x: [4.7, 4.7], s: [1, 1], paired: true, near: true },
      { model: 'frost_gate', count: 0, every: 42, x: [0, 0], s: [1, 1], centre: true, near: true },
      { model: 'crystal_bank', count: 0, every: 6, x: [6, 6], s: [0.85, 1.08], near: true },
      { model: 'pine', count: 0, every: 7, x: [9.3, 9.3], s: [1.1, 1.55], near: true },
      { model: 'mountain', count: 0, every: 40, x: [61, 61], s: [36, 55] },
      { model: 'pine', count: 80, x: [14, 75], s: [0.9, 2.0], near: true },
      { model: 'rock', count: 40, x: [11, 50], s: [0.9, 2.4], y: -0.6, tint: 0xa9d2f5 },
      { model: 'cliff', count: 4, x: [46, 60], s: [1.5, 2.0], face: true, tint: 0xb9cfe6, with: ['waterfall', 'foam'] }
    ]
  }
};
export const ENV_ORDER: EnvId[] = ['jungle', 'desert', 'frost'];
export const LEVELS_PER_ENV = 5;
export const envForLevel = (level: number): EnvId => ENV_ORDER[Math.floor(Math.max(0, level - 1) / LEVELS_PER_ENV) % ENV_ORDER.length];

/** The kit's models by name, and the materials they share. */
export interface Kit {
  geo: Record<string, THREE.BufferGeometry>;
  paint: THREE.MeshStandardMaterial;      // vertex colours, both sides (leaves are single sheets)
  fall: THREE.MeshStandardMaterial;       // the waterfall: streaks sliding down
  fallTex: THREE.CanvasTexture;
  dispose(): void;
}

export function buildKit(gltf: GLTF): Kit {
  const geo: Record<string, THREE.BufferGeometry> = {};
  gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geo[m.name || o.parent?.name || ''] = m.geometry; });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 46; i += 1) {
    const x = Math.random() * 64, y = Math.random() * 256, h = 30 + Math.random() * 90;
    g.fillStyle = `rgba(${i % 3 ? '120,200,245' : '255,255,255'},${0.25 + Math.random() * 0.4})`;
    g.fillRect(x, y, 1.5 + Math.random() * 3, h); g.fillRect(x, y - 256, 1.5 + Math.random() * 3, h);
  }
  const fallTex = new THREE.CanvasTexture(c);
  fallTex.colorSpace = THREE.SRGBColorSpace;
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
  fallTex.repeat.set(2, 1.5);
  const fall = new THREE.MeshStandardMaterial({ map: fallTex, vertexColors: true, roughness: 0.25, side: THREE.DoubleSide, emissive: 0x9fdcff, emissiveIntensity: 0.25 });
  return { geo, paint, fall, fallTex, dispose() { paint.dispose(); fall.dispose(); fallTex.dispose(); } };
}

interface Item { x: number; y: number; z: number; s: number; r: number }

const SPAN = 300;
const BEHIND = 80;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** One recycled set of instances: placed along `span` metres of road, moved forward as the camera passes. */
class Band {
  mesh: THREE.InstancedMesh;
  items: Item[];
  dummy = new THREE.Object3D();
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], public span = SPAN, shadows = false, tint: number | null = null) {
    // Some of it stands behind the start line too, so the view back up the road is not empty.
    this.items = items.map((it) => ({ ...it, z: it.z + BEHIND }));
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
    this.mesh.count = items.length;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    if (tint != null) { const c = new THREE.Color(tint); items.forEach((_, i) => this.mesh.setColorAt(i, c)); }
    scene.add(this.mesh);
    items.forEach((_, i) => this.place(i));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  place(i: number) {
    const it = this.items[i];
    this.dummy.position.set(it.x, it.y, it.z);
    this.dummy.rotation.set(0, it.r, 0);
    this.dummy.scale.setScalar(it.s);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
  }
  update(camZ: number) {
    let moved = false;
    this.items.forEach((it, i) => { if (it.z > camZ + BEHIND) { it.z -= this.span; moved = true; this.place(i); } });
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}

export class Scenery {
  trash: { dispose(): void }[] = [];
  bands: Band[] = [];
  clouds: Band[];
  cloudMat: THREE.MeshLambertMaterial;
  kit: Kit | null = null;
  current: EnvId = 'jungle';
  t = 0;
  flameGeo = new THREE.PlaneGeometry(2.05, 2.05);
  flameMat: THREE.MeshBasicMaterial;

  constructor(private scene: THREE.Scene, private detail: number, private shadows = false) {
    // One additive instanced layer for all torches, without per-light shadow maps.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const halo = ctx.createRadialGradient(48, 48, 1, 48, 48, 48);
    halo.addColorStop(0, '#fffcd9');
    halo.addColorStop(.16, '#ffb50aff');
    halo.addColorStop(.37, '#ff5100aa');
    halo.addColorStop(1, '#ff3c0000');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 96, 96);
    const glow = new THREE.CanvasTexture(canvas);
    this.flameMat = new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false });
    this.trash.push(this.flameGeo, this.flameMat, glow);
    // Clouds drifting high: there from the first frame, before the kit has loaded.
    const cloudGeo = new THREE.SphereGeometry(1, 12, 8);
    cloudGeo.scale(1, 0.36, 0.7);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.85, fog: false });
    this.trash.push(cloudGeo, this.cloudMat);
    const n = Math.max(8, Math.round(30 * detail));
    const clouds = Array.from({ length: n }, () => ({ x: rand(-260, 260), y: rand(53, 90), z: -rand(0, SPAN * 1.5), s: rand(11, 24), r: 0 }));
    const puffs = clouds.map((c) => ({ ...c, x: c.x + c.s * 0.7, y: c.y - c.s * 0.08, s: c.s * 0.7 }));
    const crowns = clouds.map(c => ({ ...c, x: c.x + c.s * .26, y: c.y + c.s * .2, s: c.s * .76 }));
    this.clouds = [clouds, puffs, crowns].map(items => new Band(scene, cloudGeo, this.cloudMat, items, SPAN * 1.5));
  }

  /** The kit has loaded: build the current world from it. */
  setKit(kit: Kit) { this.kit = kit; this.show(this.current); }

  show(id: EnvId) {
    this.current = ENVS[id] ? id : 'jungle';
    const look = ENVS[this.current];
    this.cloudMat.color.set(look.cloud); this.cloudMat.emissive.set(look.cloud);
    this.bands.forEach((b) => b.dispose());
    this.bands = [];
    const kit = this.kit;
    if (!kit) return;
    for (const spec of look.scenery) {
      const geo = kit.geo[spec.model];
      if (!geo) continue;
      const items: Item[] = [];
      let span = SPAN;
      if (spec.every && spec.zones) {
        // A chunk of the corridor: a row down both sides of its stretches (or over the path), facing each other.
        for (const [from, to] of spec.zones) {
          for (let z = from; z + spec.every <= to + 0.01; z += spec.every) {
            const at = -z - spec.every / 2;
            if (spec.centre) items.push({ x: 0, y: spec.y ?? 0, z: at, s: 1, r: 0 });
            else for (const side of [-1, 1]) items.push({ x: side * spec.x[0], y: spec.y ?? 0, z: at, s: rand(spec.s[0], spec.s[1]), r: side > 0 ? 0 : Math.PI });
          }
        }
      } else if (spec.every) {
        // Evenly spaced: both sides of the path, or over the middle of it.
        // Dense rows need only extend from the recycle point to the fog limit.
        const distance = Math.min(SPAN, look.fog[2] + BEHIND + 10);
        span = Math.ceil(distance / spec.every) * spec.every;
        for (let z = 0; z < span; z += spec.every) {
          if (spec.centre) items.push({ x: 0, y: spec.y ?? 0, z: -z - spec.every / 2, s: 1, r: 0 });
          else for (const side of [-1, 1]) items.push({ x: side * spec.x[0], y: spec.y ?? 0, z: -z - (side > 0 || spec.paired ? spec.every / 2 : 0), s: rand(...spec.s), r: side > 0 ? 0 : Math.PI });
        }
      } else {
        const count = spec.count <= 8 ? spec.count : Math.max(6, Math.round(spec.count * this.detail));
        for (let i = 0; i < count; i += 1) {
          const side = i % 2 ? 1 : -1;
          // Big pieces are spread evenly down the road, small ones scattered.
          let z = spec.count <= 8 ? -(i + rand(0.2, 0.8)) * (SPAN / count) : -rand(0, SPAN);
          if (spec.zones) { const zone = spec.zones[i % spec.zones.length]; z = -rand(zone[0], zone[1]); }
          items.push({ x: side * rand(spec.x[0], spec.x[1]), y: spec.y ?? 0, z, s: rand(spec.s[0], spec.s[1]), r: spec.face ? -side * Math.PI / 2 : rand(0, 6.28) });
        }
      }
      if (spec.model === 'torch') {
        const lights = items.map(p => ({ ...p, r: 0, y: p.y + 2.51, z: p.z + .29 }));
        this.bands.push(new Band(this.scene, this.flameGeo, this.flameMat, lights, span));
      }
      for (const name of [spec.model, ...(spec.with || [])]) {
        const g = kit.geo[name];
        if (!g) continue;
        const frozen = name === 'waterfall' && this.current === 'frost';
        this.bands.push(new Band(this.scene, g, name === 'waterfall' && !frozen ? kit.fall : kit.paint, items, span, this.shadows && !!spec.near, name === 'waterfall' || name === 'foam' ? null : spec.tint ?? null));
      }
    }
  }

  update(dt: number, camZ: number, reduced = false) {
    this.flameMat.opacity = reduced ? .76 : .76 + .09 * Math.sin(this.t * 12);
    for (const b of this.bands) b.update(camZ);
    for (const b of this.clouds) b.update(camZ);
    if (this.kit && !reduced) { this.t += dt; this.kit.fallTex.offset.y = (this.t * 0.9) % 1; }
  }

  dispose() {
    [...this.bands, ...this.clouds].forEach((b) => b.dispose());
    this.trash.forEach((x) => x.dispose());
  }
}
