import * as THREE from 'three';
import { LANE_X } from './sim';

/**
 * Math Runner 3D, Part 2 (2026-12-18): what the maths adds to the world.
 *   AnswerGates — three lit energy frames across the track, one answer each, in big type above the frame.
 *   Powerups    — floating shield / magnet / boost pickups.
 *   Aura        — the glow round the runner while a shield or boost is on.
 */

const COL = { idle: 0x22d3ee, right: 0x22c55e, wrong: 0xef4444, dim: 0x475569 };

/** One answer label on a canvas: as large as fits. */
const drawLabel = (canvas, text, color) => {
  const c = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(2,6,23,0.82)';
  c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 28); c.fill();
  c.lineWidth = 10; c.strokeStyle = color; c.stroke();
  let size = 150;
  c.font = `900 ${size}px system-ui, sans-serif`;
  while (c.measureText(text).width > w - 50 && size > 40) { size -= 6; c.font = `900 ${size}px system-ui, sans-serif`; }
  c.fillStyle = '#ffffff';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = color; c.shadowBlur = 24;
  c.fillText(text, w / 2, h / 2 + 6);
};

class Gate {
  constructor(parent, geo) {
    this.group = new THREE.Group();
    this.group.visible = false;
    parent.add(this.group);
    this.frames = LANE_X.map((x) => {
      const frame = new THREE.Group();
      frame.position.x = x;
      const glow = new THREE.MeshBasicMaterial({ color: COL.idle });
      const field = new THREE.MeshBasicMaterial({ color: COL.idle, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 256;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      const add = (g, m, px, py, pz = 0) => { const k = new THREE.Mesh(g, m); k.position.set(px, py, pz); frame.add(k); return k; };
      add(geo.post, glow, -1.02, 1.45); add(geo.post, glow, 1.02, 1.45);
      add(geo.top, glow, 0, 2.95);
      add(geo.field, field, 0, 1.45);
      add(geo.sign, sign, 0, 3.75);
      this.group.add(frame);
      return { frame, glow, field, sign, tex, canvas };
    });
    this.z = 0;
    this.state = 'idle';
  }

  show(q, z) {
    this.z = z;
    this.q = q;
    this.state = 'idle';
    this.group.position.set(0, 0, -z);
    this.group.visible = true;
    this.frames.forEach((f, i) => {
      drawLabel(f.canvas, q.options[i], '#22d3ee');
      f.tex.needsUpdate = true;
      f.glow.color.set(COL.idle); f.field.color.set(COL.idle); f.field.opacity = 0.16;
      f.frame.scale.setScalar(1);
    });
  }

  /** Light the right answer green, a wrong pick red, and dim the rest. */
  resolve(picked, right) {
    this.state = 'done';
    this.pulse = 0;
    this.frames.forEach((f, i) => {
      const c = i === right ? COL.right : i === picked ? COL.wrong : COL.dim;
      f.glow.color.set(c); f.field.color.set(c); f.field.opacity = i === right || i === picked ? 0.42 : 0.08;
      if (i === right || i === picked) { drawLabel(f.canvas, this.q.options[i], i === right ? '#22c55e' : '#ef4444'); f.tex.needsUpdate = true; }
    });
    this.right = right;
  }

  update(dt, t, dist, reduced) {
    if (!this.group.visible) return;
    if (dist > this.z + 14) { this.group.visible = false; return; }
    if (this.state === 'idle') {
      const glow = reduced ? 0.2 : 0.16 + Math.sin(t * 5) * 0.06;
      this.frames.forEach((f) => { f.field.opacity = glow; });
    } else if (!reduced) {
      this.pulse += dt;
      const f = this.frames[this.right];
      f.frame.scale.setScalar(1 + Math.max(0, 0.18 - this.pulse * 0.4));
    }
  }

  dispose() { this.frames.forEach((f) => { f.glow.dispose(); f.field.dispose(); f.sign.dispose(); f.tex.dispose(); }); }
}

export class AnswerGates {
  constructor(scene) {
    this.geo = {
      post: new THREE.BoxGeometry(0.16, 2.9, 0.16),
      top: new THREE.BoxGeometry(2.2, 0.16, 0.16),
      field: new THREE.PlaneGeometry(1.88, 2.75),
      sign: new THREE.PlaneGeometry(2.1, 1.05)
    };
    this.gates = [new Gate(scene, this.geo), new Gate(scene, this.geo)];
    this.next = 0;
    this.byId = new Map();
  }

  show(id, q, z) {
    const g = this.gates[this.next];
    this.next = (this.next + 1) % this.gates.length;
    g.show(q, z);
    this.byId.set(id, g);
    this.current = g;
  }

  resolve(picked, right) { this.current?.resolve(picked, right); this.current = null; }

  /** Rebuild from the sim (after Continue): the gate it is waiting on, if any. */
  restore(gate) {
    this.clear();
    if (gate) this.show(gate.id, gate.q, gate.z);
  }

  clear() { this.gates.forEach((g) => { g.group.visible = false; }); this.current = null; this.byId.clear(); }
  update(dt, t, dist, reduced) { this.gates.forEach((g) => g.update(dt, t, dist, reduced)); }
  dispose() { this.gates.forEach((g) => g.dispose()); Object.values(this.geo).forEach((g) => g.dispose()); }
}

/* ── Power-ups ── */

export const POWER_LOOK = {
  shield: { color: 0x38bdf8, label: 'Shield' },
  magnet: { color: 0xf43f5e, label: 'Magnet' },
  boost: { color: 0xf59e0b, label: 'Boost' }
};

export class Powerups {
  constructor(scene) {
    this.scene = scene;
    this.geo = {
      shield: new THREE.OctahedronGeometry(0.42),
      magnet: new THREE.TorusGeometry(0.32, 0.12, 10, 20, Math.PI * 1.3),
      boost: new THREE.ConeGeometry(0.34, 0.8, 4),
      ring: new THREE.TorusGeometry(0.62, 0.04, 8, 32)
    };
    this.mats = Object.fromEntries(Object.entries(POWER_LOOK).map(([k, v]) => [k, new THREE.MeshStandardMaterial({ color: v.color, emissive: v.color, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 })]));
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    this.live = new Map();
  }

  make(kind) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(this.geo[kind], this.mats[kind]);
    if (kind === 'magnet') m.rotation.z = Math.PI * 0.85;
    g.add(m);
    g.add(new THREE.Mesh(this.geo.ring, this.ringMat));
    g.userData.core = m;
    return g;
  }

  sync(list, t) {
    const seen = new Set();
    for (const p of list) {
      if (p.taken) continue;
      seen.add(p.id);
      let g = this.live.get(p.id);
      if (!g) { g = this.make(p.kind); this.scene.add(g); this.live.set(p.id, g); }
      g.position.set(LANE_X[p.lane], 1.1 + Math.sin(t * 3 + p.id) * 0.12, -p.z);
      g.userData.core.rotation.y = t * 2.4;
      g.rotation.y = t * 0.8;
    }
    for (const [id, g] of this.live) if (!seen.has(id)) { g.removeFromParent(); this.live.delete(id); }
  }

  clear() { this.sync([], 0); }
  dispose() { this.clear(); Object.values(this.geo).forEach((g) => g.dispose()); Object.values(this.mats).forEach((m) => m.dispose()); this.ringMat.dispose(); }
}

/** A soft bubble round the runner: blue for a shield, amber while boosting. */
export class Aura {
  constructor(scene) {
    this.geo = new THREE.SphereGeometry(1.05, 20, 14);
    this.mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.scale.set(1, 1.25, 1);
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(sim, t, reduced) {
    const on = sim.boost > 0 || sim.shield;
    this.mesh.visible = on;
    if (!on) return;
    this.mat.color.set(sim.boost > 0 ? 0xf59e0b : 0x38bdf8);
    this.mat.opacity = reduced ? 0.2 : 0.16 + Math.sin(t * 6) * 0.06;
    this.mesh.position.set(sim.x, sim.y + (sim.sliding ? 0.6 : 1.1), -sim.dist);
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
