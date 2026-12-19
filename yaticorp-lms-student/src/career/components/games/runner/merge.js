import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Fewer draw calls (Part 1 performance, 2026-12-18): the mesh children of one object are merged into at most two
 * meshes — lit parts and glowing parts — with each part's colour baked into vertex colours. A runner joint or a
 * track tile goes from a dozen draws to one or two, which is what keeps small phones smooth.
 *
 * Children marked `userData.keep` (textured or transparent ones) are left as they are.
 */
const LIT = new Map();
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const litMaterial = (roughness = 0.6, metalness = 0.1) => {
  const k = `${roughness}:${metalness}`;
  if (!LIT.has(k)) LIT.set(k, new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
  return LIT.get(k);
};
export const glowMaterial = () => GLOW;
/** Cel shading for the heroes: light falls in four flat steps. */
let TOON = null;
export const toonMaterial = () => {
  if (!TOON) {
    const ramp = new THREE.DataTexture(new Uint8Array([110, 170, 225, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = THREE.NearestFilter; ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  }
  return TOON;
};

const isGlow = (m) => m.isMeshBasicMaterial || (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity >= 0.5);

export function bake(parent, { shadows = false, roughness = 0.6, metalness = 0.1, toon = false } = {}) {
  const lit = [];
  const glow = [];
  for (const child of [...parent.children]) {
    if (!child.isMesh || child.userData.keep) continue;
    const m = child.material;
    child.updateMatrix();
    let g = child.geometry.clone().applyMatrix4(child.matrix);
    if (g.index) g = g.toNonIndexed();
    const tone = isGlow(m) && m.emissive && !m.isMeshBasicMaterial ? m.emissive.clone().lerp(m.color, 0.25) : m.color;
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { col[i * 3] = tone.r; col[i * 3 + 1] = tone.g; col[i * 3 + 2] = tone.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    (isGlow(m) ? glow : lit).push(g);
    parent.remove(child);
  }
  const made = [];
  for (const [list, material] of [[lit, toon ? toonMaterial() : litMaterial(roughness, metalness)], [glow, GLOW]]) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadows && material !== GLOW;
    mesh.receiveShadow = shadows;
    mesh.userData.baked = true;
    parent.add(mesh);
    made.push(merged);
  }
  return made; // the merged geometries, for the owner to dispose
}
