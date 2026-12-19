import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import RunnerGame from './RunnerGame';
import { GLB_URL } from './glbCharacter';
import { KIT_URL } from './environments';

/**
 * Math Runner 3D's 3D view (Part 3, 2026-12-18): a React Three Fiber <Canvas> hosting the engine. R3F owns the
 * WebGL renderer, the canvas size, the pixel ratio and the frame loop; useFrame (priority 1, so R3F leaves the
 * drawing to the engine) steps RunnerGame with real time capped at 0.1 s. The GLB runner loads lazily with drei's
 * useGLTF; until it arrives (or if it cannot load) the procedural runner stands in.
 */
/** RunnerGame is plain JS; this is the part of it the canvas and the page use. */
export interface Engine {
  frame(dt: number): void; resize(): void; dispose(): void; setModel(gltf: GLTF): void; setKit(gltf: GLTF): void;
}
type EngineCtor = new (host: unknown, options: EngineOptions) => Engine;

export interface EngineOptions {
  character: string; quality: string; reduced: boolean; env: string;
  onEvent: (type: string, data: Record<string, unknown>) => void;
  onTick: (stats: unknown) => void;
}

function Bridge({ options, onReady }: { options: EngineOptions; onReady: (g: Engine | null) => void }) {
  const { gl, scene, camera, setDpr, size } = useThree();
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const game = useRef<Engine | null>(null);
  useEffect(() => {
    const g = new (RunnerGame as unknown as EngineCtor)({ gl, scene, camera, setDpr, size: () => sizeRef.current }, options);
    game.current = g;
    onReady(g);
    return () => { game.current = null; onReady(null); g.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one engine per canvas; settings are applied by the parent
  }, []);
  useEffect(() => { game.current?.resize(); }, [size.width, size.height]);
  useFrame((_, dt) => { game.current?.frame(Math.min(0.1, Math.max(0, dt))); }, 1);
  return null;
}

// Both files start downloading as soon as the game's code arrives (while the level briefing is on screen).
useGLTF.preload(GLB_URL);
useGLTF.preload(KIT_URL);

function GlbLoader({ url, onLoad }: { url: string; onLoad: (gltf: GLTF) => void }) {
  const gltf = useGLTF(url) as unknown as GLTF;
  useEffect(() => { onLoad(gltf); }, [gltf, onLoad]);
  return null;
}

/** Catches a failed canvas (no WebGL after all) or a missing model, and reports it instead of breaking the page. */
class Guard extends Component<{ onError: () => void; children: ReactNode; quiet?: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function RunnerCanvas({ options, onReady, onFail, onModel, onKit }: {
  options: EngineOptions;
  onReady: (g: Engine | null) => void;
  onFail: () => void;
  onModel: (gltf: GLTF) => void;
  onKit: (gltf: GLTF) => void;
}) {
  return (
    <Guard onError={onFail}>
      <Canvas
        gl={{ antialias: options.quality !== 'low', powerPreference: 'high-performance' }}
        dpr={1}
        camera={{ fov: 62, near: 0.1, far: 900 }}
        style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
      >
        <Bridge options={options} onReady={onReady} />
        <Guard onError={() => {}}>
          <Suspense fallback={null}><GlbLoader url={GLB_URL} onLoad={onModel} /></Suspense>
        </Guard>
        <Guard onError={() => {}}>
          <Suspense fallback={null}><GlbLoader url={KIT_URL} onLoad={onKit} /></Suspense>
        </Guard>
      </Canvas>
    </Guard>
  );
}
