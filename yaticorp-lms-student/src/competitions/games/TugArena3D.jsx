import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Tug of War's field in 3D (2026-12-01, the user: "game play area redesign, make it 3D realistic"; then a floodlit
 * stadium at night, after the user's reference picture). A striped pitch under floodlights, a full stand behind, the
 * halfway line through the middle and a glowing line for each team. Up to four
 * figures a side hold one rope with a flag on it: they strain and sway all the time, heave back when their team
 * pulls and stumble forward when the other does, and the whole rope slides towards the team ahead until the flag is
 * over a line. Shadows, a slow camera drift, and a shake on every pull.
 *
 * Props: `pos` −1 (Red has won) … 0 … +1 (Blue has won); `pulling` the team that has just pulled (or null);
 * `counts` [red, blue] players; `colors` the two team colours; `urgent` the sum's last seconds; `onFail` is called
 * if WebGL cannot be used, so the page can draw the flat field instead.
 */
const LINE_X = 2.4;          // each team's line, from the middle
const ROPE_Y = 1.02;
const SKIN = [0xfde4cf, 0xf1c8a4, 0xe0a878, 0xc98f5f];

const canvasTexture = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
};

/** A cylinder from `a` to `b`. */
const limb = (a, b, radius, material) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 12), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = true;
    return mesh;
};

/** One puller, feet at the origin, facing +x (the far side is turned round), hands on the rope. */
const makePuller = (colour, skinHex, z) => {
    const g = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.65 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x141a2b, roughness: 0.8 });          // dark trousers
    const skin = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.7 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    const trainer = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const v = (x, y, zz) => new THREE.Vector3(x, y, zz);
    // legs, braced: the front foot forward, the back foot behind
    g.add(limb(v(0, 0.82, 0.11), v(0.3, 0.08, 0.13), 0.085, dark), limb(v(0, 0.82, -0.11), v(-0.28, 0.08, -0.13), 0.085, dark));
    [[0.36, 0.13], [-0.22, -0.13]].forEach(([x, zz]) => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.14), trainer);
        foot.position.set(x, 0.05, zz); foot.castShadow = true; g.add(foot);
    });
    // body
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), shirt);
    torso.position.set(0, 1.12, 0); torso.castShadow = true; g.add(torso);
    // arms, out to the rope
    g.add(limb(v(0.02, 1.36, 0.2), v(0.52, ROPE_Y, 0.06), 0.06, skin), limb(v(0.02, 1.36, -0.2), v(0.4, ROPE_Y, -0.06), 0.06, skin));
    // head, hair and a team headband
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), skin);
    head.position.set(0.02, 1.68, 0); head.castShadow = true; g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.9 }));
    hair.position.set(0, 1.7, 0); g.add(hair);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 24), shirt);
    band.position.set(0.02, 1.72, 0); band.rotation.x = Math.PI / 2; g.add(band);
    [0.07, -0.07].forEach((zz) => { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), shoe); eye.position.set(0.19, 1.7, zz); g.add(eye); });
    g.position.z = z;
    return g;
};

export default function TugArena3D({ pos = 0, pulling = null, counts = [1, 1], colors = ['#ef4444', '#3b82f6'], urgent = false, lift = 0, onFail }) {
    const host = useRef(null);
    const live = useRef({ pos, pulling, urgent, lift });
    useEffect(() => { live.current = { pos, pulling, urgent, lift }; });
    const nRed = Math.min(4, Math.max(1, counts[0] || 1));
    const nBlue = Math.min(4, Math.max(1, counts[1] || 1));
    const [red, blue] = colors;

    useEffect(() => {
        const el = host.current;
        if (!el) return undefined;
        let renderer;
        try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }); }
        catch { onFail?.(); return undefined; }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        el.appendChild(renderer.domElement);
        renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';

        const scene = new THREE.Scene();
        scene.background = canvasTexture(8, 256, (c, w, h) => {
            const g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#030716'); g.addColorStop(0.55, '#0b1a45'); g.addColorStop(1, '#1b3273');   // a night sky over the lights
            c.fillStyle = g; c.fillRect(0, 0, w, h);
        });
        scene.fog = new THREE.Fog(0x0a1538, 26, 60);
        const camera = new THREE.PerspectiveCamera(38, 2, 0.1, 100);

        // Light: a stadium at night — cool floodlights from high in front (the shadows), a red wash from Red's end
        // and a blue one from Blue's, and a little sky light so nothing goes black.
        scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x16351c, 0.55));
        const sun = new THREE.DirectionalLight(0xf3f7ff, 2.6);
        sun.position.set(-3, 13, 9);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1536, 1536);
        Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 6, bottom: -6, near: 1, far: 34 });
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.bias = -0.0004;
        sun.shadow.radius = 4;
        scene.add(sun);
        const fill = new THREE.DirectionalLight(0xdfe9ff, 0.9); fill.position.set(5, 9, 8); scene.add(fill);
        [[red, -9], [blue, 9]].forEach(([colour, x]) => { const wash = new THREE.PointLight(colour, 60, 22, 1.6); wash.position.set(x, 4.5, 3); scene.add(wash); });

        // The pitch: mown stripes.
        const grass = canvasTexture(512, 512, (c, w, h) => {
            for (let i = 0; i < 8; i += 1) { c.fillStyle = i % 2 ? '#1f7a2e' : '#279238'; c.fillRect((i * w) / 8, 0, w / 8, h); }
            for (let i = 0; i < 5000; i += 1) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '20,90,20' : '170,230,140'},0.16)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
        });
        grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(5, 3);
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 50), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
        ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

        // The mud pit, the centre mark and each team's line.
        const flat = (geometry, color, x, y, opts = {}) => {
            const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...opts }));
            m.rotation.x = -Math.PI / 2; m.position.set(x, y, 0); m.receiveShadow = true; scene.add(m); return m;
        };
        // The halfway line, running away from the camera through the middle, and a centre circle.
        flat(new THREE.PlaneGeometry(0.16, 40), 0xffffff, 0, 0.02, { emissive: 0xffffff, emissiveIntensity: 0.25 });
        flat(new THREE.RingGeometry(2.9, 3.02, 64), 0xffffff, 0, 0.018, { emissive: 0xffffff, emissiveIntensity: 0.15 });
        flat(new THREE.PlaneGeometry(0.22, 3.6), red, -LINE_X, 0.02, { emissive: red, emissiveIntensity: 0.35 });
        flat(new THREE.PlaneGeometry(0.22, 3.6), blue, LINE_X, 0.02, { emissive: blue, emissiveIntensity: 0.35 });

        // The stand behind: tiers, and a crowd painted on them.
        const crowd = canvasTexture(1024, 256, (c, w, h) => {
            c.fillStyle = '#27324f'; c.fillRect(0, 0, w, h);
            const shirts = ['#ef4444', '#3b82f6', '#fde047', '#f8fafc', '#fb923c', '#34d399', '#f472b6'];
            for (let row = 0; row < 7; row += 1) for (let x = 6 + (row % 2) * 9; x < w; x += 18) {
                const y = 22 + row * 33;
                c.fillStyle = shirts[Math.floor(Math.random() * shirts.length)]; c.fillRect(x - 6, y, 12, 16);
                c.fillStyle = ['#fde4cf', '#e0a878', '#c98f5f'][Math.floor(Math.random() * 3)]; c.beginPath(); c.arc(x, y - 5, 5.5, 0, Math.PI * 2); c.fill();
            }
        });
        crowd.wrapS = THREE.RepeatWrapping; crowd.repeat.set(2, 1);
        const stand = new THREE.Mesh(new THREE.PlaneGeometry(70, 11), new THREE.MeshStandardMaterial({ map: crowd, roughness: 1, emissive: 0x1a2a5e, emissiveIntensity: 0.35 }));
        stand.position.set(0, 5.6, -14.5); stand.rotation.x = -0.34; scene.add(stand);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(70, 0.5, 5), new THREE.MeshStandardMaterial({ color: 0x0c1533, roughness: 0.7 }));
        roof.position.set(0, 11.2, -15); scene.add(roof);
        // Floodlights: a bank of bright lamps on a mast at each end, with a soft glow round them.
        const lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const halo = new THREE.SpriteMaterial({ map: canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.25, 'rgba(210,228,255,.45)'); g.addColorStop(1, 'rgba(160,200,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        [-15, -7.5, 7.5, 15].forEach((x) => {
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1f2a4d }));
            mast.position.set(x, 8.5, -13.2); scene.add(mast);
            for (let r = 0; r < 2; r += 1) for (let k = 0; k < 5; k += 1) {
                const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lamp);
                bulb.position.set(x - 1 + k * 0.5, 13.2 + r * 0.45, -13); scene.add(bulb);
            }
            const glow = new THREE.Sprite(halo); glow.position.set(x, 13.4, -12.8); glow.scale.set(9, 6, 1); scene.add(glow);
        });
        const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 0.9, 0.3), new THREE.MeshStandardMaterial({ color: 0x0f1c47, roughness: 0.6, emissive: 0x16307a, emissiveIntensity: 0.6 }));
        wall.position.set(0, 0.45, -9.6); wall.receiveShadow = true; scene.add(wall);
        [red, blue].forEach((colour, k) => {
            const board = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6, emissive: colour, emissiveIntensity: 0.7 }));
            board.position.set(k ? 9 : -9, 0.5, -9.42); scene.add(board);
            // A tall team banner at each end of the pitch.
            const pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.6, roughness: 0.4 }));
            pole2.position.set(k ? 9.6 : -9.6, 2.7, -4.5); scene.add(pole2);
            const drape = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.4), new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.7, emissive: colour, emissiveIntensity: 0.35 }));
            drape.position.set(k ? 9.6 : -9.6, 3.5, -4.45); scene.add(drape);
        });

        // Everything on the rope moves together.
        const rig = new THREE.Group();
        scene.add(rig);
        const twist = canvasTexture(64, 64, (c, w, h) => {
            c.fillStyle = '#d9a760'; c.fillRect(0, 0, w, h);
            c.strokeStyle = '#8f5f24'; c.lineWidth = 9;
            for (let i = -64; i < 128; i += 22) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 40, h); c.stroke(); }
        });
        twist.wrapS = twist.wrapT = THREE.RepeatWrapping; twist.repeat.set(1, 40);
        const half = 1.5 + Math.max(nRed, nBlue) * 0.95 + 0.9;
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, half * 2, 14), new THREE.MeshStandardMaterial({ map: twist, roughness: 0.85 }));
        rope.rotation.z = Math.PI / 2; rope.position.y = ROPE_Y; rope.castShadow = true; rig.add(rope);
        // The marker at the rope's middle: a red ribbon, knotted, its two tails hanging.
        const ribbon = new THREE.MeshStandardMaterial({ color: 0xe11d48, side: THREE.DoubleSide, roughness: 0.55, emissive: 0xe11d48, emissiveIntensity: 0.4 });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), ribbon);
        knot.position.set(0, ROPE_Y, 0); knot.castShadow = true; rig.add(knot);
        const flag = new THREE.Group();
        flag.position.set(0, ROPE_Y, 0);
        [-0.16, 0.16].forEach((tilt) => {
            const tail = new THREE.Shape(); tail.moveTo(-0.07, 0); tail.lineTo(0.07, 0); tail.lineTo(0.11, -0.62); tail.lineTo(0, -0.5); tail.lineTo(-0.11, -0.62); tail.closePath();
            const m = new THREE.Mesh(new THREE.ShapeGeometry(tail), ribbon);
            m.rotation.z = tilt; m.castShadow = true; flag.add(m);
        });
        rig.add(flag);

        // The two teams: each figure in a holder that leans from the feet.
        const teams = [[], []];
        const seat = (team, i) => {
            const holder = new THREE.Group();
            const dir = team === 0 ? -1 : 1;
            holder.position.set(dir * (1.5 + i * 0.95), 0, 0);
            const body = makePuller(team === 0 ? red : blue, SKIN[(i + team * 2) % 4], i % 2 ? -0.07 : 0.07);
            if (team === 1) body.rotation.y = Math.PI;      // Blue faces the other way
            holder.add(body);
            rig.add(holder);
            teams[team].push({ holder, phase: i * 0.9 + team * 1.7, lean: 0 });
        };
        for (let i = 0; i < nRed; i += 1) seat(0, i);
        for (let i = 0; i < nBlue; i += 1) seat(1, i);

        // The camera stands back far enough to see the whole rope whatever the shape of the box.
        const size = () => {
            const w = el.clientWidth || 600; const h = el.clientHeight || 300;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
        };
        size();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
        ro?.observe(el);

        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const clock = new THREE.Clock();
        let shift = live.current.pos * LINE_X;
        let shake = 0;
        let wasPulling = null;
        let raf = 0;
        let seen = true;
        const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }) : null;
        io?.observe(el);
        const frame = () => {
            raf = requestAnimationFrame(frame);
            if (!seen) return;
            const dt = Math.min(0.05, clock.getDelta());
            const t = clock.elapsedTime;
            const { pos: p, pulling: who, urgent: hurry } = live.current;
            if (who !== wasPulling) { if (who != null) shake = 1; wasPulling = who; }
            shake = Math.max(0, shake - dt * 2.2);
            // The rope slides to where the score puts it, with a strain back and forth while a sum is open.
            const strain = still ? 0 : Math.sin(t * 5.2) * 0.035 + Math.sin(t * 1.7) * 0.05;
            shift += (p * LINE_X - shift) * Math.min(1, dt * 3.2);
            rig.position.x = shift + strain;
            rope.position.y = ROPE_Y + (still ? 0 : Math.sin(t * 9) * 0.006);
            flag.rotation.x = still ? 0 : Math.sin(t * 3.1) * 0.18;
            teams.forEach((members, team) => {
                const back = team === 0 ? 1 : -1;                    // the way this team leans back (a turn about z)
                const target = who === team ? 0.52 : who === 1 - team ? -0.1 : 0.27;
                members.forEach((m) => {
                    m.lean += (target - m.lean) * Math.min(1, dt * 7);
                    const sway = still ? 0 : Math.sin(t * 5.2 + m.phase) * 0.03;
                    m.holder.rotation.z = back * (m.lean + sway);
                    m.holder.position.y = still ? 0 : Math.abs(Math.sin(t * 5.2 + m.phase)) * 0.015;
                });
            });
            // The camera: a slow drift, closer and shakier as a sum runs out, a jolt on each pull.
            const dist = Math.max(8.6, (half + 1.3 + Math.abs(shift)) / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
            const jolt = shake * 0.12;
            const lift = live.current.lift || 0;             // looks a little higher, so the rope sits lower in the picture
            camera.position.set(
                (still ? 0 : Math.sin(t * 0.25) * 0.5) + shift * 0.35 + (Math.random() - 0.5) * jolt,
                2.35 + (hurry && !still ? Math.sin(t * 22) * 0.012 : 0) + (Math.random() - 0.5) * jolt,
                dist
            );
            camera.lookAt(shift * 0.5, 1.25 + lift, 0);
            renderer.render(scene, camera);
        };
        frame();
        el.style.opacity = '1';                  // fades in over the flat drawing once the first frame is drawn

        return () => {
            cancelAnimationFrame(raf);
            ro?.disconnect(); io?.disconnect();
            scene.traverse((o) => {
                if (o.geometry) o.geometry.dispose();
                const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
                mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
            });
            scene.background?.dispose?.();
            renderer.dispose();
            renderer.forceContextLoss?.();
            renderer.domElement.remove();
            el.style.opacity = '0';
        };
    }, [nRed, nBlue, red, blue, onFail]);

    return <div ref={host} className="absolute inset-0 transition-opacity duration-500" style={{ opacity: 0 }} data-tug-arena aria-hidden />;
}
