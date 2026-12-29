import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Math Runner 3D's runner (2026-12-19): public/games/runner/hero.glb, modelled, rigged and animated in Blender from
 * the user's character sheet (scripts/runner-assets/hero.py) — one skinned mesh with painted vertex colours and
 * nine clips. They are mapped onto the game's states, so it plugs into RunnerGame exactly like the procedural
 * stand-in in ./character.js:  { root, body, mixer, actions, play, setBase, state, update, dispose }
 */
export const GLB_URL = '/games/runner/hero.glb?v=fc629561';

/** Game state → clip in the file, and how it plays. */
const CLIP_MAP: Record<string, { clip: string; once?: boolean; speed?: number }> = {
  idle: { clip: 'Idle' },
  run: { clip: 'Run', speed: 1.15 },
  jump: { clip: 'Jump', once: true, speed: 1.1 },
  land: { clip: 'Run', once: true, speed: 1.6 },
  slide: { clip: 'Slide' },
  stumble: { clip: 'Stumble', once: true },
  stumbleHold: { clip: 'Death', once: true },
  celebrate: { clip: 'Victory' },
  cheer: { clip: 'Cheer', once: true, speed: 1.3 },
  wrong: { clip: 'Wrong', once: true },
  fall: { clip: 'Stumble', once: true },
  victory: { clip: 'Victory' },
  dodgeL: { clip: 'Run', once: true, speed: 1.6 },
  dodgeR: { clip: 'Run', once: true, speed: 1.6 }
};

export interface CharacterDef { id: string; name: string; tint?: number | null; accent?: number }

export interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  play(name: string, fade?: number): void;
  setBase(name: string): void;
  readonly state: string | null;
  update(dt: number): void;
  dispose(): void;
}

const HEIGHT = 2.05; // metres, hair and all: a big-headed cartoon runner reads better a little large

export function buildGlbCharacter(gltf: GLTF, def: CharacterDef, { shadows = false } = {}): Rig {
  const model = cloneSkinned(gltf.scene) as THREE.Group;
  const owned: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = shadows;
    m.frustumCulled = false;
    // Each runner gets its own copy of the body colour, so tints never leak between previews.
    const src = m.material as THREE.MeshStandardMaterial;
    if (src && src.name === 'Main' && def.tint != null) {
      const c = src.clone();
      c.color.set(def.tint);
      if (def.accent != null) { c.emissive = new THREE.Color(def.accent); c.emissiveIntensity = 0.12; }
      owned.push(c);
      m.material = c;
    }
  });
  // Fit to the game's scale, feet on the ground, facing down the track (−z).
  // Measured from the rigid parts only: a skinned part's box is wrong until its bones have been posed, which
  // made the whole robot come out a hundred times too small.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverse((o) => { const part = o as THREE.Mesh; if (part.isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) box.expandByObject(part); });
  if (box.isEmpty()) box.setFromObject(model);
  const k = HEIGHT / Math.max(0.01, box.max.y - box.min.y);
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
  model.rotation.y = Math.PI;

  const body = new THREE.Group();   // the engine leans this one into lane changes
  body.add(model);
  const root = new THREE.Group();
  root.add(body);
  // Soft blob shadow (the engine moves it to stay on the ground during a jump).
  const blobGeo = new THREE.CircleGeometry(0.55, 24);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  const blob = new THREE.Mesh(blobGeo, blobMat);
  blob.name = 'blob';
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.015;
  root.add(blob);

  const mixer = new THREE.AnimationMixer(model);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const [state, m] of Object.entries(CLIP_MAP)) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, m.clip);
    if (!clip) continue;
    // A state may share a clip with another (land, dodge = run): give each its own copy so they fade cleanly.
    const a = mixer.clipAction(state === m.clip.toLowerCase() ? clip : clip.clone(), model);
    a.timeScale = m.speed ?? 1;
    if (m.once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    actions[state] = a;
  }
  const once = (n: string) => !!CLIP_MAP[n]?.once;
  let current: string | null = null;
  let base = 'idle';
  const play = (name: string, fade = 0.15) => {
    const next = actions[name];
    if (!next) return;
    if (!once(name)) base = name;
    if (current === name && !once(name)) return;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (current && actions[current] !== next) actions[current].fadeOut(fade);
    current = name;
  };
  mixer.addEventListener('finished', (e) => {
    const name = Object.keys(actions).find((n) => actions[n] === e.action);
    if (name && name === current && name !== 'stumbleHold') play(base, 0.2);
  });
  play('idle', 0);

  return {
    root, body, mixer, actions, play,
    setBase(name) { base = name; if (!current || !once(current)) play(name); },
    get state() { return current; },
    update(dt) { mixer.update(dt); },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      owned.forEach((m) => m.dispose());
      blobGeo.dispose(); blobMat.dispose();
      root.removeFromParent();
    }
  };
}
