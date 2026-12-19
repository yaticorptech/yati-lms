import * as THREE from 'three';
import { bake } from './merge';

/**
 * Math Runner 3D's runner (Part 1, 2026-12-18): an original, stylised teen in streetwear — hoodie, joggers, sneakers,
 * backpack, a styled haircut and a face. Built from a jointed rig (named Object3D joints) and animated with
 * THREE.AnimationMixer clips: idle, run, dodgeL, dodgeR, jump, land, slide, stumble, celebrate, cheer. Smooth cross-fades.
 *
 * Characters are data (CHARACTERS): one rig, different looks — the architecture for character selection.
 *
 * Art direction (2026-12-19): the teens are the game's own heroes and Nova is the default. Cartoon proportions (a big
 * head, chunky sneakers, hands with thumbs), cel shading, and a face that blinks and changes with what is happening.
 * More clips: wrong (a wrong answer), fall (into a gap), victory (level complete, turned to the camera).
 */
/**
 * The runners (Part 3, 2026-12-18): Bolt and Volt are the rigged GLB robot (./glbCharacter.ts), the others this
 * file's procedural rig. (2026-12-19: the robots are off the roster — the runners are the cartoon teens.) `unlock` is stars earned in this game on the platform (starsForGame) — a cosmetic, never
 * bought. Bolt and Nova are always free; Bolt is the default.
 */
export const CHARACTERS = [
  { id: 'nova', model: 'glb', unlock: 0, name: 'Nova', tag: 'Fearless pathfinder · the hero', hoodie: 0xff5a3c, accent: 0x22d3ee, pants: 0x1e2a5a, shoe: 0xf8fafc, sole: 0x22d3ee, hair: 0x2a1a12, skin: 0xc68a5c, eye: 0x6b3f1d, pack: 0xfacc15, hairStyle: 'quiff' },
  { id: 'blaze', model: 'glb', unlock: 3, name: 'Blaze', tag: 'Quick-witted racer', hoodie: 0x7c3aed, accent: 0xfacc15, pants: 0x1e1b4b, shoe: 0xfff7ed, sole: 0xfacc15, hair: 0xb4451f, skin: 0xf1c7a1, eye: 0x15803d, pack: 0x22d3ee, hairStyle: 'bun' },
  { id: 'frost', model: 'glb', unlock: 12, name: 'Frost', tag: 'Cool-headed captain', hoodie: 0xe2e8f0, accent: 0x3b82f6, pants: 0x1e293b, shoe: 0x3b82f6, sole: 0xf8fafc, hair: 0xe5e7eb, skin: 0x8d5a3b, eye: 0x2563eb, pack: 0x7c3aed, hairStyle: 'spikes' }
];
export const characterById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05, ...o });

/** Which face goes with which animation: smile, focus (running), wow (joy), ouch (hit), sad (run over). */
const FACE = { idle: 'smile', run: 'focus', land: 'focus', slide: 'focus', dodgeL: 'focus', dodgeR: 'focus', jump: 'wow', cheer: 'wow', celebrate: 'wow', victory: 'wow', stumble: 'ouch', wrong: 'ouch', fall: 'ouch', stumbleHold: 'sad' };
const BROWS = { smile: [-0.1, 0], focus: [0.22, -0.008], wow: [-0.12, 0.022], ouch: [-0.4, 0.014], sad: [-0.34, 0.004] };
const MOUTH = { smile: 'smile', focus: 'smile', wow: 'open', ouch: 'open', sad: 'frown' };

/** Build the rig. Returns { root, mixer, play(state), update(dt), dispose() }. */
export function buildCharacter(def, { shadows = false } = {}) {
  const geos = [];
  const mats = [];
  const G = (g) => { geos.push(g); return g; };
  const M = (m) => { mats.push(m); return m; };
  const blush = new THREE.Color(def.skin).lerp(new THREE.Color(0xff6b81), 0.45);

  const m = {
    hoodie: M(mat(def.hoodie, { roughness: 0.85 })),
    accent: M(mat(def.accent, { emissive: def.accent, emissiveIntensity: 0.55, roughness: 0.4 })),
    pants: M(mat(def.pants, { roughness: 0.8 })),
    shoe: M(mat(def.shoe, { roughness: 0.45 })),
    sole: M(mat(def.sole, { emissive: def.sole, emissiveIntensity: 0.25 })),
    skin: M(mat(def.skin, { roughness: 0.6 })),
    hair: M(mat(def.hair, { roughness: 0.7 })),
    pack: M(mat(def.pack, { roughness: 0.5, metalness: 0.15 })),
    white: M(mat(0xffffff, { roughness: 0.3 })),
    dark: M(mat(0x0b0f1a, { roughness: 0.3 })),
    iris: M(mat(def.eye ?? 0x6b3f1d, { roughness: 0.25 })),
    blush: M(mat(blush, { roughness: 0.8 })),
    mouth: M(mat(0x4a1420, { roughness: 0.5 })),
    tongue: M(mat(0xf2707f, { roughness: 0.5 })),
    lip: M(mat(0x9a3b3b))
  };

  const joint = (name, parent, x = 0, y = 0, z = 0) => { const j = new THREE.Group(); j.name = name; j.position.set(x, y, z); parent.add(j); return j; };
  const mesh = (geo, material, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const me = new THREE.Mesh(geo, material);
    me.position.set(x, y, z); me.scale.set(sx, sy, sz);
    me.castShadow = shadows;
    parent.add(me);
    return me;
  };
  const ball = (r, w = 14, h = 10) => G(new THREE.SphereGeometry(r, w, h));
  const cap = (r, len, seg = 10) => G(new THREE.CapsuleGeometry(r, len, 4, seg));

  const root = new THREE.Group();
  root.name = 'runner';
  const body = joint('body', root);              // banking / squash happen here, not in clips
  const hips = joint('hips', body, 0, 0.95, 0);
  mesh(cap(0.17, 0.14, 12), m.pants, hips, 0, 0, 0, 1.3, 1, 0.95);
  mesh(G(new THREE.CylinderGeometry(0.235, 0.225, 0.07, 16)), m.hoodie, hips, 0, 0.12, 0, 1, 1, 0.8);   // hoodie hem

  // Legs: thigh → shin → foot. Tapered joggers with a side stripe and a cuff, chunky rounded sneakers.
  [-1, 1].forEach((s) => {
    const side = s < 0 ? 'L' : 'R';
    const thigh = joint(`thigh${side}`, hips, s * 0.12, -0.06, 0);
    mesh(cap(0.1, 0.32), m.pants, thigh, 0, -0.22, 0);
    mesh(G(new THREE.BoxGeometry(0.02, 0.34, 0.05)), m.accent, thigh, s * 0.098, -0.22, 0);            // side stripe
    const shin = joint(`shin${side}`, thigh, 0, -0.44, 0);
    mesh(cap(0.082, 0.3), m.pants, shin, 0, -0.19, 0);
    mesh(G(new THREE.CylinderGeometry(0.09, 0.094, 0.07, 12)), m.accent, shin, 0, -0.35, 0);           // cuff
    const foot = joint(`foot${side}`, shin, 0, -0.42, 0);
    mesh(cap(0.078, 0.17, 12), m.shoe, foot, 0, -0.03, -0.075, 1.2, 1, 0.85).rotation.x = Math.PI / 2;  // upper
    mesh(ball(0.07, 12, 8), m.white, foot, 0, -0.045, -0.2, 1.15, 0.7, 1);                              // toe cap
    mesh(G(new THREE.BoxGeometry(0.19, 0.05, 0.37)), m.sole, foot, 0, -0.095, -0.075);
    mesh(G(new THREE.CylinderGeometry(0.075, 0.08, 0.06, 12)), m.white, foot, 0, 0.035, 0.0);            // ankle collar
    mesh(G(new THREE.BoxGeometry(0.02, 0.05, 0.18)), m.accent, foot, s * 0.094, -0.03, -0.07);          // flash
  });

  // Torso: spine → chest (hoodie, pocket, drawstrings, hood, a "+" emblem), neck → head.
  const spine = joint('spine', hips, 0, 0.1, 0);
  const chest = joint('chest', spine, 0, 0.22, 0);
  mesh(G(new THREE.CapsuleGeometry(0.22, 0.32, 6, 14)), m.hoodie, chest, 0, 0, 0, 1.2, 1, 0.82);
  mesh(G(new THREE.BoxGeometry(0.3, 0.1, 0.05)), m.hoodie, chest, 0, -0.17, -0.17);                     // front pocket
  mesh(G(new THREE.BoxGeometry(0.16, 0.045, 0.02)), m.accent, chest, 0, 0.02, -0.185);                  // emblem: +
  mesh(G(new THREE.BoxGeometry(0.045, 0.16, 0.02)), m.accent, chest, 0, 0.02, -0.185);
  for (const s of [-1, 1]) {
    mesh(G(new THREE.CylinderGeometry(0.011, 0.011, 0.15, 6)), m.white, chest, s * 0.06, 0.16, -0.185);
    mesh(ball(0.018, 8, 6), m.accent, chest, s * 0.06, 0.08, -0.19);                                    // drawstring tips
  }
  mesh(ball(0.17, 16, 12), m.hoodie, chest, 0, 0.25, 0.13, 1.15, 0.78, 0.85);                           // hood, down
  mesh(G(new THREE.TorusGeometry(0.13, 0.045, 8, 18)), m.hoodie, chest, 0, 0.27, 0.01).rotation.x = Math.PI / 2; // collar
  // Backpack: rounded, with straps and a glowing strip.
  mesh(cap(0.15, 0.2, 12), m.pack, chest, 0, -0.03, 0.25, 1.15, 1, 0.62);
  mesh(G(new THREE.BoxGeometry(0.24, 0.045, 0.02)), m.accent, chest, 0, 0.04, 0.345);
  mesh(G(new THREE.BoxGeometry(0.2, 0.13, 0.04)), m.dark, chest, 0, -0.12, 0.335);
  for (const s of [-1, 1]) mesh(G(new THREE.BoxGeometry(0.05, 0.42, 0.04)), m.dark, chest, s * 0.14, 0.02, -0.165);

  const neck = joint('neck', chest, 0, 0.3, 0);
  mesh(G(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10)), m.skin, neck, 0, 0.03, 0);
  // A big cartoon head: about a quarter of the runner's height.
  const head = joint('head', neck, 0, 0.21, 0);
  mesh(ball(0.2, 28, 20), m.skin, head, 0, 0, 0, 0.95, 1, 0.95);
  for (const s of [-1, 1]) mesh(ball(0.045, 10, 8), m.skin, head, s * 0.185, -0.005, 0.01, 0.6, 1, 0.9);  // ears
  mesh(ball(0.021, 8, 6), m.skin, head, 0, -0.03, -0.192, 1, 0.9, 1);                                    // nose
  for (const s of [-1, 1]) mesh(ball(0.032, 10, 8), m.blush, head, s * 0.112, -0.055, -0.146, 1, 0.65, 0.3);

  // Hair: a cap tipped back off the forehead, then the style.
  const hairCap = mesh(G(new THREE.SphereGeometry(0.212, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)), m.hair, head, 0, 0.008, 0.012, 0.98, 1.03, 1.0);
  hairCap.rotation.x = 0.5;
  for (const s of [-1, 1]) mesh(ball(0.05, 10, 8), m.hair, head, s * 0.172, 0.03, -0.07, 0.45, 1.25, 0.9); // sideburns
  if (def.hairStyle === 'quiff') {
    // A swept-up wave with one bright streak.
    mesh(ball(0.095), m.hair, head, 0, 0.19, -0.09, 1.55, 0.85, 1.15);
    mesh(ball(0.08), m.hair, head, 0.02, 0.245, -0.135, 1.35, 0.85, 1.0);
    mesh(ball(0.058), m.hair, head, -0.02, 0.275, -0.185, 1.3, 0.8, 1.0);
    mesh(ball(0.07), m.hair, head, 0, 0.12, 0.17, 1.6, 1.3, 0.8);
    mesh(cap(0.02, 0.15, 6), m.accent, head, 0.1, 0.225, -0.125, 1, 1, 1).rotation.x = -1.05;
  } else if (def.hairStyle === 'bun') {
    // A high bun in a glowing band, a soft fringe and a ponytail.
    mesh(ball(0.095), m.hair, head, 0, 0.245, 0.09);
    mesh(G(new THREE.TorusGeometry(0.062, 0.016, 6, 16)), m.accent, head, 0, 0.19, 0.07).rotation.x = Math.PI / 2.4;
    [-0.095, 0, 0.095].forEach((x, i) => mesh(ball(0.066), m.hair, head, x, 0.135 - (i === 1 ? 0 : 0.012), -0.158, 1, 0.62, 0.55));
    mesh(cap(0.045, 0.2, 8), m.hair, head, 0, 0.0, 0.215, 1, 1, 0.8).rotation.x = 0.3;
  } else {
    // Tall soft spikes, frosted at the tips.
    for (let i = 0; i < 7; i += 1) {
      const x = (i - 3) * 0.052;
      const k = 1 - Math.abs(i - 3) * 0.12;
      mesh(G(new THREE.ConeGeometry(0.055, 0.2 * k, 8)), m.hair, head, x, 0.235 * k + 0.02, -0.06 + (i % 2) * 0.07).rotation.set(-0.35, 0, -x * 2.2);
    }
    mesh(ball(0.07), m.hair, head, 0, 0.12, 0.17, 1.6, 1.2, 0.8);
  }

  // The face is kept out of the bake, so it can blink and change expression (the runner faces −z).
  const face = new THREE.Group();
  face.name = 'face';
  head.add(face);
  const lids = [];
  const brows = [];
  for (const s of [-1, 1]) {
    mesh(ball(0.05, 16, 12), m.white, face, s * 0.075, 0.02, -0.165, 1, 1.25, 0.5);
    mesh(ball(0.031, 14, 10), m.iris, face, s * 0.073, 0.018, -0.186, 1, 1.2, 0.4);
    mesh(ball(0.017, 10, 8), m.dark, face, s * 0.072, 0.018, -0.196, 1, 1.2, 0.4);
    mesh(ball(0.008, 6, 6), m.white, face, s * 0.072 + 0.012, 0.036, -0.2, 1, 1, 0.5);
    const lid = mesh(ball(0.054, 14, 10), m.skin, face, s * 0.075, 0.02, -0.166, 1.05, 1.3, 0.75);
    lid.visible = false; lid.castShadow = false;
    lids.push(lid);
    const brow = mesh(cap(0.011, 0.055, 6), m.hair, face, s * 0.076, 0.103, -0.203);
    brow.userData.s = s;
    brows.push(brow);
  }
  const mouths = {
    smile: mesh(G(new THREE.TorusGeometry(0.04, 0.009, 6, 14, Math.PI)), m.lip, face, 0, -0.07, -0.18),
    frown: mesh(G(new THREE.TorusGeometry(0.034, 0.009, 6, 14, Math.PI)), m.lip, face, 0, -0.115, -0.176),
    open: new THREE.Group()
  };
  mouths.smile.rotation.z = Math.PI;
  face.add(mouths.open);
  mesh(ball(0.04, 12, 10), m.mouth, mouths.open, 0, -0.09, -0.172, 1.1, 0.85, 0.35);
  mesh(G(new THREE.BoxGeometry(0.05, 0.012, 0.01)), m.white, mouths.open, 0, -0.068, -0.187);
  mesh(ball(0.02, 8, 6), m.tongue, mouths.open, 0, -0.108, -0.18, 1.2, 0.6, 0.4);
  let faceNow = '';
  const setFace = (kind) => {
    if (kind === faceNow || !BROWS[kind]) return;
    faceNow = kind;
    Object.entries(mouths).forEach(([k, o]) => { o.visible = k === MOUTH[kind]; });
    brows.forEach((b) => { b.rotation.z = Math.PI / 2 + b.userData.s * BROWS[kind][0]; b.position.y = 0.103 + BROWS[kind][1]; });
  };
  setFace('smile');

  // Headphones round the neck: an accessory.
  mesh(G(new THREE.TorusGeometry(0.115, 0.02, 6, 18, Math.PI)), m.dark, neck, 0, -0.02, 0).rotation.set(Math.PI / 2, 0, Math.PI);
  for (const s of [-1, 1]) mesh(G(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 12)), m.accent, neck, s * 0.115, -0.02, -0.01).rotation.z = Math.PI / 2;

  // Arms: upper arm → forearm → a hand with a thumb.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const up = joint(`arm${side}`, chest, s * 0.29, 0.16, 0);
    mesh(ball(0.085, 12, 10), m.hoodie, up, 0, 0, 0);                                     // shoulder
    mesh(cap(0.072, 0.24), m.hoodie, up, 0, -0.16, 0);
    const fore = joint(`fore${side}`, up, 0, -0.32, 0);
    mesh(cap(0.064, 0.19), m.hoodie, fore, 0, -0.115, 0);
    mesh(G(new THREE.CylinderGeometry(0.07, 0.07, 0.045, 12)), m.accent, fore, 0, -0.235, 0); // cuff
    mesh(ball(0.06, 12, 10), m.skin, fore, 0, -0.295, 0, 0.82, 1.0, 0.62);                    // palm
    mesh(ball(0.05, 10, 8), m.skin, fore, 0, -0.345, -0.005, 0.8, 0.85, 0.55);                // fingers
    mesh(cap(0.019, 0.035, 6), m.skin, fore, -s * 0.012, -0.3, -0.045).rotation.x = 0.7;      // thumb
  }

  // One or two draws per joint instead of a dozen (./merge.js).
  const baked = [];
  ['hips', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR']
    .forEach((n) => baked.push(...bake(root.getObjectByName(n), { shadows, toon: true })));

  // A soft blob shadow (real shadows too on High quality).
  const blob = new THREE.Mesh(G(new THREE.CircleGeometry(0.5, 24)), M(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; blob.name = 'blob';
  root.add(blob);

  const mixer = new THREE.AnimationMixer(root);
  const clips = makeClips();
  const actions = Object.fromEntries(Object.entries(clips).map(([k, c]) => {
    const a = mixer.clipAction(c);
    if (ONCE.has(k)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    return [k, a];
  }));
  let current = null;
  let base = 'idle';
  const play = (name, fade = 0.15) => {
    if (!actions[name]) return;
    if (!ONCE.has(name)) base = name;
    if (current === name && !ONCE.has(name)) return;
    const next = actions[name];
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (current && actions[current] !== next) actions[current].fadeOut(fade);
    current = name;
    setFace(FACE[name] || 'smile');
  };
  mixer.addEventListener('finished', (e) => {
    const name = Object.keys(actions).find((k) => actions[k] === e.action);
    if (name && name === current && name !== 'stumbleHold') play(base, 0.2);
  });
  play('idle', 0);
  let blink = 2;

  return {
    root, body, mixer, actions,
    play,
    /** The state to go back to after a one-shot (run while running, idle in the menu). */
    setBase(name) { base = name; if (!current || !ONCE.has(current)) play(name); },
    get state() { return current; },
    update(dt) {
      mixer.update(dt);
      // Blinks every few seconds (eyes stay wide for the big moments).
      blink -= dt;
      if (blink < -0.11) blink = 2 + Math.random() * 3;
      const shut = blink < 0 && faceNow !== 'wow';
      if (lids[0].visible !== shut) lids.forEach((l) => { l.visible = shut; });
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      geos.forEach((g) => g.dispose());
      baked.forEach((g) => g.dispose());
      mats.forEach((x) => x.dispose());
      root.removeFromParent();
    }
  };
}

const ONCE = new Set(['jump', 'land', 'stumble', 'dodgeL', 'dodgeR', 'stumbleHold', 'cheer', 'wrong', 'fall']);

/* ── Animation clips: rotations as Euler [x, y, z] per joint, keyed in time. ──
   Signs (runner faces −z): +x on a leg/arm swings it forward; −x on a shin bends the knee; −x on the spine leans
   forward; +z raises the right arm sideways (−z the left). */
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const rotTrack = (joint, keys) => {
  const times = keys.map((k) => k[0]);
  const values = keys.flatMap(([, [x, y, z]]) => { q.setFromEuler(e.set(x, y, z)); return [q.x, q.y, q.z, q.w]; });
  return new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, values);
};
const posTrack = (joint, keys) => new THREE.VectorKeyframeTrack(`${joint}.position`, keys.map((k) => k[0]), keys.flatMap((k) => k[1]));
const clip = (name, dur, tracks) => new THREE.AnimationClip(name, dur, tracks);

function makeClips() {
  const P = 0.6; // run cycle
  const H = P / 2;
  const run = clip('run', P, [
    rotTrack('thighL', [[0, [0.95, 0, 0]], [H, [-0.7, 0, 0]], [P, [0.95, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.7, 0, 0]], [H, [0.95, 0, 0]], [P, [-0.7, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.35, 0, 0]], [H * 0.5, [-0.2, 0, 0]], [H, [-1.5, 0, 0]], [H * 1.5, [-1.1, 0, 0]], [P, [-0.35, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.5, 0, 0]], [H * 0.5, [-1.1, 0, 0]], [H, [-0.35, 0, 0]], [H * 1.5, [-0.2, 0, 0]], [P, [-1.5, 0, 0]]]),
    rotTrack('footL', [[0, [0.2, 0, 0]], [H, [0.5, 0, 0]], [P, [0.2, 0, 0]]]),
    rotTrack('footR', [[0, [0.5, 0, 0]], [H, [0.2, 0, 0]], [P, [0.5, 0, 0]]]),
    rotTrack('armL', [[0, [-0.85, 0, -0.12]], [H, [0.95, 0, -0.12]], [P, [-0.85, 0, -0.12]]]),
    rotTrack('armR', [[0, [0.95, 0, 0.12]], [H, [-0.85, 0, 0.12]], [P, [0.95, 0, 0.12]]]),
    rotTrack('foreL', [[0, [1.5, 0, 0]], [H, [1.2, 0, 0]], [P, [1.5, 0, 0]]]),
    rotTrack('foreR', [[0, [1.2, 0, 0]], [H, [1.5, 0, 0]], [P, [1.2, 0, 0]]]),
    rotTrack('spine', [[0, [-0.28, 0.12, 0]], [H, [-0.28, -0.12, 0]], [P, [-0.28, 0.12, 0]]]),
    rotTrack('chest', [[0, [0, -0.18, 0]], [H, [0, 0.18, 0]], [P, [0, -0.18, 0]]]),
    rotTrack('head', [[0, [0.22, 0.06, 0]], [H, [0.22, -0.06, 0]], [P, [0.22, 0.06, 0]]]),
    posTrack('hips', [[0, [0, 0.93, 0]], [H * 0.5, [0, 1.02, 0]], [H, [0, 0.93, 0]], [H * 1.5, [0, 1.02, 0]], [P, [0, 0.93, 0]]])
  ]);

  const idle = clip('idle', 2.4, [
    rotTrack('spine', [[0, [0.02, 0, 0]], [1.2, [-0.02, 0, 0]], [2.4, [0.02, 0, 0]]]),
    rotTrack('chest', [[0, [0, 0.05, 0]], [1.2, [0.03, -0.05, 0]], [2.4, [0, 0.05, 0]]]),
    rotTrack('head', [[0, [0, -0.15, 0]], [1.2, [-0.05, 0.2, 0]], [2.4, [0, -0.15, 0]]]),
    rotTrack('armL', [[0, [0.05, 0, -0.14]], [1.2, [0.1, 0, -0.18]], [2.4, [0.05, 0, -0.14]]]),
    rotTrack('armR', [[0, [0.05, 0, 0.14]], [1.2, [0.1, 0, 0.18]], [2.4, [0.05, 0, 0.14]]]),
    rotTrack('foreL', [[0, [0.25, 0, 0]], [2.4, [0.25, 0, 0]]]),
    rotTrack('foreR', [[0, [0.25, 0, 0]], [2.4, [0.25, 0, 0]]]),
    rotTrack('thighL', [[0, [0, 0, -0.06]], [2.4, [0, 0, -0.06]]]),
    rotTrack('thighR', [[0, [0, 0, 0.06]], [2.4, [0, 0, 0.06]]]),
    rotTrack('shinL', [[0, [0, 0, 0]], [2.4, [0, 0, 0]]]),
    rotTrack('shinR', [[0, [0, 0, 0]], [2.4, [0, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.95, 0]], [1.2, [0, 0.935, 0]], [2.4, [0, 0.95, 0]]])
  ]);

  const jump = clip('jump', 0.62, [
    rotTrack('thighL', [[0, [0.3, 0, 0]], [0.15, [1.4, 0, 0]], [0.45, [1.2, 0, 0]], [0.62, [0.3, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.4, 0, 0]], [0.15, [0.9, 0, 0]], [0.45, [0.8, 0, 0]], [0.62, [0.1, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.4, 0, 0]], [0.15, [-1.9, 0, 0]], [0.45, [-1.6, 0, 0]], [0.62, [-0.4, 0, 0]]]),
    rotTrack('shinR', [[0, [-0.8, 0, 0]], [0.15, [-1.9, 0, 0]], [0.45, [-1.6, 0, 0]], [0.62, [-0.5, 0, 0]]]),
    rotTrack('armL', [[0, [0.4, 0, -0.2]], [0.15, [2.3, 0, -0.5]], [0.62, [0.6, 0, -0.3]]]),
    rotTrack('armR', [[0, [-0.4, 0, 0.2]], [0.15, [2.1, 0, 0.5]], [0.62, [0.5, 0, 0.3]]]),
    rotTrack('foreL', [[0, [0.8, 0, 0]], [0.15, [0.4, 0, 0]], [0.62, [0.9, 0, 0]]]),
    rotTrack('foreR', [[0, [0.8, 0, 0]], [0.15, [0.4, 0, 0]], [0.62, [0.9, 0, 0]]]),
    rotTrack('spine', [[0, [-0.35, 0, 0]], [0.15, [-0.2, 0, 0]], [0.62, [-0.3, 0, 0]]]),
    rotTrack('chest', [[0, [0, 0, 0]], [0.62, [0, 0, 0]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.62, [0.2, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.9, 0]], [0.15, [0, 1.0, 0]], [0.62, [0, 0.95, 0]]])
  ]);

  const land = clip('land', 0.24, [
    posTrack('hips', [[0, [0, 0.78, 0]], [0.24, [0, 0.95, 0]]]),
    rotTrack('thighL', [[0, [0.9, 0, 0]], [0.24, [0.3, 0, 0]]]),
    rotTrack('thighR', [[0, [0.7, 0, 0]], [0.24, [-0.2, 0, 0]]]),
    rotTrack('shinL', [[0, [-1.5, 0, 0]], [0.24, [-0.6, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.3, 0, 0]], [0.24, [-0.6, 0, 0]]]),
    rotTrack('spine', [[0, [-0.5, 0, 0]], [0.24, [-0.3, 0, 0]]]),
    rotTrack('armL', [[0, [0.3, 0, -0.6]], [0.24, [0.2, 0, -0.2]]]),
    rotTrack('armR', [[0, [0.3, 0, 0.6]], [0.24, [0.2, 0, 0.2]]])
  ]);

  const slide = clip('slide', 0.5, [
    posTrack('hips', [[0, [0, 0.42, 0]], [0.25, [0, 0.4, 0]], [0.5, [0, 0.42, 0]]]),
    rotTrack('spine', [[0, [1.05, 0, 0]], [0.5, [1.05, 0, 0]]]),
    rotTrack('chest', [[0, [0.15, 0, 0]], [0.5, [0.15, 0, 0]]]),
    rotTrack('head', [[0, [-0.9, 0, 0]], [0.5, [-0.9, 0, 0]]]),
    rotTrack('thighL', [[0, [1.45, 0, 0]], [0.5, [1.45, 0, 0]]]),
    rotTrack('thighR', [[0, [1.2, 0, 0.1]], [0.5, [1.2, 0, 0.1]]]),
    rotTrack('shinL', [[0, [-0.1, 0, 0]], [0.5, [-0.1, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.2, 0, 0]], [0.5, [-1.2, 0, 0]]]),
    rotTrack('armL', [[0, [-0.6, 0, -0.9]], [0.25, [-0.7, 0, -1.0]], [0.5, [-0.6, 0, -0.9]]]),
    rotTrack('armR', [[0, [1.6, 0, 0.3]], [0.5, [1.6, 0, 0.3]]]),
    rotTrack('foreL', [[0, [0.2, 0, 0]], [0.5, [0.2, 0, 0]]]),
    rotTrack('foreR', [[0, [0.6, 0, 0]], [0.5, [0.6, 0, 0]]])
  ]);

  const stumble = clip('stumble', 0.6, [
    rotTrack('spine', [[0, [-0.3, 0, 0]], [0.12, [-0.9, 0, 0.15]], [0.35, [0.25, 0, -0.1]], [0.6, [-0.28, 0, 0]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.12, [-0.4, 0, 0]], [0.6, [0.2, 0, 0]]]),
    rotTrack('armL', [[0, [0.2, 0, -0.3]], [0.15, [1.8, 0, -1.4]], [0.4, [0.6, 0, -1.0]], [0.6, [-0.6, 0, -0.1]]]),
    rotTrack('armR', [[0, [0.2, 0, 0.3]], [0.15, [1.4, 0, 1.6]], [0.4, [0.4, 0, 1.1]], [0.6, [0.8, 0, 0.1]]]),
    rotTrack('thighL', [[0, [0.6, 0, 0]], [0.2, [-0.3, 0, 0]], [0.6, [0.6, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.5, 0, 0]], [0.2, [0.9, 0, 0]], [0.6, [-0.5, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.5, 0, 0]], [0.2, [-1.2, 0, 0]], [0.6, [-0.5, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.2, 0, 0]], [0.2, [-0.4, 0, 0]], [0.6, [-1.2, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.93, 0]], [0.15, [0, 0.82, 0]], [0.6, [0, 0.93, 0]]])
  ]);

  // The run is over: knocked down onto one knee, and stays there.
  const stumbleHold = clip('stumbleHold', 0.7, [
    posTrack('hips', [[0, [0, 0.93, 0]], [0.35, [0, 0.55, 0]], [0.7, [0, 0.52, 0]]]),
    rotTrack('spine', [[0, [-0.3, 0, 0]], [0.35, [-0.8, 0, 0.1]], [0.7, [-0.55, 0, 0.05]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.7, [0.45, 0.2, 0]]]),
    rotTrack('thighL', [[0, [0.6, 0, 0]], [0.7, [1.5, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.5, 0, 0]], [0.7, [-1.6, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.5, 0, 0]], [0.7, [0.1, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.2, 0, 0]], [0.7, [-2.0, 0, 0]]]),
    rotTrack('armL', [[0, [0.2, 0, -0.3]], [0.7, [0.9, 0, -0.2]]]),
    rotTrack('armR', [[0, [0.2, 0, 0.3]], [0.7, [0.7, 0, 0.3]]]),
    rotTrack('foreL', [[0, [0.6, 0, 0]], [0.7, [1.2, 0, 0]]]),
    rotTrack('foreR', [[0, [0.6, 0, 0]], [0.7, [1.4, 0, 0]]])
  ]);

  const celebrate = clip('celebrate', 1.0, [
    rotTrack('armL', [[0, [2.9, 0, -0.4]], [0.25, [2.7, 0, -0.7]], [0.5, [2.9, 0, -0.4]], [0.75, [2.7, 0, -0.7]], [1, [2.9, 0, -0.4]]]),
    rotTrack('armR', [[0, [2.9, 0, 0.4]], [0.25, [2.7, 0, 0.7]], [0.5, [2.9, 0, 0.4]], [0.75, [2.7, 0, 0.7]], [1, [2.9, 0, 0.4]]]),
    rotTrack('foreL', [[0, [0.3, 0, 0]], [1, [0.3, 0, 0]]]),
    rotTrack('foreR', [[0, [0.3, 0, 0]], [1, [0.3, 0, 0]]]),
    rotTrack('spine', [[0, [0.12, 0, 0]], [0.5, [0.18, 0, 0]], [1, [0.12, 0, 0]]]),
    rotTrack('head', [[0, [-0.25, 0, 0]], [0.5, [-0.3, 0.2, 0]], [1, [-0.25, 0, 0]]]),
    rotTrack('thighL', [[0, [0, 0, -0.05]], [1, [0, 0, -0.05]]]),
    rotTrack('thighR', [[0, [0, 0, 0.05]], [1, [0, 0, 0.05]]]),
    rotTrack('shinL', [[0, [0, 0, 0]], [1, [0, 0, 0]]]),
    rotTrack('shinR', [[0, [0, 0, 0]], [1, [0, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.95, 0]], [0.25, [0, 1.12, 0]], [0.5, [0, 0.95, 0]], [0.75, [0, 1.12, 0]], [1, [0, 0.95, 0]]])
  ]);

  // Side steps: lean into the lane change, arms out for balance (the body also banks in code).
  const dodge = (name, s) => clip(name, 0.28, [
    rotTrack('spine', [[0, [-0.28, 0, 0]], [0.1, [-0.3, 0, s * 0.3]], [0.28, [-0.28, 0, 0]]]),
    rotTrack('armL', [[0, [0.2, 0, -0.2]], [0.1, [0.2, 0, -0.9]], [0.28, [0.2, 0, -0.2]]]),
    rotTrack('armR', [[0, [0.2, 0, 0.2]], [0.1, [0.2, 0, 0.9]], [0.28, [0.2, 0, 0.2]]]),
    rotTrack(s > 0 ? 'thighR' : 'thighL', [[0, [0.3, 0, 0]], [0.1, [0.6, 0, s * 0.4]], [0.28, [0.3, 0, 0]]]),
    rotTrack(s > 0 ? 'shinR' : 'shinL', [[0, [-0.6, 0, 0]], [0.1, [-1.2, 0, 0]], [0.28, [-0.6, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.93, 0]], [0.1, [0, 0.86, 0]], [0.28, [0, 0.93, 0]]])
  ]);

  // A right answer: a fist pump mid-stride, then straight back into the run.
  const cheer = clip('cheer', 0.5, [
    rotTrack('armR', [[0, [0.6, 0, 0.2]], [0.15, [2.9, 0, 0.35]], [0.32, [2.7, 0, 0.3]], [0.5, [0.6, 0, 0.15]]]),
    rotTrack('foreR', [[0, [1.2, 0, 0]], [0.15, [0.3, 0, 0]], [0.5, [1.3, 0, 0]]]),
    rotTrack('armL', [[0, [-0.6, 0, -0.15]], [0.25, [0.5, 0, -0.3]], [0.5, [-0.6, 0, -0.15]]]),
    rotTrack('foreL', [[0, [1.4, 0, 0]], [0.5, [1.4, 0, 0]]]),
    rotTrack('spine', [[0, [-0.28, 0, 0]], [0.15, [-0.05, 0, -0.08]], [0.5, [-0.28, 0, 0]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.15, [-0.2, 0, 0]], [0.5, [0.2, 0, 0]]]),
    rotTrack('thighL', [[0, [0.7, 0, 0]], [0.25, [-0.4, 0, 0]], [0.5, [0.7, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.4, 0, 0]], [0.25, [0.7, 0, 0]], [0.5, [-0.4, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.5, 0, 0]], [0.25, [-1.3, 0, 0]], [0.5, [-0.5, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.3, 0, 0]], [0.25, [-0.5, 0, 0]], [0.5, [-1.3, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.95, 0]], [0.15, [0, 1.08, 0]], [0.5, [0, 0.95, 0]]])
  ]);

  // A wrong answer: flinch back, hands to the head, a shake of the head, then on with the run.
  const wrong = clip('wrong', 0.75, [
    rotTrack('spine', [[0, [-0.28, 0, 0]], [0.14, [0.3, 0, 0]], [0.5, [0.12, 0, 0]], [0.75, [-0.28, 0, 0]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.14, [-0.1, 0.4, 0]], [0.3, [-0.1, -0.4, 0]], [0.46, [-0.05, 0.3, 0]], [0.6, [0, -0.15, 0]], [0.75, [0.2, 0, 0]]]),
    rotTrack('armL', [[0, [0.2, 0, -0.2]], [0.16, [2.5, 0, -0.75]], [0.5, [2.4, 0, -0.7]], [0.75, [-0.5, 0, -0.12]]]),
    rotTrack('armR', [[0, [0.2, 0, 0.2]], [0.16, [2.5, 0, 0.75]], [0.5, [2.4, 0, 0.7]], [0.75, [0.7, 0, 0.12]]]),
    rotTrack('foreL', [[0, [1.0, 0, 0]], [0.16, [2.0, 0, 0]], [0.5, [2.0, 0, 0]], [0.75, [1.4, 0, 0]]]),
    rotTrack('foreR', [[0, [1.0, 0, 0]], [0.16, [2.0, 0, 0]], [0.5, [2.0, 0, 0]], [0.75, [1.3, 0, 0]]]),
    rotTrack('thighL', [[0, [0.5, 0, 0]], [0.25, [-0.35, 0, 0]], [0.5, [0.55, 0, 0]], [0.75, [-0.4, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.4, 0, 0]], [0.25, [0.6, 0, 0]], [0.5, [-0.3, 0, 0]], [0.75, [0.7, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.5, 0, 0]], [0.25, [-1.0, 0, 0]], [0.5, [-0.4, 0, 0]], [0.75, [-1.2, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.0, 0, 0]], [0.25, [-0.4, 0, 0]], [0.5, [-1.0, 0, 0]], [0.75, [-0.5, 0, 0]]]),
    posTrack('hips', [[0, [0, 0.93, 0]], [0.14, [0, 0.86, 0]], [0.75, [0, 0.93, 0]]])
  ]);

  // Into a gap: arms windmill, legs kick, a drop and a scramble back up.
  const fall = clip('fall', 0.85, [
    posTrack('hips', [[0, [0, 0.93, 0]], [0.3, [0, 0.5, 0]], [0.55, [0, 0.62, 0]], [0.85, [0, 0.93, 0]]]),
    rotTrack('spine', [[0, [-0.3, 0, 0]], [0.2, [0.45, 0, 0.12]], [0.5, [-0.7, 0, -0.1]], [0.85, [-0.28, 0, 0]]]),
    rotTrack('head', [[0, [0.2, 0, 0]], [0.2, [-0.5, 0, 0]], [0.5, [0.3, 0.2, 0]], [0.85, [0.2, 0, 0]]]),
    rotTrack('armL', [[0, [0.3, 0, -0.3]], [0.15, [2.9, 0, -1.1]], [0.3, [1.2, 0, -1.6]], [0.45, [2.8, 0, -0.9]], [0.85, [-0.5, 0, -0.12]]]),
    rotTrack('armR', [[0, [0.3, 0, 0.3]], [0.15, [1.3, 0, 1.6]], [0.3, [2.9, 0, 1.0]], [0.45, [1.4, 0, 1.5]], [0.85, [0.7, 0, 0.12]]]),
    rotTrack('foreL', [[0, [0.6, 0, 0]], [0.3, [0.3, 0, 0]], [0.85, [1.4, 0, 0]]]),
    rotTrack('foreR', [[0, [0.6, 0, 0]], [0.3, [0.3, 0, 0]], [0.85, [1.3, 0, 0]]]),
    rotTrack('thighL', [[0, [0.6, 0, 0]], [0.2, [1.5, 0, -0.15]], [0.4, [0.3, 0, 0]], [0.6, [1.3, 0, 0]], [0.85, [0.6, 0, 0]]]),
    rotTrack('thighR', [[0, [-0.4, 0, 0]], [0.2, [0.3, 0, 0.15]], [0.4, [1.5, 0, 0]], [0.6, [0.2, 0, 0]], [0.85, [-0.5, 0, 0]]]),
    rotTrack('shinL', [[0, [-0.5, 0, 0]], [0.2, [-1.7, 0, 0]], [0.4, [-0.6, 0, 0]], [0.6, [-1.6, 0, 0]], [0.85, [-0.5, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.0, 0, 0]], [0.2, [-0.6, 0, 0]], [0.4, [-1.7, 0, 0]], [0.6, [-0.6, 0, 0]], [0.85, [-1.2, 0, 0]]])
  ]);

  // Level complete: turn to face the camera and leap, one fist high, then the other.
  const TURN = Math.PI;
  const victory = clip('victory', 1.2, [
    rotTrack('hips', [[0, [0, TURN, 0]], [0.3, [0, TURN - 0.25, 0]], [0.6, [0, TURN, 0]], [0.9, [0, TURN + 0.25, 0]], [1.2, [0, TURN, 0]]]),
    posTrack('hips', [[0, [0, 0.9, 0]], [0.3, [0, 1.32, 0]], [0.6, [0, 0.9, 0]], [0.9, [0, 1.32, 0]], [1.2, [0, 0.9, 0]]]),
    rotTrack('armR', [[0, [0.6, 0, 0.5]], [0.3, [3.0, 0, 0.3]], [0.6, [0.6, 0, 0.5]], [0.9, [2.2, 0, 0.9]], [1.2, [0.6, 0, 0.5]]]),
    rotTrack('armL', [[0, [0.6, 0, -0.5]], [0.3, [2.2, 0, -0.9]], [0.6, [0.6, 0, -0.5]], [0.9, [3.0, 0, -0.3]], [1.2, [0.6, 0, -0.5]]]),
    rotTrack('foreR', [[0, [1.5, 0, 0]], [0.3, [0.2, 0, 0]], [0.6, [1.5, 0, 0]], [0.9, [0.7, 0, 0]], [1.2, [1.5, 0, 0]]]),
    rotTrack('foreL', [[0, [1.5, 0, 0]], [0.3, [0.7, 0, 0]], [0.6, [1.5, 0, 0]], [0.9, [0.2, 0, 0]], [1.2, [1.5, 0, 0]]]),
    rotTrack('thighL', [[0, [0.5, 0, -0.08]], [0.3, [1.2, 0, -0.1]], [0.6, [0.5, 0, -0.08]], [0.9, [0.2, 0, -0.2]], [1.2, [0.5, 0, -0.08]]]),
    rotTrack('thighR', [[0, [0.5, 0, 0.08]], [0.3, [0.2, 0, 0.2]], [0.6, [0.5, 0, 0.08]], [0.9, [1.2, 0, 0.1]], [1.2, [0.5, 0, 0.08]]]),
    rotTrack('shinL', [[0, [-1.0, 0, 0]], [0.3, [-1.7, 0, 0]], [0.6, [-1.0, 0, 0]], [0.9, [-0.3, 0, 0]], [1.2, [-1.0, 0, 0]]]),
    rotTrack('shinR', [[0, [-1.0, 0, 0]], [0.3, [-0.3, 0, 0]], [0.6, [-1.0, 0, 0]], [0.9, [-1.7, 0, 0]], [1.2, [-1.0, 0, 0]]]),
    rotTrack('spine', [[0, [-0.15, 0, 0]], [0.3, [0.2, 0, 0]], [0.6, [-0.15, 0, 0]], [0.9, [0.2, 0, 0]], [1.2, [-0.15, 0, 0]]]),
    rotTrack('chest', [[0, [0, 0, 0]], [1.2, [0, 0, 0]]]),
    rotTrack('head', [[0, [0.05, 0, 0]], [0.3, [-0.3, 0, 0.08]], [0.6, [0.05, 0, 0]], [0.9, [-0.3, 0, -0.08]], [1.2, [0.05, 0, 0]]])
  ]);

  return { idle, run, jump, land, slide, stumble, stumbleHold, celebrate, cheer, wrong, fall, victory, dodgeL: dodge('dodgeL', -1), dodgeR: dodge('dodgeR', 1) };
}
