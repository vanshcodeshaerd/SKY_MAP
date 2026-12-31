/** The front page flight: scroll from sunrise over Earth, past real worlds and Orion, to the whole solar system. */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { ART, LINES, STAR, STARS, centreOf, cross, eqVec, norm, type Vec } from '../../../services/starSky';
import { PlanetMesh, SunMesh } from './OrbitariumSolarViewport';
import { ORBITARIUM_PLANETS, ORBITARIUM_SUN, type OrbitariumInfo } from './planets';

const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOV = 38;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

export const STAR_STOP = 5;
export const LAST_STOP = 6;

/** Where Orion hangs in the scene, so looking up from Saturn finds him upright. */
const ORION = v3(0, 0.9, -0.436).normalize();

interface Stop { at: THREE.Vector3; r: number; from: THREE.Vector3; sun: THREE.Vector3; wide: number; tall: number }
const STOPS: Stop[] = [
  { at: v3(0, 0, 0), r: 1, from: v3(0, 0.12, 1), sun: v3(0.88, 0.36, -0.12), wide: 3.3, tall: 5 },
  { at: v3(16, 2, -34), r: 0.8, from: v3(-0.3, 0.1, 1), sun: v3(-0.75, 0.3, 0.5), wide: 3.5, tall: 6.4 },
  { at: v3(-10, -3, -80), r: 1, from: v3(0.4, 0.1, 1), sun: v3(0.9, 0.3, 0.45), wide: 3.3, tall: 6.2 },
  { at: v3(22, 6, -140), r: 4, from: v3(-0.4, 0.12, 1), sun: v3(0.55, 0.25, 0.8), wide: 2.9, tall: 5.4 },
  { at: v3(-26, -2, -220), r: 3.4, from: v3(0.3, 0.42, 1), sun: v3(0.85, 0.5, 0.35), wide: 5.2, tall: 10 },
];

function pose(i: number, tall: boolean): { pos: THREE.Vector3; turn: THREE.Quaternion } {
  const look = new THREE.Matrix4();
  const up = v3(0, 1, 0);
  let pos: THREE.Vector3, target: THREE.Vector3;
  if (i === STAR_STOP) {
    pos = v3(0, 30, -270);
    target = pos.clone().add(ORION);
  } else if (i === LAST_STOP) {
    target = v3(0, 0, -700);
    pos = target.clone().add(tall ? v3(0, 50, 100) : v3(0, 34, 64));
  } else {
    const s = STOPS[i];
    target = s.at;
    pos = s.at.clone().addScaledVector(s.from.clone().normalize(), s.r * (tall ? s.tall : s.wide));
  }
  return { pos, turn: new THREE.Quaternion().setFromRotationMatrix(look.lookAt(pos, target, up)) };
}

const VERT = `
varying vec3 vN; varying vec3 vP; varying vec2 vUv2;
void main(){
  vUv2 = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SURFACE = `
uniform sampler2D map; uniform sampler2D night; uniform sampler2D clouds; uniform sampler2D ring;
uniform vec3 uSun; uniform vec3 uC; uniform vec3 uRingN; uniform float uR; uniform float uTime; uniform float uBump; uniform int uKind;
varying vec3 vN; varying vec3 vP; varying vec2 vUv2;
void main(){
  vec3 base = texture2D(map, vUv2).rgb;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  if (uBump > 0.) {
    float h = dot(base, vec3(.33)) * uBump;
    vec3 px = dFdx(vP), py = dFdy(vP);
    vec3 a = cross(py, N), b = cross(N, px);
    float det = dot(px, a);
    N = normalize(abs(det) * N - sign(det) * (dFdx(h) * a + dFdy(h) * b));
  }
  float l = dot(N, uSun);
  float light = max(l, 0.);
  vec3 col;
  if (uKind == 1) {
    float cloud = texture2D(clouds, vUv2 + vec2(uTime * .0012, 0.)).r;
    float water = smoothstep(.0, .12, base.b - base.r);
    vec3 day = mix(base * 1.25, vec3(1.), cloud * .92);
    vec3 dusk = mix(vec3(1.), vec3(1.2, .55, .28), 1. - smoothstep(.0, .3, l));
    float glint = pow(max(dot(reflect(-uSun, N), V), 0.), 28.) * water * (1. - cloud);
    col = day * light * dusk * 2.3 + vec3(1., .85, .6) * glint * .9;
    vec3 city = texture2D(night, vUv2).rgb;
    col += city * city * vec3(1.5, 1.1, .7) * 3.2 * (1. - smoothstep(-.12, .1, l)) * (1. - cloud * .8);
    col += vec3(.006, .01, .02);
    float edge = pow(1. - max(dot(N, V), 0.), 2.6);
    col += vec3(.25, .55, 1.) * edge * smoothstep(-.25, .5, l) * 1.1;
  } else {
    if (uKind == 2) {
      float t = dot(uC - vP, uRingN) / dot(uSun, uRingN);
      if (t > 0.) {
        float d = length(vP + uSun * t - uC) / uR;
        if (d > 1.24 && d < 2.27) light *= 1. - .8 * texture2D(ring, vec2((d - 1.24) / 1.03, .5)).a;
      }
    }
    col = base * (light * 2.3 + .008);
  }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const AIR = `
uniform vec3 uSun; uniform vec3 uColor;
varying vec3 vN; varying vec3 vP;
void main(){
  float f = 1. - max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.);
  float n = 1. - f;
  float a = f > .71 ? pow(n * n / .0841, 1.6) : smoothstep(.3, .71, f);
  gl_FragColor = vec4(uColor, a * .75 * smoothstep(-.25, .5, dot(normalize(vN), uSun)));
}`;

const RING = `
uniform sampler2D ring; uniform vec3 uSun; uniform vec3 uC; uniform float uR;
varying vec3 vP; varying vec2 vUv2;
void main(){
  vec4 c = texture2D(ring, vUv2);
  vec3 toC = uC - vP; float along = dot(toC, uSun);
  float off = length(toC - along * uSun);
  float shade = along > 0. ? smoothstep(uR * .97, uR * 1.02, off) : 1.;
  gl_FragColor = vec4(c.rgb * vec3(1.35, 1.25, 1.08) * mix(.03, 1., shade), c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Flight { t: number; sun: THREE.Vector3 }
type FlightRef = MutableRefObject<Flight>;

function World({ stop, flight, onArrive, map, lean = 0, spin = 0.02, start = 0, bump = 0, air, extra }: {
  stop: number; flight: FlightRef; onArrive: (i: number) => void; map: string; lean?: number; spin?: number; start?: number; bump?: number; air?: string;
  extra?: { kind: 1; night: string; clouds: string } | { kind: 2; ring: string };
}) {
  const { at, r } = STOPS[stop];
  const urls = [map, ...(extra?.kind === 1 ? [extra.night, extra.clouds] : extra?.kind === 2 ? [extra.ring] : [])].map((n) => `/textures/${n}.webp`);
  const tex = useTexture(urls);
  useEffect(() => onArrive(stop), [stop, onArrive]);
  const root = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Mesh>(null);
  const gl = useThree((s) => s.gl);
  const uniforms = useMemo(() => {
    tex.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.wrapS = THREE.RepeatWrapping;
      t.needsUpdate = true;
      gl.initTexture(t); // upload now, so arriving never stutters
    });
    return {
      map: { value: tex[0] }, night: { value: tex[1] ?? null }, clouds: { value: tex[2] ?? null }, ring: { value: tex[1] ?? null },
      uSun: { value: flight.current.sun }, uC: { value: at }, uRingN: { value: v3(0, 1, 0).applyEuler(new THREE.Euler(0, 0, lean)) },
      uR: { value: r }, uTime: { value: 0 }, uBump: { value: bump }, uKind: { value: extra?.kind ?? 0 }, uColor: { value: new THREE.Color(air ?? '#fff') },
    };
  }, [tex]);
  const ringShape = useMemo(() => {
    if (extra?.kind !== 2) return null;
    const g = new THREE.RingGeometry(1.24, 2.27, 220, 1);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.24) / 1.03, 0.5);
    return g;
  }, []);

  useFrame((_, d) => {
    if (root.current) root.current.visible = Math.abs(flight.current.t - stop) < 1.25;
    if (!root.current?.visible || calm) return;
    uniforms.uTime.value += d;
    if (ball.current) ball.current.rotation.y += d * spin;
  });

  return (
    <group ref={root} position={at} scale={r}>
      <group rotation-z={lean}>
        <mesh ref={ball} rotation-y={(-(start + 90) * Math.PI) / 180}>
          <sphereGeometry args={[1, 128, 80]} />
          <shaderMaterial vertexShader={VERT} fragmentShader={SURFACE} uniforms={uniforms} />
        </mesh>
        {ringShape && (
          <mesh geometry={ringShape} rotation-x={-Math.PI / 2}>
            <shaderMaterial vertexShader={VERT} fragmentShader={RING} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>
      {air && (
        <mesh scale={1.045}>
          <sphereGeometry args={[1, 96, 64]} />
          <shaderMaterial vertexShader={VERT} fragmentShader={AIR} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      )}
    </group>
  );
}

const starColour = (bv: number) => new THREE.Color(bv < 0 ? '#a9c4ff' : bv < 0.4 ? '#dfe8ff' : bv < 0.9 ? '#fff4dc' : bv < 1.4 ? '#ffd9a8' : '#ffb680');
const STARS_STOP = 5;
/** Pictures are fetched one stop ahead, so opening the page only needs Earth. */
const seenFar = (reached: number, stop: number) => reached >= stop - 1;
const FIGURES = ['Ori', 'Tau', 'CMa', 'Gem'];
const SKY = 500;
const place = (e: Vec, r = SKY) => v3(...e).multiplyScalar(r);

function MilkyWay() {
  const milky = useTexture('/textures/stars_milky_way.webp');
  // The Milky Way photo-map is drawn along our galaxy, so it is turned to match the stars
  const band = useMemo(() => {
    milky.colorSpace = THREE.SRGBColorSpace;
    const pole = v3(...eqVec(192.859, 27.128)), core = v3(...eqVec(266.405, -28.936)), side = pole.clone().cross(core);
    const g = new THREE.SphereGeometry(1, 96, 48);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const lon = (0.5 - uv.getX(i)) * Math.PI * 2, lat = (uv.getY(i) - 0.5) * Math.PI;
      const at = core.clone().multiplyScalar(Math.cos(lat) * Math.cos(lon)).addScaledVector(side, Math.cos(lat) * Math.sin(lon)).addScaledVector(pole, Math.sin(lat));
      p.setXYZ(i, at.x * SKY * 1.5, at.y * SKY * 1.5, at.z * SKY * 1.5);
    }
    return g;
  }, [milky]);
  return (
    <mesh geometry={band} renderOrder={-3} frustumCulled={false}>
      <meshBasicMaterial map={milky} side={THREE.DoubleSide} color={[1.7, 1.75, 2]} depthWrite={false} />
    </mesh>
  );
}

/** Every star a person can see without a telescope in a clear sky, in its true place. */
function RealSky({ flight, stop, onArrive }: { flight: FlightRef; stop: number; onArrive: (i: number) => void }) {
  const root = useRef<THREE.Group>(null);
  const dpr = useThree((s) => s.viewport.dpr);
  const turn = useMemo(() => {
    const c = centreOf('Ori'), right = norm(cross(c, [0, 0, 1])), up = cross(right, c);
    const here = new THREE.Matrix4().makeBasis(v3(...right), v3(...up), v3(...c).negate());
    const x = v3(1, 0, 0);
    const there = new THREE.Matrix4().makeBasis(x, x.clone().cross(ORION), ORION.clone().negate());
    return new THREE.Quaternion().setFromRotationMatrix(there.multiply(here.transpose()));
  }, []);

  const points = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(STARS.flatMap((s) => place(s.eq).toArray()), 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(STARS.flatMap((s) => starColour(s.bv).toArray()), 3));
    g.setAttribute('aMag', new THREE.Float32BufferAttribute(STARS.map((s) => s.mag), 1));
    return g;
  }, []);

  const starPaint = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aMag; attribute vec3 aTint; uniform float uDpr; uniform float uTime; varying vec3 vC; varying float vA;
      void main(){
        vC = aTint;
        float twinkle = .85 + .15 * sin(uTime * (1.5 + fract(aMag * 7.3) * 2.) + aMag * 91.);
        vA = clamp(1.2 - aMag * .15, .3, 1.) * twinkle;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = uDpr * clamp(24. - aMag * 4.4, 3.2, 28.);
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){
        float d = length(gl_PointCoord - .5) * 2.;
        float core = exp(-d * d * 14.), halo = pow(max(0., 1. - d), 2.) * .7;
        gl_FragColor = vec4(mix(vC, vec3(1.), core), (core + halo) * vA);
      }`,
  }), []);
  useEffect(() => () => starPaint.dispose(), [starPaint]);
  useFrame(({ camera }, d) => {
    root.current?.position.copy(camera.position);
    starPaint.uniforms.uDpr.value = dpr;
    if (!calm) starPaint.uniforms.uTime.value += d;
  });

  return (
    <group ref={root} quaternion={turn}>
      <Suspense fallback={null}><MilkyWay /></Suspense>
      <points geometry={points} renderOrder={-2} frustumCulled={false}>
        <primitive object={starPaint} attach="material" />
      </points>
      {seenFar(stop, STARS_STOP) && FIGURES.map((id, i) => <Suspense key={id} fallback={null}><Figure id={id} order={i} flight={flight} onArrive={onArrive} /></Suspense>)}
    </group>
  );
}

/** Lines grow from star to star, then the drawing appears on the same stars. */
function Figure({ id, order, flight, onArrive }: { id: string; order: number; flight: FlightRef; onArrive: (i: number) => void }) {
  useEffect(() => { if (!order) onArrive(STARS_STOP); }, [order, onArrive]);
  const art = ART[id];
  const tex = useTexture(`/constellations-art/${art.file}`);
  const root = useRef<THREE.Group>(null);
  const picture = useRef<THREE.MeshBasicMaterial>(null);
  const edges = useMemo(() => LINES[id].map(([a, b]) => {
    const A = place(STAR.get(a)!.eq, SKY * 0.98), B = place(STAR.get(b)!.eq, SKY * 0.98);
    const way = B.clone().sub(A);
    return { A, length: way.length(), turn: new THREE.Quaternion().setFromUnitVectors(v3(1, 0, 0), way.normalize()) };
  }), [id]);
  const lines = useRef<(THREE.Mesh | null)[]>([]);
  const thread = useMemo(() => new THREE.BoxGeometry(1, 0.8, 0.8).translate(0.5, 0, 0), []);
  const sheet = useMemo(() => {
    if (art.anchors.length < 3) return null;
    const [p, q, r] = art.anchors, [P, Q, R] = [p, q, r].map((a) => place(a.eq, SKY));
    const D = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
    const at = (x: number, y: number) => {
      const a = ((x - p.x) * (r.y - p.y) - (r.x - p.x) * (y - p.y)) / D, b = ((q.x - p.x) * (y - p.y) - (x - p.x) * (q.y - p.y)) / D;
      return P.clone().addScaledVector(Q.clone().sub(P), a).addScaledVector(R.clone().sub(P), b);
    };
    const [w, h] = art.size;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([at(0, 0), at(w, 0), at(w, h), at(0, h)].flatMap((c) => c.toArray()), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }, [id]);
  const drawn = useRef(0);
  useEffect(() => { tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; }, [tex]);

  useFrame((_, d) => {
    const here = Math.abs(flight.current.t - STAR_STOP) < 0.3;
    drawn.current = calm ? (here ? 9 : 0) : Math.min(9, Math.max(0, drawn.current + (here ? d : -d * 3)));
    const time = drawn.current - order * 0.9;
    if (root.current) root.current.visible = time > 0;
    const each = 1.8 / edges.length;
    edges.forEach((e, i) => {
      const grown = THREE.MathUtils.clamp((time - i * each) / (each * 1.4), 0.0001, 1);
      lines.current[i]?.scale.set(e.length * grown, 1, 1);
    });
    if (picture.current) picture.current.opacity = smooth(1.8, 3.6, time) * (order ? 0.3 : 0.6);
  });

  return (
    <group ref={root} visible={false}>
      {edges.map((e, i) => (
        <mesh key={i} ref={(m) => { lines.current[i] = m; }} geometry={thread} position={e.A} quaternion={e.turn} renderOrder={-1} frustumCulled={false}>
          <meshBasicMaterial color={order ? '#9fb6dc' : '#ffd48a'} transparent opacity={order ? 0.55 : 0.95} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {sheet && (
        <mesh geometry={sheet} renderOrder={-1} frustumCulled={false}>
          <meshBasicMaterial ref={picture} map={tex} color={[4.6, 4.8, 5.6]} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** The Sun coming up behind Earth when the page opens. */
function Sunrise({ flight }: { flight: FlightRef }) {
  const ref = useRef<THREE.Sprite>(null);
  const glow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const light = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    [[0, 'rgba(255,255,255,1)'], [0.05, 'rgba(255,250,235,1)'], [0.09, 'rgba(255,214,150,.55)'], [0.25, 'rgba(255,170,90,.16)'], [0.6, 'rgba(120,130,255,.03)'], [1, 'rgba(0,0,0,0)']].forEach(([s, col]) => light.addColorStop(s as number, col as string));
    g.fillStyle = light;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.position.copy(camera.position).addScaledVector(flight.current.sun, 400);
    ref.current.material.opacity = 1 - smooth(0.2, 0.7, flight.current.t);
    ref.current.visible = flight.current.t < 0.7;
  });
  return <sprite ref={ref} scale={[330, 330, 1]}><spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></sprite>;
}

/** Specks that stream past, so the flight feels fast. */
function Dust() {
  const g = useMemo(() => {
    const at = Array.from({ length: 700 }, () => [(Math.random() - 0.5) * 110, (Math.random() - 0.4) * 70, 5 - Math.random() * 640]).flat();
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  }, []);
  return <points geometry={g}><pointsMaterial size={0.05} color="#b9c6e0" transparent opacity={0.5} depthWrite={false} /></points>;
}

function Pilot({ scroller, flight }: { scroller: RefObject<HTMLDivElement>; flight: FlightRef }) {
  const { camera, size } = useThree();
  const tall = size.width / size.height < 0.85;
  const poses = useMemo(() => Array.from({ length: LAST_STOP + 1 }, (_, i) => pose(i, tall)), [tall]);
  const opened = useRef(0);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = FOV;
    cam.setViewOffset(size.width, size.height, tall ? 0 : -size.width * 0.2, tall ? size.height * 0.2 : 0, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [camera, size, tall]);

  useFrame((_, d) => {
    const box = scroller.current;
    if (!box) return;
    const want = Math.min(LAST_STOP, box.scrollTop / Math.max(1, box.clientHeight));
    const f = flight.current;
    f.t = calm ? Math.round(want) : f.t + (want - f.t) * (1 - Math.exp(-Math.min(d, 0.1) * 4.5));

    const i = Math.min(LAST_STOP - 1, Math.floor(f.t));
    const k = THREE.MathUtils.smootherstep(f.t - i, 0.06, 0.94);
    camera.position.lerpVectors(poses[i].pos, poses[i + 1].pos, k);
    camera.quaternion.slerpQuaternions(poses[i].turn, poses[i + 1].turn, k);

    // Morning comes to Earth over the first few seconds
    opened.current = calm ? 1 : Math.min(1, opened.current + Math.min(d, 0.05) / 4.5);
    const dawn = THREE.MathUtils.smootherstep(opened.current, 0, 1);
    const from = STOPS[Math.min(i, 4)].sun, to = STOPS[Math.min(i + 1, 4)].sun;
    f.sun.copy(from).lerp(to, k);
    if (f.t < 1) f.sun.lerp(v3(0.05, 0.1, -1), (1 - dawn) * (1 - k));
    f.sun.normalize();
  }, -1);
  return null;
}

function Arrived({ stop, onArrive }: { stop: number; onArrive: (i: number) => void }) {
  useEffect(() => onArrive(stop), [stop, onArrive]);
  return null;
}

/** The solar system at the end. It is only built once somebody is on the way there. */
function WholeSystem({ flight, onArrive, onSelect }: { flight: FlightRef; onArrive: (i: number) => void; onSelect: (info: OrbitariumInfo) => void }) {
  const [near, setNear] = useState(false);
  const root = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!near && flight.current.t > 3.5) setNear(true);
    if (root.current) root.current.visible = flight.current.t > 5.15;
  });
  const pick = (info: OrbitariumInfo) => { if (flight.current.t > 5.7) onSelect(info); };
  return (
    <group ref={root} position={[0, 0, -700]} visible={false}>
      {near && (
        <Suspense fallback={null}>
          <SunMesh onSelect={() => pick(ORBITARIUM_SUN)} />
          {ORBITARIUM_PLANETS.map((p) => <PlanetMesh key={p.name} p={p} speed={1} onSelect={pick} />)}
          <Arrived stop={LAST_STOP} onArrive={onArrive} />
        </Suspense>
      )}
    </group>
  );
}

export default function SpaceFlight({ scroller, stop, onArrive, paused, onSelect }: {
  scroller: RefObject<HTMLDivElement>;
  stop: number;
  onArrive: (i: number) => void;
  paused: boolean;
  onSelect: (info: OrbitariumInfo) => void;
}) {
  const flight = useRef<Flight>({ t: 0, sun: v3(0.05, 0.1, -1).normalize() });
  // The furthest place reached. Wait for Earth first so nothing competes with it.
  const [near, setNear] = useState(-1);
  const arrive = useCallback((i: number) => { onArrive(i); setNear((n) => Math.max(n, 0)); }, [onArrive]);
  useEffect(() => setNear((n) => (stop > 0 ? Math.max(n, stop) : n)), [stop]);
  return (
    <Canvas
      className="!absolute inset-0"
      frameloop={paused ? 'never' : 'always'}
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.1, far: 1800, position: [0, 0.4, 3.3] }}
      eventSource={scroller as MutableRefObject<HTMLElement>}
      eventPrefix="client"
      onCreated={({ gl }) => gl.setClearColor('#000')}
    >
      <Pilot scroller={scroller} flight={flight} />
      <Suspense fallback={null}><RealSky flight={flight} stop={near} onArrive={arrive} /></Suspense>
      <Sunrise flight={flight} />
      <Dust />
      <Suspense fallback={null}>
        <World stop={0} flight={flight} onArrive={arrive} map="earth_daymap" lean={-0.41} start={62} spin={0.012} air="#6cb2ff" extra={{ kind: 1, night: 'earth_nightmap', clouds: 'earth_clouds' }} />
      </Suspense>
      {seenFar(near, 1) && <Suspense fallback={null}><World stop={1} flight={flight} onArrive={arrive} map="moon" start={0} spin={0.01} bump={0.02} /></Suspense>}
      {seenFar(near, 2) && <Suspense fallback={null}><World stop={2} flight={flight} onArrive={arrive} map="mars" lean={-0.44} start={-90} spin={0.02} bump={0.012} air="#ff9a66" /></Suspense>}
      {seenFar(near, 3) && <Suspense fallback={null}><World stop={3} flight={flight} onArrive={arrive} map="jupiter" lean={-0.05} start={-60} spin={0.05} /></Suspense>}
      {seenFar(near, 4) && <Suspense fallback={null}><World stop={4} flight={flight} onArrive={arrive} map="saturn" lean={-0.42} spin={0.04} extra={{ kind: 2, ring: 'saturn_ring_alpha' }} /></Suspense>}
      <WholeSystem flight={flight} onArrive={arrive} onSelect={onSelect} />
    </Canvas>
  );
}
