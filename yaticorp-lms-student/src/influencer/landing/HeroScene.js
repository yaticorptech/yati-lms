/**
 * The influencers' landing hero (2026-12-12): a three.js particle ring that echoes the split "O" of the Yaticorp
 * wordmark. Particles swirl in on load (uIntro 0 → 1) and scatter outwards as the hero scrolls away (uScatter 0 → 1);
 * it does not follow the pointer (2026-12-12: no hover motion). Social media icons fall slowly behind it (buildIcons). Renders only while on screen and the tab is visible.
 * It makes its own canvas in the given element: React mounts twice in development, and a canvas whose context the
 * first mount lost would stay blank (white). Colour adds up as light; alpha builds up like normal paint, so the page shows
 * through where nothing is drawn (the browser shows nothing where alpha is 0, whatever the colour).
 */
import * as THREE from 'three';
import { SOCIAL_KINDS, drawSocialIcon } from './socialIcons';

// The influencer login page's colours, with the wordmark's cyan as sparks.
const BRAND = new THREE.Color('#0095da');
const VIOLET = new THREE.Color('#8b5cf6');
const CYAN = new THREE.Color('#38bdf8');
const PEARL = new THREE.Color('#e0f2fe');
const R = 3.2; // the ring's radius
const GAPS = [Math.PI * 0.25, Math.PI * 1.25]; // where the wordmark's "O" is cut

const VERT = /* glsl */ `
uniform float uTime; uniform float uIntro; uniform float uScatter; uniform float uPixel;
attribute float aAngle; attribute float aRadius; attribute float aY; attribute float aSize; attribute float aPhase; attribute vec3 aColor;
varying vec3 vColor; varying float vAlpha;
void main() {
  float k = clamp(uIntro * 1.5 - aPhase * 0.5, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  float a = aAngle + (1.0 - k) * 2.6;
  float r = aRadius * mix(2.4, 1.0, k) * (1.0 + uScatter * (0.35 + aPhase * 1.4));
  float y = aY * mix(5.0, 1.0, k) + sin(uTime * 0.8 + aPhase * 6.2831) * 0.04 + uScatter * (aPhase - 0.5) * 4.0;
  vec4 mv = modelViewMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.0);
  gl_Position = projectionMatrix * mv;
  float twinkle = 0.7 + 0.3 * sin(uTime * 2.2 + aPhase * 40.0);
  gl_PointSize = aSize * uPixel * twinkle * (30.0 / -mv.z);
  vColor = aColor;
  vAlpha = k * (1.0 - uScatter * 0.9);
}`;

const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor, a * a * vAlpha * 0.85);
}`;

const gauss = () => {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// Adds light: colour × alpha onto what is there; alpha composites as usual.
const additive = (m) => Object.assign(m, {
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
});

export default class HeroScene {
    constructor(host, { reduced = false } = {}) {
        const canvas = document.createElement('canvas');
        host.appendChild(canvas);
        this.host = host;
        this.canvas = canvas;
        this.reduced = reduced;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        this.renderer.setClearColor(0x000000, 0);
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
        this.camera.position.set(0, 0, 11);
        this.uniforms = {
            uTime: { value: 0 },
            uIntro: { value: reduced ? 1 : 0 },
            uScatter: { value: 0 },
            uPixel: { value: this.renderer.getPixelRatio() }
        };
        this.tilt = new THREE.Group();
        this.spin = new THREE.Group();
        this.tilt.add(this.spin);
        this.scene.add(this.tilt);
        this.t = 0;
        this.clock = new THREE.Clock();
        this.visible = true;
        this.running = false;
        this.raf = 0;
        this.build(window.innerWidth < 700 ? 2600 : 6400);
        this.buildIcons(window.innerWidth < 700 ? 5 : 10);   // few, so they stay a background detail

        this.tick = this.tick.bind(this);
        this.onVisibility = () => this.kick();
        this.ro = new ResizeObserver(() => this.resize());
        this.ro.observe(host);
        this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); });
        this.resize();
    }

    build(n) {
        const angle = new Float32Array(n), radius = new Float32Array(n), y = new Float32Array(n);
        const size = new Float32Array(n), phase = new Float32Array(n), color = new Float32Array(n * 3);
        let i = 0;
        while (i < n) {
            const a = Math.random() * Math.PI * 2;
            const band = Math.random();
            let r, yy, s, c;
            if (band < 0.72) { // the ring, cut like the "O"
                if (Math.min(angleGap(a, GAPS[0]), angleGap(a, GAPS[1])) < 0.17 && Math.random() < 0.92) continue;
                r = R + gauss() * 0.16; yy = gauss() * 0.07; s = 0.6 + Math.random() * 1.1;
                c = BRAND.clone().lerp(VIOLET, (Math.sin(a) + 1) / 2);
                if (Math.random() < 0.05) c = PEARL.clone();
            } else if (band < 0.86) { // an inner ring
                r = 2.15 + gauss() * 0.1; yy = gauss() * 0.05; s = 0.45 + Math.random() * 0.7;
                c = VIOLET.clone().lerp(BRAND, 0.25);
            } else { // dust around it
                r = R + 0.4 + Math.random() * 2.8; yy = gauss() * 0.6; s = 0.35 + Math.random() * 0.8;
                c = VIOLET.clone().lerp(PEARL, Math.random() * 0.5);
            }
            if (Math.random() < 0.035) { c = CYAN.clone(); s *= 1.4; }
            angle[i] = a; radius[i] = r; y[i] = yy; size[i] = s; phase[i] = Math.random();
            color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b;
            i++;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute('aAngle', new THREE.BufferAttribute(angle, 1));
        g.setAttribute('aRadius', new THREE.BufferAttribute(radius, 1));
        g.setAttribute('aY', new THREE.BufferAttribute(y, 1));
        g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
        g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
        g.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
        const points = new THREE.Points(g, additive(new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG })));
        points.frustumCulled = false;
        this.spin.add(points);

        // A soft glow in the middle.
        const cv = document.createElement('canvas');
        cv.width = cv.height = 128;
        const ctx = cv.getContext('2d');
        const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        grd.addColorStop(0, 'rgba(139,92,246,0.45)');
        grd.addColorStop(0.5, 'rgba(0, 149, 218,0.12)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, 128, 128);
        this.glowTex = new THREE.CanvasTexture(cv);
        this.glow = new THREE.Sprite(additive(new THREE.SpriteMaterial({ map: this.glowTex, opacity: 0 })));
        this.glow.scale.set(11, 11, 1);
        this.scene.add(this.glow);

        // Far stars.
        const sn = 520, sp = new Float32Array(sn * 3);
        for (let j = 0; j < sn; j++) {
            sp[j * 3] = (Math.random() - 0.5) * 40;
            sp[j * 3 + 1] = (Math.random() - 0.5) * 24;
            sp[j * 3 + 2] = -6 - Math.random() * 18;
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
        this.stars = new THREE.Points(sg, additive(new THREE.PointsMaterial({ size: 0.05, color: '#e2e8f0', opacity: 0.45 })));
        this.scene.add(this.stars);
    }

    // Social media icons falling slowly through the hero at different depths, tumbling a little (2026-12-12).
    buildIcons(n) {
        this.iconTex = SOCIAL_KINDS.map((k) => {
            const t = new THREE.CanvasTexture(drawSocialIcon(k));
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 4;
            return t;
        });
        const plane = new THREE.PlaneGeometry(1, 1);
        this.icons = [];
        for (let i = 0; i < n; i++) {
            const z = -7 + Math.random() * 9; // -7 (far) … 2 (near)
            const near = (z + 7) / 9;
            const mat = new THREE.MeshBasicMaterial({ map: this.iconTex[i % this.iconTex.length], transparent: true, depthWrite: false, opacity: 0 });
            const mesh = new THREE.Mesh(plane, mat);
            const size = 0.45 + near * 0.4 + Math.random() * 0.15;
            mesh.scale.set(size, size, 1);
            this.scene.add(mesh);
            this.icons.push({
                mesh, z,
                fx: Math.random() * 2 - 1, // across the width, -1 … 1
                fy: Math.random() * 2.2 - 1.1, // start anywhere, so the screen is full from the first frame
                speed: 0.03 + Math.random() * 0.035 + near * 0.02, // in screen heights a second, nearer falls faster
                base: 0.35 + near * 0.45,
                ph: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 0.5
            });
        }
    }

    drawIcons(dt, show) {
        const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        for (const ic of this.icons) {
            ic.fy -= ic.speed * dt;
            if (ic.fy < -1.25) { ic.fy = 1.25; ic.fx = Math.random() * 2 - 1; }
            const halfH = tan * (this.camera.position.z - ic.z);
            const halfW = halfH * this.camera.aspect;
            const x = ic.fx * halfW * 0.95 + Math.sin(this.t * 0.4 + ic.ph) * 0.35;
            const y = ic.fy * halfH;
            ic.mesh.position.set(x, y, ic.z);
            ic.mesh.rotation.set(Math.sin(this.t * 0.5 + ic.ph) * 0.35, Math.sin(this.t * 0.37 + ic.ph * 2) * 0.55, Math.sin(this.t * 0.3 + ic.ph) * 0.4 + ic.spin);
            // Dimmer in the middle, behind the text, and faded in at the top and bottom edges.
            const mid = Math.min(1, Math.max(0, (Math.abs(ic.fx) - 0.12) / 0.45));
            const edge = Math.min(1, Math.max(0, (1.25 - Math.abs(ic.fy)) / 0.3));
            ic.mesh.material.opacity = ic.base * show * edge * (0.1 + 0.9 * mid);
        }
    }


    resize() {
        const el = this.host;
        const w = el.clientWidth || 1, h = el.clientHeight || 1;
        const aspect = w / h;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = aspect;
        this.camera.position.z = aspect < 0.75 ? 15.5 : aspect < 1.2 ? 12.5 : 10.5;
        this.camera.updateProjectionMatrix();
        if (!this.running || this.reduced) this.draw(0);
    }

    draw(dt) {
        this.t += dt;
        const U = this.uniforms;
        U.uTime.value = this.t;
        this.spin.rotation.y = this.t * 0.06;
        this.tilt.rotation.x = 1.08;
        this.tilt.rotation.z = -0.16;
        this.tilt.position.y = 0.25 + U.uScatter.value * 1.2;
        const show = Math.min(1, Math.max(0, U.uIntro.value * 1.6 - 0.6)) * (1 - U.uScatter.value);
        this.glow.material.opacity = 0.7 * show;
        this.drawIcons(this.reduced ? 0 : dt, show);
        this.stars.rotation.y = this.t * 0.008;
        this.renderer.render(this.scene, this.camera);
    }

    tick() {
        this.raf = 0;
        if (!this.running || !this.visible || document.hidden) return;
        this.draw(Math.min(this.clock.getDelta(), 0.05));
        this.raf = requestAnimationFrame(this.tick);
    }

    kick() {
        if (this.reduced || this.raf || !this.running || !this.visible || document.hidden) return;
        this.clock.getDelta();
        this.raf = requestAnimationFrame(this.tick);
    }

    start() {
        this.running = true;
        this.io.observe(this.canvas);
        document.addEventListener('visibilitychange', this.onVisibility);
        if (this.reduced) this.draw(0); else this.kick();
    }

    dispose() {
        this.running = false;
        cancelAnimationFrame(this.raf);
        this.ro.disconnect();
        this.io.disconnect();
        document.removeEventListener('visibilitychange', this.onVisibility);
        this.scene.traverse((o) => {
            o.geometry?.dispose();
            o.material?.dispose();
        });
        this.glowTex.dispose();
        this.iconTex.forEach((t) => t.dispose());
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.canvas.remove();
    }
}
