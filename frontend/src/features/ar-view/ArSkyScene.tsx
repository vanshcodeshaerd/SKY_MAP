/**
 * The 3D layer of the AR view: sky, horizon, real stars, star pictures and textured planets.
 *
 * It uses the same projection as `projectEnuToScreen`, so a planet drawn here sits exactly
 * under its label and its detection zone. Planets are lit from the Sun's real direction, which
 * gives the Moon, Venus and Mercury their true phases. They are drawn far larger than life.
 */
import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { CELESTIAL_BODIES, CELESTIAL_BODY_LIST, type CelestialBodyId, type CelestialCoordinates } from '../../types/astronomy';
import { SOLAR_SYSTEM_SCOPE_URLS } from '../../services/planetTextures';
import { projectEnuToScreen } from '../../services/coordinateTransforms';
import { LINES, STAR, STARS, type Vec } from '../../services/starSky';

export interface SkyAttitude {
  heading: number;
  pitch: number;
  roll: number;
}

export interface ArSkySceneProps {
  attitudeRef: MutableRefObject<SkyAttitude>;
  width: number;
  height: number;
  fovDeg: number;
  bodyVectors: Record<CelestialBodyId, THREE.Vector3>;
  positions: Record<CelestialBodyId, CelestialCoordinates>;
  targetId: CelestialBodyId;
  locked: boolean;
  showPlanets: boolean;
  showOnlyTarget: boolean;
  showBelowHorizon: boolean;
  showStars: boolean;
  /** 1 paints a full night sky; lower values let the camera picture through. */
  skyOpacity: number;
  /** Turns star-catalogue directions into East-North-Up for this place and time. */
  turner: (v: Vec) => Vec;
  /** A star picture being joined; its own lines are drawn by the game instead. */
  hiddenPicture?: string | null;
  paused?: boolean;
  onUnavailable?: () => void;
}

/** Radii in pixels on a phone. Not to scale: at true size every planet would be a dot. */
const RADIUS: Record<CelestialBodyId, number> = {
  Sun: 30, Moon: 27, Mercury: 17, Venus: 21, Mars: 19, Jupiter: 27, Saturn: 21, Uranus: 19, Neptune: 19,
};
/** How big a body is drawn: it grows near the middle of the view and swells when found. */
export function bodyRadius(id: CelestialBodyId, separationDeg: number, isTarget: boolean, locked: boolean, w: number, h: number) {
  const near = 1 - Math.min(1, separationDeg / 26);
  return RADIUS[id] * Math.min(1.25, Math.max(0.9, Math.min(w, h) / 460)) * (locked ? 2.75 : isTarget ? 1.2 + near * 0.55 : 0.95);
}
const AIR: Partial<Record<CelestialBodyId, [string, number]>> = {
  Venus: ['#ffe9b8', 0.7], Mars: ['#ffb48a', 0.35], Jupiter: ['#ffe0bd', 0.3],
  Saturn: ['#fff0c9', 0.3], Uranus: ['#c9fbff', 0.6], Neptune: ['#8fb4ff', 0.7],
};
const ROCKY = new Set<CelestialBodyId>(['Moon', 'Mercury', 'Mars']);

const PROJECT = /* glsl */ `
  uniform vec3 uR, uU, uF; uniform vec2 uK;
  vec4 onScreen(vec3 enu) { return vec4(dot(enu, uR) * uK.x, dot(enu, uU) * uK.y, 0.0, dot(enu, uF)); }
`;

function skyMaterial(cam: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms: { ...cam, uSky: { value: 1 }, uSun: { value: new THREE.Vector3(0, 0, -1) } },
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform vec3 uR, uU, uF, uSun; uniform vec2 uK; uniform float uSky;
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 d = normalize(uF + uR * vP.x / uK.x + uU * vP.y / uK.y);
        float up = d.z;
        vec3 sky = mix(vec3(0.050, 0.088, 0.160), vec3(0.012, 0.020, 0.048), smoothstep(0.0, 0.75, up));
        // A little warmth where the Sun has just set or is about to rise.
        float sunUp = asin(clamp(uSun.z, -1.0, 1.0)) * 57.3;
        float dusk = smoothstep(-18.0, -3.0, sunUp);
        float near = max(0.0, dot(normalize(d.xy + 1e-5), normalize(uSun.xy + 1e-5)));
        sky += vec3(0.50, 0.20, 0.07) * dusk * pow(near, 3.0) * exp(-max(up, 0.0) * 7.0);
        sky += vec3(0.05, 0.08, 0.11) * exp(-abs(up) * 16.0);
        vec3 ground = mix(vec3(0.020, 0.026, 0.030), vec3(0.006, 0.008, 0.012), smoothstep(0.0, -0.7, up));
        float edge = fwidth(up) * 1.5;
        float land = smoothstep(edge, -edge, up);
        vec3 col = mix(sky, ground, land);
        float line = exp(-pow(up / max(edge * 1.4, 1e-4), 2.0));
        col += vec3(0.24, 0.36, 0.42) * line * 0.7;
        col += (grain(gl_FragCoord.xy) - 0.5) / 255.0;
        float a = mix(uSky, max(uSky, 0.55), land);
        a = max(a, line * 0.7);
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
}

function starMaterial(cam: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms: { ...cam, uTime: { value: 0 }, uDpr: { value: 1 }, uBelow: { value: 1 } },
    vertexShader: /* glsl */ `
      ${PROJECT}
      attribute float aMag; attribute vec3 aTint; attribute float aSeed;
      uniform float uTime, uDpr, uBelow; varying vec3 vTint; varying float vGlow; varying float vBig;
      void main() {
        gl_Position = onScreen(position);
        float bright = pow(10.0, -0.4 * (aMag - 1.0));
        // Stars low in the sky shimmer more, because we see them through more air.
        float air = mix(0.34, 0.08, smoothstep(0.0, 0.7, position.z));
        float shimmer = 1.0 - air * (0.5 + 0.5 * sin(uTime * (2.2 + aSeed * 3.1) + aSeed * 40.0));
        vBig = smoothstep(1.7, -0.6, aMag);
        vGlow = clamp(0.44 + 0.72 * pow(bright, 0.38), 0.0, 1.35) * shimmer;
        vGlow *= position.z < 0.0 ? 0.3 * uBelow : 1.0;
        vTint = aTint;
        gl_PointSize = uDpr * clamp(4.2 + 6.6 * pow(bright, 0.42), 4.0, 30.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint; varying float vGlow; varying float vBig;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
        if (r > 1.0) discard;
        float core = exp(-r * r * mix(9.0, 34.0, vBig));
        float halo = exp(-r * 4.6) * mix(0.16, 0.42, vBig);
        float a = (core + halo) * vGlow * (1.0 - smoothstep(0.75, 1.0, r));
        gl_FragColor = vec4(mix(vTint, vec3(1.0), core * 0.65), a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

function planetMaterial(id: CelestialBodyId) {
  const air = AIR[id];
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: null }, uReady: { value: 0 }, uBase: { value: new THREE.Color(CELESTIAL_BODIES[id].color) },
      uLight: { value: new THREE.Vector3(0, 0, 1) }, uTime: { value: 0 }, uDim: { value: 1 },
      uAir: { value: new THREE.Color(air?.[0] ?? '#000000') }, uAirAmount: { value: air?.[1] ?? 0 },
      uRelief: { value: ROCKY.has(id) ? (id === 'Mars' ? 1.6 : 2.6) : 0 },
    },
    defines: id === 'Sun' ? { SUN: '' } : {},
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN, vT, vB;
      void main() {
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vT = normalize(normalMatrix * normalize(cross(vec3(0.0, 1.0, 1e-4), normal)));
        vB = cross(vN, vT);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN, vT, vB;
      uniform sampler2D uMap; uniform float uReady, uTime, uDim, uAirAmount, uRelief; uniform vec3 uBase, uLight, uAir;
      float lum(vec2 uv) { return dot(texture2D(uMap, uv).rgb, vec3(0.3, 0.59, 0.11)); }
      void main() {
        vec3 n = normalize(vN);
        float face = clamp(n.z, 0.0, 1.0);
        vec3 col;
        #ifdef SUN
          vec2 flow = vec2(sin(vUv.y * 34.0 + uTime * 0.5), cos(vUv.x * 46.0 - uTime * 0.4)) * 0.0035;
          vec3 a = texture2D(uMap, vUv + flow).rgb, b = texture2D(uMap, vUv - flow * 1.7).rgb;
          vec3 t = mix(uBase, mix(a, b, 0.5 + 0.5 * sin(uTime * 0.6)), uReady);
          col = t * mix(0.55, 1.55, pow(face, 0.55)) + vec3(1.0, 0.55, 0.16) * pow(1.0 - face, 2.5) * 0.7;
        #else
          vec3 t = mix(uBase, texture2D(uMap, vUv).rgb, uReady);
          if (uRelief > 0.0 && uReady > 0.5) {
            vec2 e = vec2(1.0 / 700.0, 1.0 / 350.0);
            float h = lum(vUv);
            n = normalize(n - (vT * (lum(vUv + vec2(e.x, 0.0)) - h) + vB * (lum(vUv + vec2(0.0, e.y)) - h)) * uRelief);
          }
          float d = dot(n, uLight);
          float day = smoothstep(-0.06, 0.22, d) * (0.32 + 0.95 * max(d, 0.0));
          col = t * (0.028 + 1.3 * day);
          float rim = pow(1.0 - face, 2.6);
          col += uAir * rim * uAirAmount * smoothstep(-0.25, 0.45, dot(normalize(vN), uLight));
        #endif
        float grey = dot(col, vec3(0.3, 0.59, 0.11));
        col = mix(mix(vec3(grey), col, 0.55) * vec3(0.62, 0.72, 0.9), col, uDim);
        gl_FragColor = vec4(col, mix(0.6, 1.0, uDim) * smoothstep(0.0, 0.09, face));
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
}

function ringMaterial(light: THREE.IUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uReady: { value: 0 }, uLight: light, uCentre: { value: new THREE.Vector3() }, uR: { value: 1 }, uDim: { value: 1 } },
    vertexShader: `varying float vD; varying vec3 vP; void main() { vD = (length(position.xy) - 1.24) / 1.03; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `
      varying float vD; varying vec3 vP; uniform sampler2D uMap; uniform vec3 uLight, uCentre; uniform float uR, uDim, uReady;
      void main() {
        vec4 t = texture2D(uMap, vec2(vD, 0.5));
        vec3 p = vP - uCentre; float along = dot(p, uLight);
        float away = length(p - uLight * along);
        float shade = along < 0.0 ? smoothstep(uR * 0.93, uR * 1.03, away) : 1.0;
        gl_FragColor = vec4(t.rgb * vec3(1.0, 0.94, 0.82) * mix(0.07, 1.0, shade), t.a * uReady * mix(0.55, 1.0, uDim));
        #include <colorspace_fragment>
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
}

/** Soft light around a body; for the Sun it becomes a slowly moving corona. */
function glowMaterial(id: CelestialBodyId) {
  return new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color(id === 'Sun' ? '#ffa62b' : CELESTIAL_BODIES[id].color).lerp(new THREE.Color('#ffe9d0'), id === 'Sun' ? 0 : 0.45) }, uTime: { value: 0 }, uAmount: { value: 0 }, uPulse: { value: 1 } },
    defines: id === 'Sun' ? { SUN: '' } : {},
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform vec3 uTint; uniform float uTime, uAmount, uPulse;
      void main() {
        float r = length(vP), a = 0.0;
        float out1 = max(0.0, r - 0.97);
        a = exp(-out1 * 6.0) * 0.3 * uAmount;
        #ifdef SUN
          float t = atan(vP.y, vP.x);
          float rays = 0.62 + 0.2 * sin(t * 7.0 + uTime * 0.25) + 0.13 * sin(t * 13.0 - uTime * 0.4) + 0.09 * sin(t * 29.0 + uTime * 0.7);
          a = exp(-out1 * 3.1) * rays;
        #endif
        // One ring of light travels outwards when the body is found.
        float wave = mix(1.0, 2.7, uPulse);
        a += exp(-pow((r - wave) * 11.0, 2.0)) * (1.0 - uPulse) * 0.75;
        a *= 1.0 - smoothstep(2.3, 3.0, r);
        gl_FragColor = vec4(uTint, a);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
}

const tintOf = (bv: number): [number, number, number] =>
  bv < -0.1 ? [0.66, 0.77, 1] : bv < 0.3 ? [0.82, 0.88, 1] : bv < 0.65 ? [1, 0.98, 0.94] : bv < 1.1 ? [1, 0.88, 0.68] : [1, 0.72, 0.47];

interface Ball {
  id: CelestialBodyId;
  group: THREE.Group;
  spin: THREE.Group;
  globe: THREE.ShaderMaterial;
  ring?: THREE.ShaderMaterial;
  glow: THREE.ShaderMaterial;
  size: number;
  speed: number;
  turn: number;
  boost: number;
  wasLocked: boolean;
}

export function ArSkyScene(props: ArSkySceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const live = useRef(props);
  live.current = props;
  const starsRef = useRef<{ stars: THREE.BufferGeometry; lines: THREE.BufferGeometry } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      live.current.onUnavailable?.();
      return;
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 12000);
    camera.position.z = 10000;
    const cam = {
      uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() },
      uK: { value: new THREE.Vector2(1, 1) },
    };
    const add = (o: THREE.Object3D, order: number) => {
      o.frustumCulled = false;
      o.renderOrder = order;
      scene.add(o);
    };

    const sky = skyMaterial(cam);
    add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sky), 0);

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STARS.length * 3), 3));
    starGeo.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(STARS.map((s) => s.mag)), 1));
    starGeo.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(STARS.flatMap((s) => tintOf(s.bv))), 3));
    starGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(STARS.map((s) => (s.hip * 0.6180339) % 1)), 1));
    const starMat = starMaterial(cam);
    starMat.uniforms.uDpr.value = dpr;
    const stars = new THREE.Points(starGeo, starMat);
    add(stars, 2);

    const lineGeo = new THREE.BufferGeometry();
    const edges = Object.values(LINES).reduce((n, l) => n + l.length, 0);
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edges * 6), 3));
    const lineMat = new THREE.ShaderMaterial({
      uniforms: cam,
      vertexShader: `${PROJECT} varying float vUp; void main() { vUp = position.z; gl_Position = onScreen(position); }`,
      fragmentShader: `varying float vUp; void main() { gl_FragColor = vec4(0.55, 0.72, 0.92, vUp < 0.0 ? 0.08 : 0.3); }`,
      transparent: true, depthTest: false, depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    add(lines, 1);
    starsRef.current = { stars: starGeo, lines: lineGeo };
    placeStars(live.current);

    const loader = new THREE.TextureLoader();
    const textures: THREE.Texture[] = [];
    const load = (url: string, m: THREE.ShaderMaterial) =>
      loader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 4;
        textures.push(t);
        m.uniforms.uMap.value = t;
        m.uniforms.uReady.value = 1;
      });

    const sphere = new THREE.SphereGeometry(1, 64, 48);
    const ringGeo = new THREE.RingGeometry(1.24, 2.27, 128, 1);
    const quad = new THREE.PlaneGeometry(6, 6);
    const balls: Ball[] = CELESTIAL_BODY_LIST.map(({ id, axialTiltDeg }) => {
      const group = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
      const globe = planetMaterial(id), glow = glowMaterial(id);
      load(SOLAR_SYSTEM_SCOPE_URLS[id].replace('.webp', '_1k.webp'), globe);
      const ball = new THREE.Mesh(sphere, globe);
      ball.renderOrder = 11;
      spin.add(ball);
      tilt.add(spin);
      tilt.rotation.set(id === 'Saturn' ? 0.38 : 0.12, 0, -THREE.MathUtils.degToRad(Math.min(axialTiltDeg, 98)));
      const halo = new THREE.Mesh(quad, glow);
      halo.renderOrder = 10;
      group.add(halo, tilt);
      let ring: THREE.ShaderMaterial | undefined;
      if (id === 'Saturn') {
        ring = ringMaterial(globe.uniforms.uLight);
        load(SOLAR_SYSTEM_SCOPE_URLS.SaturnRing, ring);
        const disc = new THREE.Mesh(ringGeo, ring);
        disc.rotation.x = -Math.PI / 2;
        disc.renderOrder = 12;
        tilt.add(disc);
      }
      group.visible = false;
      scene.add(group);
      return { id, group, spin, globe, ring, glow, size: 0, speed: 0, turn: Math.random() * 6, boost: 0, wasLocked: false };
    });

    let frame = 0, last = performance.now(), w = 0, h = 0;
    const R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3(), side = new THREE.Vector3();
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const p = live.current;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (p.paused || p.width < 2 || p.height < 2) return;
      if (w !== p.width || h !== p.height) {
        w = p.width; h = p.height;
        renderer.setSize(w, h, false);
        camera.left = -w / 2; camera.right = w / 2; camera.top = h / 2; camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
      }
      const { heading, pitch, roll } = p.attitudeRef.current;
      const [H, P, L] = [heading, pitch, roll].map(THREE.MathUtils.degToRad);
      // Same camera basis as projectEnuToScreen.
      F.set(Math.cos(P) * Math.sin(H), Math.cos(P) * Math.cos(H), Math.sin(P));
      const r0 = side.set(Math.cos(H), -Math.sin(H), 0);
      U.set(-Math.sin(P) * Math.sin(H), -Math.sin(P) * Math.cos(H), Math.cos(P));
      R.copy(r0).multiplyScalar(Math.cos(L)).addScaledVector(U, Math.sin(L));
      U.multiplyScalar(Math.cos(L)).addScaledVector(r0, -Math.sin(L));
      cam.uR.value.copy(R); cam.uU.value.copy(U); cam.uF.value.copy(F);
      const k = 1 / Math.tan(THREE.MathUtils.degToRad(p.fovDeg) / 2);
      cam.uK.value.set(k, k);

      const time = calm ? 0 : now / 1000;
      const sun = p.bodyVectors.Sun;
      sky.uniforms.uSky.value = p.skyOpacity;
      if (sun) sky.uniforms.uSun.value.copy(sun);
      stars.visible = lines.visible = p.showStars;
      starMat.uniforms.uTime.value = time;
      starMat.uniforms.uBelow.value = p.showBelowHorizon ? 1 : 0;

      balls.forEach((b, i) => {
        const v = p.bodyVectors[b.id], pos = p.positions[b.id];
        const below = !!pos && pos.altitudeDeg < 0;
        const isTarget = b.id === p.targetId;
        const locked = isTarget && p.locked;
        const wanted = !!v && !!pos && p.showPlanets && (isTarget || !p.showOnlyTarget) && (!below || p.showBelowHorizon);
        const at = wanted ? projectEnuToScreen(v, heading, pitch, roll, w, h, p.fovDeg) : null;
        const seen = !!at && at.isInFront && Math.abs(at.u - w / 2) < w / 2 + 120 && Math.abs(at.v - h / 2) < h / 2 + 120;
        b.group.visible = seen;
        if (!seen || !at || !v) { b.size *= 0.9; b.wasLocked = false; return; }

        // Grows as it nears the centre, then swells and spins up when it is found.
        const goal = bodyRadius(b.id, at.angularSeparationDeg, isTarget, locked, w, h);
        if (locked && !b.wasLocked) { b.boost = calm ? 0 : 5.5; b.glow.uniforms.uPulse.value = calm ? 1 : 0; }
        b.wasLocked = locked;
        if (!b.size) b.size = goal * 0.4;
        b.speed += ((goal - b.size) * 60 - b.speed * 10) * dt;
        b.size = calm ? goal : Math.max(0.01, b.size + b.speed * dt);
        b.boost *= Math.exp(-dt * 1.6);
        b.turn += dt * (calm ? 0 : 0.22 + b.boost);
        b.spin.rotation.y = b.turn;
        b.glow.uniforms.uPulse.value = Math.min(1, b.glow.uniforms.uPulse.value + dt / 1.1);

        const r = b.size;
        b.group.position.set(at.u - w / 2, h / 2 - at.v, (isTarget ? 9 : i) * 400);
        b.group.scale.setScalar(r);
        const u = b.globe.uniforms;
        u.uTime.value = b.glow.uniforms.uTime.value = time;
        u.uDim.value = below ? 0 : 1;
        b.glow.uniforms.uAmount.value += ((locked ? 1 : isTarget ? 0.45 : 0.16) - b.glow.uniforms.uAmount.value) * Math.min(1, dt * 5);

        if (b.id !== 'Sun' && sun) {
          // The lit fraction gives the angle to the viewer; the Sun's place on the sky gives the side.
          const cosI = THREE.MathUtils.clamp(2 * (pos.phaseFraction ?? 1) - 1, -1, 1);
          side.copy(sun).addScaledVector(v, -sun.dot(v));
          let sx = side.dot(R), sy = side.dot(U);
          const len = Math.hypot(sx, sy) || 1;
          sx /= len; sy /= len;
          const sinI = Math.sqrt(1 - cosI * cosI);
          u.uLight.value.set(sx * sinI, sy * sinI, cosI).normalize();
        }
        if (b.ring) {
          b.ring.uniforms.uCentre.value.copy(b.group.position).setZ(b.group.position.z - camera.position.z);
          b.ring.uniforms.uR.value = r;
          b.ring.uniforms.uDim.value = u.uDim.value;
        }
      });
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      starsRef.current = null;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  /** Star directions change slowly, so they are only worked out again when the time or place does. */
  function placeStars(p: ArSkySceneProps) {
    const g = starsRef.current;
    if (!g) return;
    const s = g.stars.attributes.position as THREE.BufferAttribute;
    STARS.forEach((star, i) => s.setXYZ(i, ...p.turner(star.eq)));
    s.needsUpdate = true;
    const l = g.lines.attributes.position as THREE.BufferAttribute;
    let i = 0;
    for (const [id, edges] of Object.entries(LINES)) {
      for (const edge of edges) for (const hip of edge) l.setXYZ(i++, ...(id === p.hiddenPicture ? ([0, 0, 0] as Vec) : p.turner(STAR.get(hip)!.eq)));
    }
    l.needsUpdate = true;
  }
  useEffect(() => placeStars(live.current), [props.turner, props.hiddenPicture]);

  return <div ref={mountRef} className="absolute inset-0 pointer-events-none z-[2]" aria-hidden />;
}
