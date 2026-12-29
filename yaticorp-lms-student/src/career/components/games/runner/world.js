import * as THREE from 'three';
import { LANE_X, KINDS } from './sim';
import { bake } from './merge';

/**
 * Math Runner 3D's world. 2026-12-19 (the user's art brief): a stone causeway through cartoon worlds — over a
 * river in the jungle, across sand in the desert, over ice in the snow. This file owns the sky, the sun, the
 * water and banks, the recycled path tiles, the obstacles, coins and effects; the scenery round it is
 * ./environments.ts, built from the Blender kit. Everything that repeats is pooled or instanced.
 *
 * three.js space: the runner runs towards −z; sim distance d sits at z = −d.
 */
export const SEG = 32;            // one track tile
const TILES = 7;

const canvasTex = (w, h, draw, repeat = null) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};

export class World {
  constructor(scene, quality) {
    this.scene = scene;
    this.q = quality;
    this.trash = [];
    this.t = 0;
    this.buildSky();
    this.buildGround();
    this.buildTrack();
    this.buildMotes();
  }

  keep(x) { this.trash.push(x); return x; }

  buildMotes() {
    const sprite = this.keep(canvasTex(32, 32, (c) => {
      const glow = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(.32, '#ffffffdd');
      glow.addColorStop(1, '#ffffff00');
      c.fillStyle = glow;
      c.fillRect(0, 0, 32, 32);
    }));
    const geo = this.keep(new THREE.BufferGeometry());
    const positions = new THREE.BufferAttribute(new Float32Array(180 * 3), 3);
    for (let i = 0; i < positions.count; i++) {
      const side = i % 2 ? 1 : -1;
      positions.setXYZ(i, side * (3.4 + Math.random() * 7), Math.random() * 12, -Math.random() * 44);
    }
    geo.setAttribute('position', positions);
    const mat = this.keep(new THREE.PointsMaterial({ map: sprite, transparent: true, depthWrite: false }));
    this.motes = new THREE.Points(geo, mat);
    this.scene.add(this.motes);
  }

  buildSky() {
    const s = this.scene;
    s.background = new THREE.Color(0xbfe9ff);
    s.fog = new THREE.Fog(0xc9efe6, 70, 330);
    // Gradient dome: deep blue above, pale at the horizon.
    const skyMat = this.keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x2f8fff) }, mid: { value: new THREE.Color(0x8fd3ff) }, low: { value: new THREE.Color(0xeafcff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 top, mid, low;
        varying vec3 vP;
        void main(){
          float h = vP.y;
          vec3 c = mix(mid, top, smoothstep(0.05, 0.48, h));
          gl_FragColor = vec4(mix(low, c, smoothstep(-0.05, 0.15, h)), 1.0);
          #include <colorspace_fragment>
        }`
    }));
    this.sky = new THREE.Mesh(this.keep(new THREE.SphereGeometry(400, 32, 16)), skyMat);
    s.add(this.sky);
    const sunTex = this.keep(canvasTex(128, 128, (c, w) => {
      const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,250,220,1)'); gr.addColorStop(0.4, 'rgba(255,240,180,.45)'); gr.addColorStop(1, 'rgba(255,240,180,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
    }));
    this.sun = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false, transparent: true })));
    this.sun.scale.setScalar(150);
    s.add(this.sun);
  }

  /** Water (or ice) out to the haze, and a bank of land on each side of it. */
  buildGround() {
    const s = this.scene;
    this.waterTex = this.keep(canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      // Soft ripples: pale crescents on white (the material's colour tints them).
      for (let i = 0; i < 90; i += 1) {
        const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 22;
        c.strokeStyle = `rgba(${i % 2 ? '170,225,245' : '120,190,225'},${0.35 + Math.random() * 0.4})`; c.lineWidth = 1.5 + Math.random() * 2.5;
        for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.35, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      }
    }, [90, 90]));
    this.water = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(700, 700)), this.keep(new THREE.MeshStandardMaterial({ map: this.waterTex, color: 0x2fb8e6, roughness: 0.18, metalness: 0.15 })));
    this.water.rotation.x = -Math.PI / 2; this.water.position.y = -0.85;
    s.add(this.water);
    const landTex = this.keep(canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i += 1) { const v = 200 + Math.floor(Math.random() * 55); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 4); }
    }, [50, 100]));
    const landGeo = this.keep(new THREE.PlaneGeometry(340, 700));
    this.landMat = this.keep(new THREE.MeshStandardMaterial({ map: landTex, color: 0x58b947, roughness: 1 }));
    this.banks = [-1, 1].map((side) => {
      const m = new THREE.Mesh(landGeo, this.landMat);
      m.rotation.x = -Math.PI / 2; m.position.y = -0.3; m.receiveShadow = this.q.shadows; m.userData.side = side;
      s.add(m);
      return m;
    });
    this.bankEdge = 13;
  }

  trackTexture(theme) {
    const ice = theme === 'frost';
    const stones = ice ? ['#b6d9ff', '#caedff', '#a5cbfa', '#deefff']
      : theme === 'desert' ? ['#ffbd7a', '#fda966', '#e8935a', '#ffcf87']
        : ['#ffdcaa', '#f6cd98', '#efc599', '#fbd4a4'];
    const rails = ice ? ['#3553a7', '#64e4ff', '#ffffff', '#9efaff', '#3860ac']
      : ['#b35d0e', '#ffce37', '#fff4a5', '#ffc21f', '#a65300'];
    return this.keep(canvasTex(512, 512, (c, w, h) => {
      // Sunlit paving stones, with worn seams and soft shade near the kerbs.
      c.fillStyle = ice ? '#698fc7' : '#b58969'; c.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row++) {
        for (let col = -1; col < 6; col++) {
          const x = (col + (row % 2) / 2) * w / 6;
          const y = row * h / 8;
          c.fillStyle = stones[(row * 7 + col + 4) % 4];
          c.beginPath(); c.roundRect(x, y, w / 6 - .8, h / 8 - 1, 4); c.fill();
          c.fillStyle = '#fff0c388'; c.fillRect(x + 3, y + 1, w / 6 - 7, 2);
        }
      }
      for (let i = 0; i < 900; i += 1) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,100,140'},.10)`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      const lane = (2.4 / 8.3) * w, gauge = 34, step = h / 8;
      for (const cx of [w / 2 - lane, w / 2, w / 2 + lane]) {
        c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(cx - 62, 0, 124, h);          // the lane's lighter bed
        for (let y = 0; y < h; y += step) {                                               // sleepers
          c.fillStyle = ice ? '#495790' : '#864527'; c.beginPath(); c.roundRect(cx - 52, y + step / 2 - 11, 104, 22, 4); c.fill();
          c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(cx - 50, y + step / 2 - 10, 100, 4);
          c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(cx - 50, y + step / 2 + 7, 100, 4);
        }
        for (const rx of [cx - gauge, cx + gauge]) {                                      // rails
          c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(rx - 3, 0, 12, h);
          const metal = c.createLinearGradient(rx - 6, 0, rx + 6, 0);
          rails.forEach((color, n) => metal.addColorStop(n / 4, color));
          c.fillStyle = metal; c.fillRect(rx - 6, 0, 12, h);
          c.fillStyle = ice ? '#dcffff' : '#ffe680'; c.fillRect(rx - 4, 0, 4, h);
        }
      }
      const shade = c.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, '#582a1688'); shade.addColorStop(.18, '#582a1600');
      shade.addColorStop(.82, '#582a1600'); shade.addColorStop(1, '#582a1688');
      c.fillStyle = shade; c.fillRect(0, 0, w, h);
    }, [1, 4]));
  }

  buildTrack() {
    const s = this.scene;
    this.tracks = { jungle: this.trackTexture('jungle') };
    this.laneMat = this.keep(new THREE.MeshStandardMaterial({ map: this.tracks.jungle, roughness: 0.95, metalness: 0 }));
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x8d8576 });
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x6f685c });
    const proto = new THREE.Group();
    const add = (geo, m, x, y, z = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); proto.add(me); return me; };
    add(new THREE.BoxGeometry(10.6, 0.7, SEG), slabMat, 0, -0.36);
    // Piers under the causeway, down into the water.
    for (const z of [-SEG / 4, SEG / 4]) { add(new THREE.BoxGeometry(11.2, 0.5, 2.6), pierMat, 0, -0.9, z); add(new THREE.BoxGeometry(9.6, 3, 2.0), pierMat, 0, -2.4, z); }
    [slabMat, pierMat].forEach((m) => m.dispose());
    const lanes = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(8.3, SEG)), this.laneMat);
    lanes.rotation.x = -Math.PI / 2; lanes.position.y = 0.004; lanes.receiveShadow = this.q.shadows; lanes.userData.keep = true;
    proto.add(lanes);
    proto.children.filter((c) => !c.userData.keep).forEach((c) => c.geometry && this.trash.push(c.geometry));
    bake(proto, { shadows: this.q.shadows, roughness: 0.9, metalness: 0 }).forEach((g) => this.keep(g));
    this.slabs = proto.children.filter((c) => !c.userData.keep);

    this.tiles = [];
    for (let i = 0; i < TILES; i += 1) {
      const t = i === 0 ? proto : proto.clone();
      t.position.z = (1 - i) * SEG;
      s.add(t);
      this.tiles.push(t);
    }
  }

  /** A world's look (./environments.ts): sky, fog, water or dry land, the tint of the path. */
  setLook(look) {
    const u = this.sky.material.uniforms;
    u.top.value.set(look.sky[0]); u.mid.value.set(look.sky[1]); u.low.value.set(look.sky[2]);
    this.baseLow = u.low.value.clone();
    this.scene.background.set(look.background);
    this.scene.fog.color.set(look.fog[0]); this.scene.fog.near = look.fog[1]; this.scene.fog.far = look.fog[2];
    this.landMat.color.set(look.ground);
    this.water.visible = look.water != null;
    if (look.water != null) { this.water.material.color.set(look.water); this.water.material.roughness = look.waterRough; }
    this.still = look.id === 'frost';     // ice does not ripple
    const jungle = look.id === 'jungle';
    this.motes.material.color.set(this.still ? 0xffffff : jungle ? 0xffff80 : 0xffdf99);
    this.motes.material.size = this.still ? .16 : .22;
    this.motes.material.opacity = this.still ? .95 : jungle ? .82 : .55;
    this.motes.geometry.setDrawRange(0, this.still ? 180 : 80);
    this.bankEdge = look.id === 'jungle' ? 4.5 : look.water != null ? 6 : 0;
    this.laneMat.map = this.tracks[look.id] ??= this.trackTexture(look.id);
    this.laneMat.color.set(look.path);
  }

  /** Level complete: the horizon floods gold for a moment, then eases back. */
  glow(amount) {
    if (!this.baseLow) return;
    this.sky.material.uniforms.low.value.copy(this.baseLow).lerp(new THREE.Color(0xfacc15), amount);
  }

  setQuality(q) { this.q = q; }

  /** Keep the tiles, water and banks round the camera (z = camera's z). */
  update(dt, camZ, reduced) {
    this.t += dt;
    for (const t of this.tiles) if (t.position.z > camZ + SEG * 1.5) t.position.z -= TILES * SEG;
    this.sky.position.z = camZ;
    this.motes.visible = !reduced;
    if (!reduced) {
      // Wrap flakes and sparks beside the lanes, leaving the runner's sightline clear.
      const { geometry, position } = this.motes;
      const points = geometry.attributes.position;
      const travel = position.z - camZ;
      position.set(Math.sin(this.t * .8) * .32, 0, camZ);
      for (let i = 0; i < geometry.drawRange.count; i++) {
        const rise = this.still ? -1.45 : .42;
        points.setY(i, (points.getY(i) + rise * dt + 12) % 12);
        points.setZ(i, THREE.MathUtils.euclideanModulo(points.getZ(i) + travel, 44) - 44);
      }
      points.needsUpdate = true;
    }
    this.sun.position.set(150, 190, camZ - 300);
    const z = Math.round(camZ / 14) * 14 - 200;
    this.water.position.z = z;
    for (const b of this.banks) b.position.set(b.userData.side * (this.bankEdge + 170), this.bankEdge ? -0.3 : -0.62, z);
    if (!reduced && !this.still) { this.waterTex.offset.y = (this.t * 0.012) % 1; this.waterTex.offset.x = Math.sin(this.t * 0.25) * 0.004; }
  }

  dispose() { this.trash.forEach((x) => x.dispose?.()); }
}

/* ───────────────────────── Obstacles (pooled) ───────────────────────── */

// One colour and mark per action: yellow = jump, blue = slide under, red = change lane.
const KIT_OBSTACLE = { barrier: 'ob_jump', gap: 'ob_jump_long', beam: 'ob_slide', crate: 'ob_block', energy: 'ob_block_tall', rover: 'ob_roll' };

export class Obstacles {
  /**
   * 2026-12-19: original cartoon road hazards for the highway.
   *   barrier — a red-and-white roadworks barrier with amber lamps (jump)
   *   gap     — two rows of traffic cones (jump)
   *   beam    — a striped boom across the lane (slide under)
   *   crate   — a parked car (change lane)
   *   energy  — a ROAD CLOSED fence (change lane)
   *   rover   — a little car driving towards the runner (change lane)
   */
  constructor(scene, quality) {
    this.scene = scene;
    this.q = quality;
    this.trash = [];
    this.free = { barrier: [], crate: [], beam: [], energy: [], gap: [], rover: [] };
    this.live = new Map();     // sim id → mesh
    const K = (x) => { this.trash.push(x); return x; };
    const stripes = (a, b) => K(canvasTex(256, 64, (c, w, h) => {
      c.fillStyle = a; c.fillRect(0, 0, w, h);
      c.fillStyle = b;
      for (let x = -h; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 32 + h, 0); c.lineTo(x + h, 0); c.fill(); }
    }));
    const closedTex = K(canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#dc2626'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14);
      c.fillStyle = '#dc2626'; c.font = '900 44px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('ROAD', w / 2, h / 2 - 22); c.fillText('CLOSED', w / 2, h / 2 + 24);
    }));
    const meshTex = K(canvasTex(64, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = 'rgba(100,116,139,.95)'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    }, [6, 6]));
    const std = (color, o = {}) => K(new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o }));
    this.mats = {
      redWhite: K(new THREE.MeshStandardMaterial({ map: stripes('#ffffff', '#e11d48'), roughness: 0.6 })),
      yellowBlack: K(new THREE.MeshStandardMaterial({ map: stripes('#facc15', '#111827'), roughness: 0.6 })),
      post: std(0xf8fafc),
      steel: std(0x94a3b8, { metalness: 0.6, roughness: 0.35 }),
      lamp: K(new THREE.MeshBasicMaterial({ color: 0xffb020 })),
      cone: std(0xff6a13),
      white: std(0xffffff),
      base: std(0x1f2937, { roughness: 0.9 }),
      tyre: std(0x111827, { roughness: 0.95 }),
      glass: std(0x9bd3f5, { roughness: 0.15, metalness: 0.3 }),
      head: K(new THREE.MeshBasicMaterial({ color: 0xfff7c2 })),
      tail: K(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
      carA: std(0x2f80ed, { roughness: 0.35, metalness: 0.2 }),
      carB: std(0xf2c94c, { roughness: 0.35, metalness: 0.2 }),
      carC: std(0xeb5757, { roughness: 0.35, metalness: 0.2 }),
      carD: std(0x27ae60, { roughness: 0.35, metalness: 0.2 }),
      closed: K(new THREE.MeshStandardMaterial({ map: closedTex, roughness: 0.6 })),
      fence: K(new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, side: THREE.DoubleSide, roughness: 0.6, alphaTest: 0.3 }))
    };
    const round = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2); return g; };
    this.geo = {
      foot: K(new THREE.BoxGeometry(0.16, 0.08, 0.6)),
      leg: K(new THREE.BoxGeometry(0.1, 0.95, 0.1)),
      plank: K(new THREE.BoxGeometry(2.0, 0.26, 0.08)),
      lamp: K(new THREE.SphereGeometry(0.09, 10, 8)),
      cone: K(new THREE.ConeGeometry(0.2, 0.62, 14)),
      coneBand: K(new THREE.CylinderGeometry(0.105, 0.135, 0.12, 14)),
      coneBase: K(new THREE.BoxGeometry(0.46, 0.05, 0.46)),
      tall: K(new THREE.CylinderGeometry(0.09, 0.11, 2.7, 10)),
      boom: K(new THREE.BoxGeometry(2.3, 0.3, 0.3)),
      block: K(new THREE.BoxGeometry(0.4, 0.3, 0.5)),
      body: K(round(1.75, 0.62, 3.3)),
      cabin: K(round(1.5, 0.6, 1.7)),
      screen: K(new THREE.BoxGeometry(1.36, 0.42, 1.74)),
      sideGlass: K(new THREE.BoxGeometry(1.52, 0.38, 1.3)),
      wheel: K(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16).rotateZ(Math.PI / 2)),
      light: K(new THREE.BoxGeometry(0.34, 0.14, 0.06)),
      bumper: K(new THREE.BoxGeometry(1.8, 0.16, 0.14)),
      small: K(round(1.6, 0.6, 2.3)),
      smallCabin: K(round(1.36, 0.56, 1.2)),
      smallScreen: K(new THREE.BoxGeometry(1.24, 0.4, 1.24)),
      fencePost: K(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8)),
      fencePanel: K(new THREE.PlaneGeometry(2.0, 2.2)),
      fenceRail: K(new THREE.BoxGeometry(2.1, 0.07, 0.07)),
      sign: K(new THREE.BoxGeometry(1.3, 0.65, 0.05))
    };
  }

  /** The Blender kit has loaded: from now on obstacles are its models (the pool starts again). */
  setKit(kit) {
    this.kit = kit;
    for (const m of this.live.values()) m.removeFromParent();
    for (const list of Object.values(this.free)) { list.forEach((m) => m.removeFromParent()); list.length = 0; }
    this.live.clear();
  }

  make(kind) {
    const g = new THREE.Group();
    const { geo, mats } = this;
    const model = this.kit?.geo[KIT_OBSTACLE[kind]];
    if (model) {
      // yellow hurdle, yellow rollers (jump) · blue bar (slide) · red block, red slab, red drum (change lane)
      const m = new THREE.Mesh(model, this.kit.paint);
      m.castShadow = this.q.shadows;
      if (kind === 'rover') { m.position.y = 0.78; g.userData.roll = m; }
      g.add(m);
      g.userData.kind = kind;
      return g;
    }
    const add = (gm, mm, x, y, z = 0) => { const m = new THREE.Mesh(gm, mm); m.position.set(x, y, z); m.castShadow = this.q.shadows; g.add(m); return m; };
    const car = (paint, body, cabin, screen, len, facing) => {
      add(body, paint, 0, 0.62);
      add(cabin, paint, 0, 1.2, 0.15 * facing);
      add(screen, mats.glass, 0, 1.2, 0.15 * facing);
      if (body === geo.body) add(geo.sideGlass, mats.glass, 0, 1.22, 0.15 * facing);
      for (const x of [-0.8, 0.8]) for (const z of [-len * 0.3, len * 0.3]) add(geo.wheel, mats.tyre, x, 0.34, z);
      // The end the runner sees: tail lights on a parked car, headlights on one driving in.
      for (const x of [-0.6, 0.6]) { add(geo.light, facing > 0 ? mats.head : mats.tail, x, 0.72, len / 2 + 0.01); add(geo.light, facing > 0 ? mats.tail : mats.head, x, 0.72, -len / 2 - 0.01); }
      add(geo.bumper, mats.steel, 0, 0.38, len / 2); add(geo.bumper, mats.steel, 0, 0.38, -len / 2);
    };
    if (kind === 'barrier') {
      for (const x of [-0.85, 0.85]) { add(geo.foot, mats.base, x, 0.04); add(geo.leg, mats.post, x, 0.52); add(geo.lamp, mats.lamp, x, 1.06).castShadow = false; }
      add(geo.plank, mats.redWhite, 0, 0.82); add(geo.plank, mats.redWhite, 0, 0.44);
    } else if (kind === 'gap') {
      for (const z of [-0.8, 0.8]) for (const x of [-0.7, 0, 0.7]) {
        add(geo.coneBase, mats.base, x, 0.025, z); add(geo.cone, mats.cone, x, 0.36, z); add(geo.coneBand, mats.white, x, 0.4, z);
      }
    } else if (kind === 'beam') {
      for (const x of [-1.08, 1.08]) { add(geo.tall, mats.steel, x, 1.35); add(geo.block, mats.base, x, 0.15); add(geo.lamp, mats.lamp, x, 2.76).castShadow = false; }
      add(geo.boom, mats.yellowBlack, 0, 1.55);
    } else if (kind === 'crate') {
      car([mats.carA, mats.carB, mats.carC, mats.carD][Math.floor(Math.random() * 4)], geo.body, geo.cabin, geo.screen, 3.3, -1);
    } else if (kind === 'rover') {
      car(mats.carC, geo.small, geo.smallCabin, geo.smallScreen, 2.3, 1);
    } else {
      for (const x of [-1.02, 1.02]) { add(geo.fencePost, mats.steel, x, 1.2); add(geo.block, mats.base, x, 0.15); }
      add(geo.fencePanel, mats.fence, 0, 1.25).castShadow = false;
      add(geo.fenceRail, mats.steel, 0, 2.36); add(geo.fenceRail, mats.steel, 0, 0.2);
      add(geo.sign, mats.closed, 0, 1.45, 0.05);
    }
    g.userData.kind = kind;
    return g;
  }

  /** Match the meshes to the sim's obstacles: new ones from the pool, gone ones back to it. */
  sync(list) {
    const seen = new Set();
    for (const o of list) {
      seen.add(o.id);
      let m = this.live.get(o.id);
      if (!m) {
        m = this.free[o.kind].pop() || this.make(o.kind);
        m.visible = true;
        m.position.set(LANE_X[o.lane], 0, -o.z);
        m.rotation.set(0, 0, 0);
        this.scene.add(m);
        this.live.set(o.id, m);
      }
      if (KINDS[o.kind].moves) { m.position.z = -o.z; if (!m.userData.roll) m.position.y = Math.sin(performance.now() / 180 + o.id) * 0.08; }
      if (o.hit && !m.userData.knocked && o.kind !== 'gap') { m.userData.knocked = true; m.userData.spin = (Math.random() - 0.5) * 6; }
    }
    for (const [id, m] of this.live) {
      if (seen.has(id)) continue;
      m.visible = false;
      m.userData.knocked = false;
      this.free[m.userData.kind].push(m);
      this.live.delete(id);
    }
  }

  update(dt, reduced) {
    // The amber lamps on barriers and booms wink.
    this.mats.lamp.color.setHex(reduced || Math.floor(performance.now() / 420) % 2 ? 0xffb020 : 0x7a4a00);
    for (const m of this.live.values()) {
      if (m.userData.roll && !reduced) m.userData.roll.rotation.x += dt * 5;
      if (m.userData.knocked) { m.rotation.z += m.userData.spin * dt; m.position.y = Math.min(m.position.y + dt * 2, 1.2); }
    }
  }

  clear() { this.sync([]); }
  dispose() { this.trash.forEach((x) => x.dispose?.()); }
}

/* ───────────────────────── Coins (one instanced mesh) ───────────────────────── */

export class Coins {
  constructor(scene) {
    this.geo = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 24);
    this.geo.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.25 });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, 260);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.d = new THREE.Object3D();
    scene.add(this.mesh);
  }

  /** The kit's coin: a thick gold coin with a star on each face. */
  setKit(kit) {
    if (!kit.geo.coin) return;
    this.geo.dispose(); this.mat.dispose();
    this.geo = kit.geo.coin.clone();
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff9700, emissiveIntensity: 0.62, metalness: 0.24, roughness: 0.28 });
    this.mesh.geometry = this.geo; this.mesh.material = this.mat;
  }

  sync(list, t) {
    let n = 0;
    for (const c of list) {
      if (c.taken || n >= 260) continue;
      this.d.position.set(LANE_X[c.lane], c.y + Math.sin(t * 3 + c.z) * 0.08, -c.z);
      this.d.rotation.set(0, Math.sin(t * 3.2 + c.z * 0.3) * .82, 0);
      this.d.updateMatrix();
      this.mesh.setMatrixAt(n, this.d.matrix);
      n += 1;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.dispose(); }
}

/* ───────────────────────── Bursts and speed lines ───────────────────────── */

export class Effects {
  constructor(scene, quality) {
    this.n = quality.particles;
    this.pos = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.col = new Float32Array(this.n * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.next = 0;
    // Speed streaks: lines that rush past the camera.
    const m = 60;
    this.streakPos = new Float32Array(m * 6);
    this.sgeo = new THREE.BufferGeometry();
    this.sgeo.setAttribute('position', new THREE.BufferAttribute(this.streakPos, 3));
    this.smat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0 });
    this.streaks = new THREE.LineSegments(this.sgeo, this.smat);
    this.streaks.frustumCulled = false;
    this.streakSeed = Array.from({ length: m }, () => [(Math.random() - 0.5) * 16, Math.random() * 7, Math.random() * 60]);
    scene.add(this.streaks);
    this.c = new THREE.Color();
  }

  burst(x, y, z, color, count = 24, speed = 4) {
    this.c.set(color);
    for (let k = 0; k < count; k += 1) {
      const i = this.next; this.next = (this.next + 1) % this.n;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u) * speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = Math.cos(a) * r; this.vel[i * 3 + 1] = Math.abs(u) * speed + 1; this.vel[i * 3 + 2] = Math.sin(a) * r;
      this.life[i] = 0.6 + Math.random() * 0.4;
      this.col[i * 3] = this.c.r; this.col[i * 3 + 1] = this.c.g; this.col[i * 3 + 2] = this.c.b;
    }
  }

  update(dt, camZ, speed01, paused) {
    if (!paused) {
      for (let i = 0; i < this.n; i += 1) {
        if (this.life[i] <= 0) continue;
        this.life[i] -= dt;
        this.vel[i * 3 + 1] -= 9 * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        const f = Math.max(0, this.life[i]);
        if (f <= 0) { this.pos[i * 3 + 1] = -100; }
        this.col[i * 3] *= 0.985; this.col[i * 3 + 1] *= 0.985; this.col[i * 3 + 2] *= 0.985;
      }
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
    // Streaks: only at speed.
    this.smat.opacity = Math.max(0, speed01 - 0.25) * 0.5;
    if (this.smat.opacity > 0) {
      this.streakSeed.forEach((s, i) => {
        if (!paused) s[2] = (s[2] + dt * (40 + speed01 * 60)) % 60;
        const z = camZ - 60 + s[2];
        const len = 1.5 + speed01 * 3;
        this.streakPos.set([s[0], s[1], z, s[0], s[1], z - len], i * 6);
      });
      this.sgeo.attributes.position.needsUpdate = true;
    }
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); this.sgeo.dispose(); this.smat.dispose(); }
}
