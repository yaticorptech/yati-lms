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
export const KIT_URL = '/games/runner/kit.glb';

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
  centre?: boolean;           // stands over the path itself (the arch)
  near?: boolean;             // close to the runner: casts a shadow on High
  with?: string[];            // more models at the very same spots (a cliff's waterfall and foam)
  zones?: [number, number][]; // only on these stretches of the 300 m loop (see ZONE)
}

/**
 * The road is a corridor that changes every few seconds (2026-12-19): the 300 m loop is cut into short chunks,
 * each with its own tall, close scenery — walls, a tunnel, a row of towers, an open stretch, a row of big trees.
 */
const ZONE = {
  walls: [[0, 60], [205, 250]], tunnel: [[90, 108], [250, 268]], towers: [[108, 160]], open: [[60, 90], [160, 205]], grove: [[268, 300]]
} as Record<string, [number, number][]>;
/** The corridor pieces every world shares, in that world's two colours. */
const corridor = (wall: number, tower: number, tunnel: number, tree: string, treeSize: [number, number], treeTint?: number): Spec[] => [
  { model: 'c_wall', count: 0, every: 8, x: [6.4, 6.4], s: [0.9, 1.25], y: -0.8, tint: wall, zones: ZONE.walls },
  { model: 'c_tunnel', count: 0, every: 6, x: [0, 0], s: [1, 1], y: -0.6, tint: tunnel, centre: true, zones: ZONE.tunnel },
  { model: 'c_tower', count: 0, every: 10, x: [6.6, 6.6], s: [0.85, 1.3], y: -0.8, tint: tower, zones: ZONE.towers },
  { model: tree, count: 0, every: 5, x: [7.2, 7.2], s: treeSize, tint: treeTint, near: true, zones: ZONE.grove },
  { model: tree, count: 0, every: 10, x: [7.4, 7.4], s: treeSize, tint: treeTint, near: true, zones: ZONE.open }
];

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
    sky: [0x1f86ff, 0x6fcbff, 0xc9f4ff], background: 0xa9e4ff, fog: [0xa4e6ee, 95, 380], hemi: [0xffffff, 0x7fcf8a, 1.15], sun: [0xfff1cf, 2.6], rim: 0xcffff0,
    ground: 0x3fcf4c, water: 0x14b4f5, waterRough: 0.18, path: 0xffffff, cloud: 0xffffff,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], near: true },
      { model: 'torch', count: 0, every: 24, x: [5.2, 5.2], s: [1, 1], y: -0.3, near: true },
      ...corridor(0x52d273, 0xffb347, 0x38cfc0, 'palm', [1.5, 2.1]),
      { model: 'palm', count: 30, x: [15, 30], s: [0.9, 1.5], near: true },
      { model: 'tree', count: 34, x: [20, 70], s: [1.1, 2.2] },
      { model: 'fern', count: 46, x: [13.5, 32], s: [0.9, 1.8] },
      { model: 'bush', count: 26, x: [13.5, 26], s: [0.9, 1.5] },
      { model: 'rock', count: 22, x: [6.5, 13], s: [1.0, 2.2], y: -0.75, zones: [...ZONE.open, ...ZONE.grove] },
      { model: 'pillar', count: 8, x: [6.5, 9], s: [1.2, 1.7], y: -0.7, zones: ZONE.open },
      { model: 'cliff', count: 5, x: [44, 58], s: [1.5, 2.1], face: true, with: ['waterfall', 'foam'] },
      { model: 'arch', count: 0, every: 150, x: [0, 0], s: [1, 1], y: -0.4, centre: true },
      { model: 'pyramid', count: 2, x: [110, 150], s: [1.1, 1.6], tint: 0xb9c7a6 },
      { model: 'mountain', count: 12, x: [210, 300], s: [80, 140] }
    ]
  },
  desert: {
    id: 'desert', name: 'Desert Ruins', tagline: 'Lost pyramids under a golden sky',
    sky: [0x2496ff, 0xffc978, 0xffe9b8], background: 0xffdc9c, fog: [0xffd592, 95, 370], hemi: [0xfff4dc, 0xe6b877, 1.2], sun: [0xffe2a8, 2.8], rim: 0xffe0b0,
    ground: 0xf7b93e, water: null, waterRough: 0.3, path: 0xffe9c4, cloud: 0xfff1dc,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], tint: 0xf1d5a0, near: true },
      { model: 'torch', count: 0, every: 24, x: [5.2, 5.2], s: [1, 1], tint: 0xf1d5a0, near: true },
      ...corridor(0xff9a3c, 0xff6f61, 0xffd166, 'cactus', [2.2, 3.2]),
      { model: 'cactus', count: 46, x: [12, 60], s: [0.9, 1.8], near: true },
      { model: 'palm', count: 14, x: [12, 30], s: [1.0, 1.5], near: true },
      { model: 'rock', count: 44, x: [11, 70], s: [0.9, 2.8], tint: 0xf0a85a },
      { model: 'pillar', count: 20, x: [11, 34], s: [1.0, 1.8], tint: 0xffd08a },
      { model: 'pillar', count: 8, x: [6.5, 9], s: [1.3, 1.8], tint: 0xffd08a, zones: ZONE.open },
      { model: 'bush', count: 16, x: [11, 26], s: [0.7, 1.2], tint: 0xd8d27a },
      { model: 'arch', count: 0, every: 150, x: [0, 0], s: [1, 1], y: -0.4, tint: 0xf0d19a, centre: true },
      { model: 'pyramid', count: 6, x: [60, 130], s: [0.8, 1.7] },
      { model: 'mountain', count: 12, x: [210, 300], s: [80, 140], tint: 0xf0a868 }
    ]
  },
  frost: {
    id: 'frost', name: 'Frost Peaks', tagline: 'Across the frozen river',
    sky: [0x2f6dff, 0x9cc8ff, 0xe4f3ff], background: 0xcfe4ff, fog: [0xcfe5ff, 85, 350], hemi: [0xffffff, 0xcfe3ff, 1.25], sun: [0xffffff, 2.3], rim: 0xbfe0ff,
    ground: 0xf3f8ff, water: 0x6fcfff, waterRough: 0.08, path: 0xdfeaf7, cloud: 0xffffff,
    scenery: [
      { model: 'wall', count: 0, every: 4, x: [4.42, 4.42], s: [1, 1], tint: 0xd6e6f7, near: true },
      { model: 'torch', count: 0, every: 24, x: [5.2, 5.2], s: [1, 1], y: -0.3, near: true },
      ...corridor(0x5fc2ff, 0xb39dfa, 0x3f9bff, 'pine', [1.6, 2.2]),
      { model: 'pine', count: 80, x: [14, 75], s: [0.9, 2.0], near: true },
      { model: 'rock', count: 40, x: [11, 50], s: [0.9, 2.4], y: -0.6, tint: 0xa9d2f5 },
      { model: 'pillar', count: 8, x: [6.5, 9], s: [1.2, 1.6], y: -0.7, tint: 0xa9d2f5, zones: ZONE.open },
      { model: 'cliff', count: 4, x: [46, 60], s: [1.5, 2.0], face: true, tint: 0xb9cfe6, with: ['waterfall', 'foam'] },
      { model: 'arch', count: 0, every: 150, x: [0, 0], s: [1, 1], y: -0.4, tint: 0xc6dcf2, centre: true },
      { model: 'mountain', count: 18, x: [210, 300], s: [80, 140] }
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

  constructor(private scene: THREE.Scene, private detail: number, private shadows = false) {
    // Clouds drifting high: there from the first frame, before the kit has loaded.
    const cloudGeo = new THREE.SphereGeometry(1, 12, 8);
    cloudGeo.scale(1, 0.36, 0.7);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, fog: false });
    this.trash.push(cloudGeo, this.cloudMat);
    const n = Math.max(8, Math.round(30 * detail));
    const clouds = Array.from({ length: n }, () => ({ x: rand(-260, 260), y: rand(70, 130), z: -rand(0, SPAN * 1.5), s: rand(14, 34), r: 0 }));
    const puffs = clouds.map((c) => ({ ...c, x: c.x + c.s * 0.7, y: c.y - c.s * 0.08, s: c.s * 0.7 }));
    this.clouds = [new Band(scene, cloudGeo, this.cloudMat, clouds, SPAN * 1.5), new Band(scene, cloudGeo, this.cloudMat, puffs, SPAN * 1.5)];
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
        span = Math.ceil(SPAN / spec.every) * spec.every;
        for (let z = 0; z < span; z += spec.every) {
          if (spec.centre) items.push({ x: 0, y: spec.y ?? 0, z: -z - spec.every / 2, s: 1, r: 0 });
          else for (const side of [-1, 1]) items.push({ x: side * spec.x[0], y: spec.y ?? 0, z: -z - (side > 0 ? spec.every / 2 : 0), s: 1, r: side > 0 ? 0 : Math.PI });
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
      for (const name of [spec.model, ...(spec.with || [])]) {
        const g = kit.geo[name];
        if (!g) continue;
        const frozen = name === 'waterfall' && this.current === 'frost';
        this.bands.push(new Band(this.scene, g, name === 'waterfall' && !frozen ? kit.fall : kit.paint, items, span, this.shadows && !!spec.near, name === 'waterfall' || name === 'foam' ? null : spec.tint ?? null));
      }
    }
  }

  update(dt: number, camZ: number, reduced = false) {
    for (const b of this.bands) b.update(camZ);
    for (const b of this.clouds) b.update(camZ);
    if (this.kit && !reduced) { this.t += dt; this.kit.fallTex.offset.y = (this.t * 0.9) % 1; }
  }

  dispose() {
    [...this.bands, ...this.clouds].forEach((b) => b.dispose());
    this.trash.forEach((x) => x.dispose());
  }
}
