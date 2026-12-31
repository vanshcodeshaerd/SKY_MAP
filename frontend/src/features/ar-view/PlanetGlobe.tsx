/** The big globe in the planet window: real surface map, true lean, and places to tap. */
import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import type { World } from '../../data/worlds';

const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROCKY = new Set(['mercury', 'moon', 'mars']);

function onGlobe(lon: number, lat: number, r: number): [number, number, number] {
  const p = ((90 - lat) * Math.PI) / 180, t = ((lon + 180) * Math.PI) / 180;
  return [-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)];
}

function Skin({ world, underClouds }: { world: World; underClouds: boolean }) {
  const name = world.id === 'venus' && underClouds ? 'venus_surface' : world.texture;
  const map = useTexture(`/textures/${name}.webp`);
  useEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
  }, [map]);
  return world.id === 'sun' ? (
    <meshBasicMaterial key={name} map={map} toneMapped={false} />
  ) : (
    <meshStandardMaterial key={name} map={map} bumpMap={ROCKY.has(world.id) ? map : null} bumpScale={1.6} roughness={0.95} metalness={0} />
  );
}

function Rings() {
  const map = useTexture('/textures/saturn_ring_alpha.webp');
  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(1.24, 2.27, 160, 1);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.24) / 1.03, 0.5);
    return g;
  }, []);
  useEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    return () => geometry.dispose();
  }, [map, geometry]);
  return (
    <mesh geometry={geometry} rotation-x={-Math.PI / 2}>
      <meshBasicMaterial map={map} side={THREE.DoubleSide} transparent depthWrite={false} color="#f5e6c8" />
    </mesh>
  );
}

/** Thin air seen edge-on, brightest on the sunny side. */
function Air({ color }: { color: string }) {
  const uniforms = useMemo(() => ({ uC: { value: new THREE.Color(color) } }), [color]);
  return (
    <mesh scale={1.035}>
      <sphereGeometry args={[1, 64, 48]} />
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexShader="varying vec3 n; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }"
        fragmentShader="uniform vec3 uC; varying vec3 n; varying vec3 v; void main(){ float f=1.-max(dot(n,v),0.); float sun=smoothstep(-.3,.6,dot(n,normalize(vec3(-.6,.35,.7)))); gl_FragColor=vec4(uC,smoothstep(.45,.85,f)*(1.-smoothstep(.85,1.,f))*.55*sun); }"
      />
    </mesh>
  );
}

function Place({ at, title, front, open, onOpen }: { at: [number, number, number]; title: string; front: RefObject<THREE.Mesh>; open: boolean; onOpen: () => void }) {
  return (
    <group position={at}>
      <Html center occlude={[front as RefObject<THREE.Object3D>]} zIndexRange={[6, 1]}>
        <button type="button" className="globe-place" aria-pressed={open} aria-label={title} title={title} onClick={onOpen} />
      </Html>
    </group>
  );
}

function Globe({ world, openSpot, onSpot, underClouds }: Props) {
  const turn = useRef<THREE.Group>(null);
  const front = useRef<THREE.Mesh>(null);
  const face = openSpot === null ? null : world.spots[openSpot];
  const start = world.spots[0] ? -((world.spots[0].lon + 90) * Math.PI) / 180 : 0;
  useFrame((_, d) => {
    const g = turn.current;
    if (!g) return;
    if (face) {
      const want = -((face.lon + 90) * Math.PI) / 180;
      const gap = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y));
      g.rotation.y += gap * (calm ? 1 : Math.min(1, d * 4));
    } else if (!calm) g.rotation.y += d * 0.09;
  });
  return (
    <group rotation-z={(-Math.min(world.tilt, 98) * Math.PI) / 180 * 0.85} rotation-x={world.id === 'saturn' ? 0.32 : 0.08} scale={world.id === 'saturn' ? 0.74 : 1}>
      <group ref={turn} rotation-y={start}>
        <mesh ref={front}>
          <sphereGeometry args={[1, 96, 64]} />
          <Skin world={world} underClouds={underClouds} />
        </mesh>
        {!underClouds && world.spots.map((s, i) => (
          <Place key={s.title} at={onGlobe(s.lon, s.lat, 1.01)} title={s.title} front={front} open={openSpot === i} onOpen={() => onSpot(i)} />
        ))}
      </group>
      {['venus', 'mars', 'uranus', 'neptune'].includes(world.id) && <Air color={world.id === 'mars' ? '#ff9e6d' : world.id === 'venus' ? '#ffe2a0' : '#8fd2ff'} />}
      {world.id === 'saturn' && <Rings />}
    </group>
  );
}

/** Steps back when the space is taller than it is wide, so the globe is never cut off. */
function Fit() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.position.setLength(4.4 / Math.min(1, size.width / size.height));
  }, [camera, size]);
  return null;
}

interface Props {
  world: World;
  openSpot: number | null;
  onSpot: (i: number) => void;
  underClouds: boolean;
}

export default function PlanetGlobe(props: Props) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 32, position: [0, 0, 4.4] }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.14} />
      <directionalLight position={[-3.4, 2, 4]} intensity={3.3} color="#fff8ee" />
      <Fit />
      <Suspense fallback={null}><Globe {...props} /></Suspense>
      <OrbitControls enablePan={false} minDistance={2.1} maxDistance={9} rotateSpeed={0.6} />
    </Canvas>
  );
}
