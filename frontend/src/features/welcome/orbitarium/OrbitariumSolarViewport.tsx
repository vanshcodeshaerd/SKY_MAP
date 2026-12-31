import { useEffect, useRef, useState, useMemo, Suspense } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  ORBITARIUM_PLANETS,
  ORBITARIUM_SUN,
  type OrbitariumInfo,
  type OrbitariumPlanet,
} from './planets';
import type { WelcomeViewportLayout } from './useWelcomeViewportLayout';
import { WelcomeResponsiveCamera } from './WelcomeResponsiveCamera';

const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => setCoarse(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return coarse;
}

function useTex(url: string) {
  const t = useLoader(THREE.TextureLoader, url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Soft light around the Sun, brightest at its edge. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const light = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  light.addColorStop(0, 'rgba(255,226,160,0.9)');
  light.addColorStop(0.3, 'rgba(255,190,100,0.55)');
  light.addColorStop(0.5, 'rgba(255,150,60,0.16)');
  light.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function Ring({ inner, outer }: { inner: number; outer: number }) {
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(inner, outer, 128);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
    }
    return g;
  }, [inner, outer]);
  const tex = useTex('/textures/saturn_ring_alpha.webp');
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]}>
      <meshBasicMaterial map={tex} color="#e8d9bd" transparent side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

function planetToInfo(p: OrbitariumPlanet): OrbitariumInfo {
  return {
    name: p.name,
    type: p.type,
    description: p.description,
    facts: p.facts,
  };
}

export function PlanetMesh({
  p,
  onSelect,
  speed,
}: {
  p: OrbitariumPlanet;
  onSelect: (info: OrbitariumInfo) => void;
  speed: number;
}) {
  const orbit = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  // Spread around the Sun by the golden angle, so the first view is never bunched up
  const angle = useRef(ORBITARIUM_PLANETS.indexOf(p) * 2.4 + 0.9);
  const tex = useTex(p.texture);
  const [hover, setHover] = useState(false);
  useFrame((_, d) => {
    const dt = calm ? 0 : Math.min(d, 0.05) * speed;
    angle.current += p.orbitSpeed * dt * 0.5;
    orbit.current?.position.set(
      Math.cos(angle.current) * p.distance,
      0,
      Math.sin(angle.current) * p.distance
    );
    if (body.current) body.current.rotation.y += p.spin * dt;
  });
  const pts = useMemo(
    () =>
      Array.from({ length: 129 }, (_, i) => {
        const a = (i / 128) * Math.PI * 2;
        return [Math.cos(a) * p.distance, 0, Math.sin(a) * p.distance] as [number, number, number];
      }),
    [p.distance]
  );
  return (
    <>
      <Line
        points={pts}
        color={hover ? '#f5c27a' : '#5a6a8a'}
        lineWidth={hover ? 1.5 : 0.6}
        transparent
        opacity={0.5}
      />
      <group ref={orbit}>
        <group rotation={[0, 0, THREE.MathUtils.degToRad(p.tilt)]}>
          <mesh
            ref={body}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(planetToInfo(p));
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(true);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHover(false);
              document.body.style.cursor = '';
            }}
          >
            <sphereGeometry args={[p.radius, 64, 64]} />
            <meshStandardMaterial map={tex} roughness={0.9} metalness={0} />
          </mesh>
          {/* A larger, unseen ball so small planets are easy to tap */}
          <mesh visible={false} onClick={(e) => { e.stopPropagation(); onSelect(planetToInfo(p)); }}>
            <sphereGeometry args={[Math.max(p.radius * 1.3, 1.5), 12, 12]} />
          </mesh>
          {p.ring && <Ring inner={p.radius * 1.25} outer={p.radius * 2.3} />}
        </group>
        {p.name === 'Earth' && <MoonMesh />}
      </group>
    </>
  );
}

function MoonMesh() {
  const turn = useRef<THREE.Group>(null);
  const tex = useTex('/textures/moon_1k.webp');
  useFrame((_, d) => {
    if (turn.current && !calm) turn.current.rotation.y += Math.min(d, 0.05) * 0.5;
  });
  return (
    <group ref={turn}>
      <mesh position={[1.75, 0.15, 0]}>
        <sphereGeometry args={[0.27, 32, 32]} />
        <meshStandardMaterial map={tex} roughness={1} />
      </mesh>
    </group>
  );
}

export function SunMesh({ onSelect }: { onSelect: () => void }) {
  const tex = useTex('/textures/sun.webp');
  const glow = useMemo(glowTexture, []);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, d) => {
    if (ref.current && !calm) ref.current.rotation.y += d * 0.03;
  });
  return (
    <group>
      <mesh
        ref={ref}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[3.5, 64, 64]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <sprite scale={[15, 15, 1]} raycast={() => null}>
        <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight intensity={900} distance={0} decay={1.6} color="#fff4e0" />
    </group>
  );
}

function Stars() {
  const tex = useTex('/textures/stars_milky_way.webp');
  return (
    <mesh>
      <sphereGeometry args={[400, 64, 64]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} toneMapped={false} color="#888888" />
    </mesh>
  );
}

export interface OrbitariumSolarViewportProps {
  onSelect: (info: OrbitariumInfo | null) => void;
  layout: WelcomeViewportLayout;
  fullBleed?: boolean;
  /** Orbit animation multiplier (fixed; no on-screen control). */
  speed?: number;
}

function SolarSystemScene({
  speed,
  onSelect,
}: {
  speed: number;
  onSelect: (info: OrbitariumInfo | null) => void;
}) {
  return (
    <group position={[0, 0, 0]}>
      <Stars />
      <SunMesh onSelect={() => onSelect(ORBITARIUM_SUN)} />
      {ORBITARIUM_PLANETS.map((p) => (
        <PlanetMesh key={p.name} p={p} speed={speed} onSelect={onSelect} />
      ))}
    </group>
  );
}

export function OrbitariumSolarViewport({
  onSelect,
  layout,
  fullBleed = true,
  speed = 1,
}: OrbitariumSolarViewportProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const coarse = useCoarsePointer();
  const { camY, camZ, fov, minDist, maxDist } = layout;

  return (
    <div
      className={fullBleed ? 'absolute inset-0 touch-none select-none' : 'relative h-full w-full touch-none select-none'}
      style={{ background: 'transparent' }}
    >
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, camY, camZ], fov }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        onPointerMissed={() => onSelect(null)}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          background: 'transparent',
        }}
      >
        <ambientLight intensity={0.08} />
        <WelcomeResponsiveCamera layout={layout} controlsRef={controlsRef} />
        <Suspense fallback={null}>
          <SolarSystemScene speed={speed} onSelect={onSelect} />
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          target={[0, 0, 0]}
          enablePan={false}
          enableZoom={!coarse}
          minDistance={minDist}
          maxDistance={maxDist}
          rotateSpeed={coarse ? 0.5 : 0.65}
        />
      </Canvas>

      {coarse && (
        <div className="absolute top-[max(0.5rem,env(safe-area-inset-top))] right-2 z-20 flex flex-col gap-1.5 pointer-events-auto">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => {
              controlsRef.current?.dollyIn(1.12);
              controlsRef.current?.update();
            }}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-orbit-border bg-orbit-card-80 text-orbit-foreground text-lg"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => {
              controlsRef.current?.dollyOut(1.12);
              controlsRef.current?.update();
            }}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-orbit-border bg-orbit-card-80 text-orbit-foreground text-lg"
          >
            −
          </button>
        </div>
      )}
    </div>
  );
}
