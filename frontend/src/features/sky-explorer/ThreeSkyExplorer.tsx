import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Crosshair, Pause, Play, Sliders, X } from 'lucide-react';
import {
  GeodeticLocation,
  DiurnalWaypoint,
  CelestialBodyId,
  CelestialCoordinates,
  CelestialEvents,
  CELESTIAL_BODIES,
  CELESTIAL_BODY_LIST,
} from '../../types/astronomy';
import {
  getAllCelestialPositions,
  getClientCelestialDiurnalPath,
  getClientCelestialEvents,
} from '../../services/astronomyEngine';
import { azAltToEnuVector, enuToThreeJsVector } from '../../services/coordinateTransforms';
import {
  getPlanetTexture,
  getPlanetBumpMap,
  getSaturnRingTexture,
  loadSolarSystemScopeTexture,
} from '../../services/planetTextures';
import { LINES, STAR, STARS, centreOf, skyTurner, type Vec } from '../../services/starSky';
import { PICTURES } from '../../data/starPictures';
import { clock, directionWord, heightWord } from '../../services/skyWords';
import { PlanetDiscoveryModal } from '../ar-view/PlanetDiscoveryModal';
import { CelestialBodySelector } from '../../components/CelestialBodySelector';

/** Just inside the dome that the planets move on. */
const STAR_DOME = 80;
const LINKS = Object.values(LINES).flat();

interface ThreeSkyExplorerProps {
  location: GeodeticLocation;
  currentDate: Date;
  setCurrentDate?: (d: Date) => void;
  isLive?: boolean;
  setIsLive?: (live: boolean) => void;
  selectedBody?: CelestialBodyId;
  onSelectBody?: (body: CelestialBodyId) => void;
}

export function ThreeSkyExplorer({
  location,
  currentDate,
  setCurrentDate,
  isLive = true,
  setIsLive,
  selectedBody = 'Sun',
  onSelectBody,
}: ThreeSkyExplorerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // References to persistent Three.js objects
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Dictionary of meshes and labels for all 9 bodies
  const bodyMeshesRef = useRef<Record<CelestialBodyId, THREE.Mesh | null>>({
    Sun: null,
    Moon: null,
    Mercury: null,
    Venus: null,
    Mars: null,
    Jupiter: null,
    Saturn: null,
    Uranus: null,
    Neptune: null,
  });

  const bodyLabelsRef = useRef<Record<CelestialBodyId, THREE.Sprite | null>>({
    Sun: null,
    Moon: null,
    Mercury: null,
    Venus: null,
    Mars: null,
    Jupiter: null,
    Saturn: null,
    Uranus: null,
    Neptune: null,
  });

  const sunCoronaRef = useRef<THREE.Sprite | null>(null);
  const activeRayRef = useRef<THREE.Line | null>(null);
  const activeProjectionRef = useRef<THREE.Line | null>(null);
  const pointLightRef = useRef<THREE.PointLight | null>(null);
  const groundDiscRef = useRef<THREE.Mesh | null>(null);
  const diurnalGroupRef = useRef<THREE.Group | null>(null);
  const starSkyRef = useRef<{ stars: THREE.Points; group: THREE.Group; links: THREE.LineSegments; names: { id: string; sprite: THREE.Sprite }[] } | null>(null);
  const labelsGroupRef = useRef<THREE.Group | null>(null);
  const leadersGroupRef = useRef<THREE.Group | null>(null);
  const avatarGroupRef = useRef<THREE.Group | null>(null);
  const avatarTelescopeRef = useRef<THREE.Group | null>(null);

  // Perspective Mode: 'map' (Whole 3D Celestial Map) vs 'human' (First-Person Stargazer POV)
  const [perspectiveMode, setPerspectiveMode] = useState<'map' | 'human'>('map');
  const perspectiveModeRef = useRef<'map' | 'human'>('map');
  const humanAnglesRef = useRef<{ yaw: number; pitch: number }>({ yaw: Math.PI, pitch: 0.35 });
  const [humanHeadingDeg, setHumanHeadingDeg] = useState<number>(180);
  const [humanPitchDeg, setHumanPitchDeg] = useState<number>(20);
  const [humanFov, setHumanFov] = useState<number>(55);

  // Scale & Depth Radii (proportional AU progression for True Depth Mode)
  const BODY_DEPTH_RADII: Record<CelestialBodyId, number> = useMemo(() => ({
    Moon: 38,
    Mercury: 52,
    Venus: 66,
    Sun: 80,
    Mars: 96,
    Jupiter: 118,
    Saturn: 140,
    Uranus: 162,
    Neptune: 182,
  }), []);

  // Visual toggles & settings
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(10);
  const [groundMode, setGroundMode] = useState<'translucent' | 'solid' | 'wireframe'>('translucent');
  const [showAllBodies, setShowAllBodies] = useState<boolean>(true);
  const [showConstellations, setShowConstellations] = useState<boolean>(true);
  const [isCloseUp, setIsCloseUp] = useState<boolean>(false);
  const [scaleMode, setScaleMode] = useState<'dome' | 'depth'>('dome');
  const [showSpatialGuide, setShowSpatialGuide] = useState<boolean>(false);
  const [showDossier, setShowDossier] = useState<boolean>(false);

  const activeBodyMeta = CELESTIAL_BODIES[selectedBody] || CELESTIAL_BODIES.Sun;

  // Real-time planetary positions
  const allPositions = useMemo(() => {
    return getAllCelestialPositions(location, currentDate);
  }, [location, currentDate]);

  const activeCoords: CelestialCoordinates = allPositions[selectedBody] || allPositions.Sun;

  // Real-time rise/culmination/set events
  const bodyEvents: CelestialEvents = useMemo(() => {
    return getClientCelestialEvents(selectedBody, location, currentDate);
  }, [selectedBody, location, currentDate]);

  const dateKey = `${selectedBody}-${currentDate.getFullYear()}-${currentDate.getMonth()}-${currentDate.getDate()}`;

  const currentMinutes = useMemo(() => {
    return currentDate.getHours() * 60 + currentDate.getMinutes() + currentDate.getSeconds() / 60;
  }, [currentDate]);

  // Handle Time Slider change
  const handleSliderChange = useCallback((minutes: number) => {
    if (setIsLive) setIsLive(false);
    setIsPlaying(false);
    const newDate = new Date(currentDate);
    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    const secs = Math.floor((minutes * 60) % 60);
    newDate.setHours(hours, mins, secs);
    if (setCurrentDate) setCurrentDate(newDate);
  }, [currentDate, setCurrentDate, setIsLive]);

  // Jump to specific time preset
  const jumpToTime = useCallback((targetIso: string | null) => {
    if (!targetIso || !setCurrentDate) return;
    if (setIsLive) setIsLive(false);
    setIsPlaying(false);
    setCurrentDate(new Date(targetIso));
  }, [setCurrentDate, setIsLive]);

  // Playback timer loop
  const currentDateRef = useRef(currentDate);
  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  useEffect(() => {
    if (!isPlaying || !setCurrentDate) return;
    const interval = setInterval(() => {
      const next = new Date(currentDateRef.current.getTime() + playbackSpeed * 60 * 1000 * 0.1);
      setCurrentDate(next);
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, playbackSpeed, setCurrentDate]);

  // Corona texture generator
  const createCoronaTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255, 240, 180, 1.0)');
    gradient.addColorStop(0.25, 'rgba(245, 158, 11, 0.7)');
    gradient.addColorStop(0.6, 'rgba(234, 88, 12, 0.25)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  };

  /** Words on a canvas exactly as wide as they need, so long names are never cut off. */
  const paintLabel = (sprite: THREE.Sprite, text: string, color: string, size: number, plate: boolean) => {
    if (sprite.userData.text === text && sprite.userData.color === color) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = `600 ${size * 2}px Inter, system-ui, sans-serif`;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + size * 2;
    canvas.height = size * 4;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (plate) {
      ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
      ctx.beginPath();
      ctx.roundRect?.(0, size * 0.4, canvas.width, size * 3.2, size * 0.6);
      ctx.fill();
    } else {
      ctx.shadowColor = '#000';
      ctx.shadowBlur = size / 3;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    sprite.material.map?.dispose();
    sprite.material.map = texture;
    sprite.material.needsUpdate = true;
    sprite.scale.set(canvas.width / 17, canvas.height / 17, 1);
    sprite.userData.text = text;
    sprite.userData.color = color;
  };

  const createTextSprite = (text: string, color: string = '#F59E0B', size: number = 44) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    paintLabel(sprite, text, color, size, false);
    return sprite;
  };

  const updateBodyLabel = (bodyId: CelestialBodyId, text: string, color: string = '#FCD34D') => {
    const sprite = bodyLabelsRef.current[bodyId];
    if (sprite) paintLabel(sprite, text, color, 34, true);
  };

  // Build Procedural 3D Human Stargazer Avatar with Dynamic Telescope
  const buildStargazerAvatar = () => {
    const avatar = new THREE.Group();

    // High-contrast materials for space observer
    const suitMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b, // slate-800 space suit
      roughness: 0.5,
      metalness: 0.2,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 }); // glowing cyan trim
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.8 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.1,
      metalness: 0.9,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.85,
      roughness: 0.25,
    });

    // 1. Boots & Legs
    [-0.22, 0.22].forEach((x) => {
      // Boot
      const bootGeo = new THREE.BoxGeometry(0.24, 0.18, 0.44);
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(x, 0.09, 0.05);
      avatar.add(boot);

      // Leg
      const legGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.82, 12);
      const leg = new THREE.Mesh(legGeo, suitMat);
      leg.position.set(x, 0.52, 0);
      avatar.add(leg);

      // Knee pad
      const padGeo = new THREE.BoxGeometry(0.18, 0.14, 0.12);
      const pad = new THREE.Mesh(padGeo, trimMat);
      pad.position.set(x, 0.52, 0.11);
      avatar.add(pad);
    });

    // 2. Belt & Pelvis
    const beltGeo = new THREE.CylinderGeometry(0.33, 0.31, 0.16, 16);
    const belt = new THREE.Mesh(beltGeo, trimMat);
    belt.position.set(0, 0.96, 0);
    avatar.add(belt);

    // 3. Torso / Explorer Jacket
    const torsoGeo = new THREE.BoxGeometry(0.68, 0.74, 0.42);
    const torso = new THREE.Mesh(torsoGeo, suitMat);
    torso.position.set(0, 1.4, 0);
    avatar.add(torso);

    // Glowing Chest Emblem
    const emblemGeo = new THREE.CircleGeometry(0.09, 16);
    const emblem = new THREE.Mesh(emblemGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
    emblem.position.set(0, 1.48, 0.22);
    avatar.add(emblem);

    // Life support pack
    const packGeo = new THREE.BoxGeometry(0.48, 0.58, 0.22);
    const pack = new THREE.Mesh(packGeo, bootMat);
    pack.position.set(0, 1.42, -0.3);
    avatar.add(pack);

    // 4. Head & Helmet Visor
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.95, 0);

    const helmetGeo = new THREE.SphereGeometry(0.3, 24, 24);
    const helmet = new THREE.Mesh(helmetGeo, suitMat);
    headGroup.add(helmet);

    // Glowing Golden/Amber Face Visor
    const visorGeo = new THREE.SphereGeometry(0.28, 16, 16, 0, Math.PI, 0, Math.PI / 1.6);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0, 0.02, 0.06);
    headGroup.add(visor);
    avatar.add(headGroup);

    // 5. Left Arm holding holographic star chart tablet
    const leftArmGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.55, 12);
    const leftArm = new THREE.Mesh(leftArmGeo, suitMat);
    leftArm.position.set(-0.42, 1.35, 0.15);
    leftArm.rotation.x = Math.PI / 3;
    avatar.add(leftArm);

    const tabletGeo = new THREE.BoxGeometry(0.28, 0.04, 0.38);
    const tablet = new THREE.Mesh(tabletGeo, new THREE.MeshBasicMaterial({ color: 0x0284c7 }));
    tablet.position.set(-0.42, 1.42, 0.36);
    tablet.rotation.x = -Math.PI / 6;
    avatar.add(tablet);

    // 6. Right Arm & Celestial Telescope (aims dynamically)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.42, 1.5, 0);

    const telescopeGroup = new THREE.Group();

    // Telescope Brass Barrel
    const barrelGeo = new THREE.CylinderGeometry(0.06, 0.09, 1.3, 16);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, brassMat);
    barrel.position.set(0, 0, 0.65);
    telescopeGroup.add(barrel);

    // Objective Lens
    const lensGeo = new THREE.CylinderGeometry(0.12, 0.09, 0.15, 16);
    lensGeo.rotateX(Math.PI / 2);
    const lens = new THREE.Mesh(lensGeo, trimMat);
    lens.position.set(0, 0, 1.25);
    telescopeGroup.add(lens);

    // Light beam from lens
    const beamPts = [new THREE.Vector3(0, 0, 1.3), new THREE.Vector3(0, 0, 4.5)];
    const beamGeo = new THREE.BufferGeometry().setFromPoints(beamPts);
    const beamLine = new THREE.Line(
      beamGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 })
    );
    telescopeGroup.add(beamLine);

    rightArmPivot.add(telescopeGroup);
    avatar.add(rightArmPivot);

    return { group: avatar, telescope: telescopeGroup, head: headGroup };
  };

  // 1. Initial Scene Setup (Mount Once)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth;
    const height = mount.clientHeight || 560;

    // A. Scene & Camera
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030712);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.5, 3500);
    camera.position.set(0, 55, 140);
    cameraRef.current = camera;

    // B. WebGL Renderer - Solid deep space background (alpha: false ensures true pitch black)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setClearColor(0x030712, 1.0);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);

    // C. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = true;
    controls.minDistance = 8;
    controls.maxDistance = 500;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // D. Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0xfff5d0, 2.5, 600, 0.5);
    scene.add(pointLight);
    pointLightRef.current = pointLight;

    // E2. The same real stars and star pictures as the AR scanner; the time effect below puts them in place
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STARS.length * 3), 3));
    starGeo.setAttribute('color', new THREE.Float32BufferAttribute(STARS.flatMap(({ bv, mag }) => {
      const c = new THREE.Color(bv < 0.2 ? 0xc4d6ff : bv < 0.9 ? 0xffffff : 0xffd2a0).multiplyScalar(THREE.MathUtils.clamp(1.15 - mag * 0.15, 0.3, 1));
      return [c.r, c.g, c.b];
    }), 3));
    starGeo.setAttribute('size', new THREE.Float32BufferAttribute(STARS.map((x) => THREE.MathUtils.clamp(6.5 - x.mag * 0.95, 1.6, 7)), 1));
    const starPoints = new THREE.Points(starGeo, new THREE.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute float size; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*1.5; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(vC,exp(-d*d*3.)); }',
    }));
    starPoints.frustumCulled = false;
    scene.add(starPoints);

    const constGroup = new THREE.Group();
    scene.add(constGroup);
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINKS.length * 6), 3));
    const links = new THREE.LineSegments(linkGeo, new THREE.LineBasicMaterial({ color: 0x8fb4ea, transparent: true, opacity: 0.6 }));
    links.frustumCulled = false;
    constGroup.add(links);
    const names = PICTURES.map((picture) => {
      const sprite = createTextSprite(picture.name, '#a9c4ee', 24);
      constGroup.add(sprite);
      return { id: picture.id, sprite };
    });
    starSkyRef.current = { stars: starPoints, group: constGroup, links, names };

    // F2. Dedicated Labels & Leader Lines Groups (World Space - avoids planet axial rotation tilt)
    const labelsGroup = new THREE.Group();
    scene.add(labelsGroup);
    labelsGroupRef.current = labelsGroup;

    const leadersGroup = new THREE.Group();
    scene.add(leadersGroup);
    leadersGroupRef.current = leadersGroup;

    // G. Horizon Ground Disc
    const horizonRadius = 80;
    const horizonGeo = new THREE.CircleGeometry(horizonRadius, 64);
    horizonGeo.rotateX(-Math.PI / 2);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0x070d1d,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const horizonDisc = new THREE.Mesh(horizonGeo, horizonMat);
    scene.add(horizonDisc);
    groundDiscRef.current = horizonDisc;

    // Outer Horizon Boundary
    const boundaryPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const theta = (i / 64) * Math.PI * 2;
      boundaryPoints.push(new THREE.Vector3(Math.cos(theta) * horizonRadius, 0, Math.sin(theta) * horizonRadius));
    }
    const boundaryGeo = new THREE.BufferGeometry().setFromPoints(boundaryPoints);
    const boundaryLine = new THREE.Line(
      boundaryGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 })
    );
    scene.add(boundaryLine);

    // Compass Rings
    [25, 50, 75].forEach((rad) => {
      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const theta = (i / 64) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(theta) * rad, 0, Math.sin(theta) * rad));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
      const ringLine = new THREE.Line(
        ringGeo,
        new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.35 })
      );
      scene.add(ringLine);
    });

    // Crosshair Lines
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, -horizonRadius),
      new THREE.Vector3(0, 0, horizonRadius),
      new THREE.Vector3(-horizonRadius, 0, 0),
      new THREE.Vector3(horizonRadius, 0, 0),
    ]);
    const axisLine = new THREE.LineSegments(
      axisGeo,
      new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.6 })
    );
    scene.add(axisLine);

    // H. Cardinal Direction Sprites
    const spriteN = createTextSprite('North', '#ff8a7a', 36);
    spriteN.position.set(0, 2, -horizonRadius - 8);
    scene.add(spriteN);

    const spriteS = createTextSprite('South', '#e2e8f0', 36);
    spriteS.position.set(0, 2, horizonRadius + 8);
    scene.add(spriteS);

    const spriteE = createTextSprite('East', '#e2e8f0', 36);
    spriteE.position.set(horizonRadius + 8, 2, 0);
    scene.add(spriteE);

    const spriteW = createTextSprite('West', '#e2e8f0', 36);
    spriteW.position.set(-horizonRadius - 8, 2, 0);
    scene.add(spriteW);

    const spriteZ = createTextSprite('Straight up', '#e2e8f0', 36);
    spriteZ.position.set(0, horizonRadius + 8, 0);
    scene.add(spriteZ);

    // Celestial Sky Hemisphere (Upper Dome = Visible Sky Above Horizon)
    const skyDomeGeo = new THREE.SphereGeometry(horizonRadius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.035,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    scene.add(skyDomeMesh);

    // Altitude parallel circles at +30° and +60°
    [30, 60].forEach((altDeg) => {
      const altRad = THREE.MathUtils.degToRad(altDeg);
      const ringRad = horizonRadius * Math.cos(altRad);
      const ringY = horizonRadius * Math.sin(altRad);
      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const theta = (i / 64) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(theta) * ringRad, ringY, Math.sin(theta) * ringRad));
      }
      const altRingGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
      const altRingLine = new THREE.Line(
        altRingGeo,
        new THREE.LineDashedMaterial({ color: 0x0284c7, dashSize: 2, gapSize: 2, transparent: true, opacity: 0.3 })
      );
      altRingLine.computeLineDistances();
      scene.add(altRingLine);

      const altLabel = createTextSprite(`${altDeg}° up`, '#94a3b8', 26);
      altLabel.position.set(0, ringY + 1.5, -ringRad);
      scene.add(altLabel);
    });

    const horizonPlaneLabel = createTextSprite('Horizon', '#94a3b8', 28);
    horizonPlaneLabel.position.set(0, 1.8, -horizonRadius + 14);
    scene.add(horizonPlaneLabel);

    // H. Center Observation Platform & Animated 3D Stargazer Avatar
    const centerGroup = new THREE.Group();
    scene.add(centerGroup);

    // 1. Sleek Glass Observation Deck
    const deckGeo = new THREE.CylinderGeometry(5.2, 5.2, 0.3, 48);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x090f1d,
      transparent: true,
      opacity: 0.85,
      metalness: 0.85,
      roughness: 0.2,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.set(0, 0, 0);
    centerGroup.add(deckMesh);

    // Outer Illuminated Neon Compass Rim on Deck
    const deckRimGeo = new THREE.RingGeometry(4.9, 5.2, 64);
    deckRimGeo.rotateX(-Math.PI / 2);
    const deckRimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    deckMesh.add(new THREE.Mesh(deckRimGeo, deckRimMat));

    // Concentric Inner Glowing Target Rings on Platform
    [1.6, 3.2].forEach((r) => {
      const ringGeo = new THREE.RingGeometry(r - 0.05, r + 0.05, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.4 });
      deckMesh.add(new THREE.Mesh(ringGeo, ringMat));
    });

    // 2. The 3D Animated Stargazer Avatar Person
    const { group: avatarMesh, telescope } = buildStargazerAvatar();
    avatarMesh.position.set(0, 0.15, 0);
    centerGroup.add(avatarMesh);
    avatarGroupRef.current = avatarMesh;
    avatarTelescopeRef.current = telescope;

    // 3. Vertical Laser Beacon from Stargazer to Zenith
    const beaconPts = [new THREE.Vector3(0, 1.8, 0), new THREE.Vector3(0, 78, 0)];
    const beaconGeo = new THREE.BufferGeometry().setFromPoints(beaconPts);
    const beaconLine = new THREE.Line(
      beaconGeo,
      new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 2.0,
        gapSize: 1.5,
        transparent: true,
        opacity: 0.35,
      })
    );
    beaconLine.computeLineDistances();
    centerGroup.add(beaconLine);

    // 4. Floating 3D Text Badges Above Stargazer Avatar
    const youAreHereSprite = createTextSprite('You are here', '#ffffff', 34);
    youAreHereSprite.position.set(0, 3.4, 0);
    avatarMesh.add(youAreHereSprite); // hidden with the figure when looking from the ground


    // I. Instantiate All 9 Celestial Bodies with Authentic Procedural Textures, 2K Solar System Scope Upgrade & Axial Tilt
    CELESTIAL_BODY_LIST.forEach((body) => {
      const geo = new THREE.SphereGeometry(body.sizeRadius, 64, 64);
      const texture = getPlanetTexture(body.id);
      const bumpMap = getPlanetBumpMap(body.id);

      const isSun = body.id === 'Sun';
      const mat = new THREE.MeshStandardMaterial({
        map: texture,
        bumpMap: isSun ? undefined : bumpMap,
        bumpScale: body.id === 'Moon' || body.id === 'Mercury' ? 0.35 : (body.id === 'Mars' ? 0.25 : 0.08),
        roughness: isSun ? 0.2 : (body.id === 'Moon' || body.id === 'Mercury' ? 0.85 : 0.6),
        metalness: 0.05,
        emissive: isSun ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
        emissiveIntensity: isSun ? 0.8 : 0,
      });

      // Seamlessly upgrade to authentic 2K Solar System Scope texture when available
      loadSolarSystemScopeTexture(body.id, (realTex) => {
        mat.map = realTex;
        mat.needsUpdate = true;
      });

      const mesh = new THREE.Mesh(geo, mat);

      // Scientifically accurate axial tilt
      if (body.axialTiltDeg !== undefined) {
        mesh.rotation.z = THREE.MathUtils.degToRad(body.axialTiltDeg);
      }

      scene.add(mesh);
      bodyMeshesRef.current[body.id] = mesh;

      // Realistic Atmospheric Glow Shell for Earth, Venus, Mars, Gas Giants
      if (['Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].includes(body.id)) {
        const atmoGeo = new THREE.SphereGeometry(body.sizeRadius * 1.05, 32, 32);
        const atmoColor = body.id === 'Mars' ? 0xef4444 : (body.id === 'Venus' ? 0xfef08a : (body.id === 'Uranus' ? 0x38bdf8 : (body.id === 'Neptune' ? 0x3b82f6 : 0xf59e0b)));
        const atmoMat = new THREE.MeshBasicMaterial({
          color: atmoColor,
          transparent: true,
          opacity: 0.18,
          side: THREE.BackSide,
        });
        const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
        mesh.add(atmoMesh);
      }

      // Special Saturn Cassini Ring Plane
      if (body.hasRings) {
        const ringGeo = new THREE.RingGeometry(body.sizeRadius * 1.35, body.sizeRadius * 2.5, 64);
        ringGeo.rotateX(Math.PI / 2.7);
        const ringTexture = getSaturnRingTexture();
        const ringMat = new THREE.MeshBasicMaterial({
          map: ringTexture,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        loadSolarSystemScopeTexture('SaturnRing', (ringTex) => {
          ringMat.map = ringTex;
          ringMat.needsUpdate = true;
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        mesh.add(ringMesh);
      }

      // Special Sun Corona Halo
      if (body.id === 'Sun') {
        const coronaTexture = createCoronaTexture();
        const coronaMat = new THREE.SpriteMaterial({
          map: coronaTexture,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const coronaSprite = new THREE.Sprite(coronaMat);
        coronaSprite.scale.set(26, 26, 1);
        mesh.add(coronaSprite);
        sunCoronaRef.current = coronaSprite;
      }

      // Floating Name/Altitude Sprite in World Space (never tumbles with planet spin)
      const label = createTextSprite(body.name, '#ffffff', 34);
      labelsGroup.add(label);
      bodyLabelsRef.current[body.id] = label;
    });

    // J. Active Target Direct Vector Ray
    const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 40, 0)]);
    const rayMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.8, linewidth: 2 });
    const activeRay = new THREE.Line(rayGeo, rayMat);
    scene.add(activeRay);
    activeRayRef.current = activeRay;

    // K. Active Target Ground Projection Line
    const projGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const projMat = new THREE.Line(
      projGeo,
      new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 2, gapSize: 1, transparent: true, opacity: 0.5 })
    );
    projMat.computeLineDistances();
    scene.add(projMat);
    activeProjectionRef.current = projMat;

    // Group for Diurnal Path Spline Lines
    const diurnalGroup = new THREE.Group();
    scene.add(diurnalGroup);
    diurnalGroupRef.current = diurnalGroup;

    // L. 60 FPS Render Loop
    let animId: number;
    const animate = (time: number) => {
      animId = requestAnimationFrame(animate);

      // Only run OrbitControls when in 3D Map mode to prevent it overriding First-Person camera look
      if (perspectiveModeRef.current === 'map') {
        controls.update();
      } else {
        // Human POV: Keep camera pinned to observer eye level (y = 1.85) looking in human direction
        const { yaw, pitch } = humanAnglesRef.current;
        camera.position.set(0, 1.85, 0);
        const lookX = Math.sin(yaw) * Math.cos(pitch);
        const lookY = Math.sin(pitch);
        const lookZ = -Math.cos(yaw) * Math.cos(pitch);
        camera.lookAt(new THREE.Vector3(lookX, 1.85 + lookY, lookZ));
      }

      // Slow axial rotation for planets along their tilted polar axis to reveal authentic surface details
      CELESTIAL_BODY_LIST.forEach((body) => {
        const m = bodyMeshesRef.current[body.id];
        if (m) m.rotateY(0.003);
      });

      // Stargazer Avatar subtle breathing & dynamic celestial aiming
      if (avatarGroupRef.current) {
        if (perspectiveModeRef.current === 'map') {
          avatarGroupRef.current.visible = true;
          avatarGroupRef.current.position.y = 0.15 + Math.sin(time * 0.003) * 0.02;

          // Smoothly rotate the avatar to face the target body's azimuth
          const targetAzRad = THREE.MathUtils.degToRad(-activeCoords.azimuthDeg + 180);
          avatarGroupRef.current.rotation.y = THREE.MathUtils.lerp(avatarGroupRef.current.rotation.y, targetAzRad, 0.05);

          // Tilt telescope to point at target body altitude
          if (avatarTelescopeRef.current) {
            const targetAltRad = THREE.MathUtils.degToRad(Math.max(-10, activeCoords.altitudeDeg));
            avatarTelescopeRef.current.rotation.x = THREE.MathUtils.lerp(avatarTelescopeRef.current.rotation.x, -targetAltRad, 0.05);
          }
        } else {
          // Hide avatar in Human POV mode so user has unobstructed first-person view
          avatarGroupRef.current.visible = false;
        }
      }

      // Pulsing Sun Corona
      if (sunCoronaRef.current) {
        const pulse = 24 + 3.0 * Math.sin(time * 0.003);
        sunCoronaRef.current.scale.set(pulse, pulse, 1);
      }

      renderer.render(scene, camera);
    };
    animate(0);

    // M. Pointer Listeners for First-Person Look & Zoom in Human POV
    let isDragging = false;
    let lastPointer = { x: 0, y: 0 };
    const domEl = renderer.domElement;
    domEl.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      if (perspectiveModeRef.current !== 'human') return;
      isDragging = true;
      lastPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (perspectiveModeRef.current !== 'human' || !isDragging) return;
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      lastPointer = { x: e.clientX, y: e.clientY };

      // Invert dy so dragging UP tilts the camera UP towards Zenith
      humanAnglesRef.current.yaw -= dx * 0.0035;
      humanAnglesRef.current.pitch -= dy * 0.0035;
      // Clamp pitch from looking at horizon to straight up at Zenith
      humanAnglesRef.current.pitch = Math.max(-0.25, Math.min(Math.PI / 2 - 0.02, humanAnglesRef.current.pitch));

      const { yaw, pitch } = humanAnglesRef.current;
      camera.position.set(0, 1.85, 0);
      const lookX = Math.sin(yaw) * Math.cos(pitch);
      const lookY = Math.sin(pitch);
      const lookZ = -Math.cos(yaw) * Math.cos(pitch);
      camera.lookAt(new THREE.Vector3(lookX, 1.85 + lookY, lookZ));

      let heading = (THREE.MathUtils.radToDeg(yaw) % 360 + 360) % 360;
      setHumanHeadingDeg(Math.round(heading));
      setHumanPitchDeg(Math.round(THREE.MathUtils.radToDeg(pitch)));
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (perspectiveModeRef.current !== 'human') return;
      e.preventDefault();
      camera.fov = Math.max(15, Math.min(85, camera.fov + e.deltaY * 0.04));
      camera.updateProjectionMatrix();
      setHumanFov(Math.round(camera.fov));
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    // N. Responsive Resize Observer
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [location.latitude, location.longitude, location.elevationM]);

  // 2. Turn the real stars to this place and time
  useEffect(() => {
    const sky = starSkyRef.current;
    if (!sky) return;
    sky.group.visible = showConstellations;
    const turn = skyTurner({ lat: location.latitude, lon: location.longitude }, currentDate);
    const put = (v: Vec) => enuToThreeJsVector(new THREE.Vector3(...turn(v)), STAR_DOME);
    const at = sky.stars.geometry.attributes.position as THREE.BufferAttribute;
    STARS.forEach((star, i) => at.setXYZ(i, ...put(star.eq).toArray()));
    at.needsUpdate = true;
    const ends = sky.links.geometry.attributes.position as THREE.BufferAttribute;
    LINKS.flat().forEach((hip, i) => ends.setXYZ(i, ...put(STAR.get(hip)!.eq).toArray()));
    ends.needsUpdate = true;
    sky.names.forEach(({ id, sprite }) => sprite.position.copy(put(centreOf(id))));
  }, [location, currentDate, showConstellations]);

  // 3. Diurnal Trajectory Spline Update for Currently Selected Body
  useEffect(() => {
    const diurnalGroup = diurnalGroupRef.current;
    if (!diurnalGroup) return;

    while (diurnalGroup.children.length > 0) {
      const child = diurnalGroup.children[0];
      diurnalGroup.remove(child);
      if (child instanceof THREE.Line) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }

    const waypoints: DiurnalWaypoint[] = getClientCelestialDiurnalPath(selectedBody, location, currentDate, 10);
    const dayPoints: THREE.Vector3[] = [];
    const nightPoints: THREE.Vector3[] = [];

    const activeRadius = scaleMode === 'depth' ? BODY_DEPTH_RADII[selectedBody] : 80;

    waypoints.forEach((wp) => {
      const enu = new THREE.Vector3(wp.vectorEnu[0], wp.vectorEnu[1], wp.vectorEnu[2]);
      const v3 = enuToThreeJsVector(enu, activeRadius);
      if (wp.isVisible) {
        dayPoints.push(v3);
      } else {
        nightPoints.push(v3);
      }
    });

    const activeColor = new THREE.Color(activeBodyMeta.color);

    if (dayPoints.length > 2) {
      const daySpline = new THREE.CatmullRomCurve3(dayPoints);
      const daySplineGeo = new THREE.BufferGeometry().setFromPoints(daySpline.getPoints(120));
      const dayLine = new THREE.Line(
        daySplineGeo,
        new THREE.LineBasicMaterial({ color: activeColor, transparent: true, opacity: 0.95 })
      );
      diurnalGroup.add(dayLine);
    }

    if (nightPoints.length > 2) {
      const nightSpline = new THREE.CatmullRomCurve3(nightPoints);
      const nightSplineGeo = new THREE.BufferGeometry().setFromPoints(nightSpline.getPoints(120));
      const nightLine = new THREE.Line(
        nightSplineGeo,
        new THREE.LineDashedMaterial({ color: 0x3b82f6, dashSize: 2.5, gapSize: 1.5, transparent: true, opacity: 0.4 })
      );
      nightLine.computeLineDistances();
      diurnalGroup.add(nightLine);
    }
  }, [selectedBody, location, dateKey, activeBodyMeta.color, scaleMode, BODY_DEPTH_RADII]);

  // 4. Real-Time Position Updates for ALL 9 Bodies with Collision Avoidance & Leader Pins
  useEffect(() => {
    // Clear previous leader lines
    const leadersGroup = leadersGroupRef.current;
    if (leadersGroup) {
      while (leadersGroup.children.length > 0) {
        const child = leadersGroup.children[0];
        leadersGroup.remove(child);
        if (child instanceof THREE.Line) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      }
    }

    // Sort visible bodies by altitude ascending to stagger bottom-to-top
    const visibleBodies = CELESTIAL_BODY_LIST.filter((b) => showAllBodies || b.id === selectedBody);
    const sorted = [...visibleBodies].sort((a, b) => {
      const altA = allPositions[a.id]?.altitudeDeg ?? 0;
      const altB = allPositions[b.id]?.altitudeDeg ?? 0;
      return altA - altB;
    });

    const placedLabels: { az: number; alt: number; offset: number }[] = [];

    sorted.forEach((body) => {
      const mesh = bodyMeshesRef.current[body.id];
      const label = bodyLabelsRef.current[body.id];
      const pos = allPositions[body.id];
      if (!mesh || !label || !pos) return;

      const isVisible = showAllBodies || body.id === selectedBody;
      mesh.visible = isVisible;
      label.visible = isVisible;

      const bodyRadius = scaleMode === 'depth' ? BODY_DEPTH_RADII[body.id] : 80;
      const enu = azAltToEnuVector(pos.azimuthDeg, pos.altitudeDeg);
      const v3 = enuToThreeJsVector(enu, bodyRadius);
      mesh.position.copy(v3);

      const labelText = pos.altitudeDeg >= 0 ? `${body.name}, ${Math.round(pos.altitudeDeg)}° up` : body.name;
      updateBodyLabel(body.id, labelText, pos.isAboveHorizon ? '#ffffff' : '#94a3b8');

      // Base label height above planet sphere in World Space
      let yOffset = body.sizeRadius + 4.5;

      for (const placed of placedLabels) {
        const dAz = Math.abs(pos.azimuthDeg - placed.az);
        const azDiff = Math.min(dAz, 360 - dAz);
        const altDiff = Math.abs(pos.altitudeDeg - placed.alt);

        // If angular distance is less than 16° azimuth and 14° altitude, stagger vertically
        if (azDiff < 16 && altDiff < 14) {
          yOffset = Math.max(yOffset, placed.offset + 7.5);
        }
      }

      placedLabels.push({ az: pos.azimuthDeg, alt: pos.altitudeDeg, offset: yOffset });

      // Position label in World Space directly above the planet (immune to planet axial tilt/spin)
      label.position.set(v3.x, v3.y + yOffset, v3.z);

      // When planets are in close cluster and staggered high, draw a subtle glowing dashed leader line
      if (yOffset > body.sizeRadius + 5.5 && leadersGroup && isVisible) {
        const leaderPts = [
          new THREE.Vector3(v3.x, v3.y + body.sizeRadius + 0.6, v3.z),
          new THREE.Vector3(v3.x, v3.y + yOffset - 2.8, v3.z),
        ];
        const leaderGeo = new THREE.BufferGeometry().setFromPoints(leaderPts);
        const leaderMat = new THREE.LineDashedMaterial({
          color: new THREE.Color(body.color),
          dashSize: 1.2,
          gapSize: 0.8,
          transparent: true,
          opacity: 0.65,
        });
        const leaderLine = new THREE.Line(leaderGeo, leaderMat);
        leaderLine.computeLineDistances();
        leadersGroup.add(leaderLine);
      }
    });

    // Update active body ray and ground projection
    if (activeRayRef.current && activeProjectionRef.current && pointLightRef.current) {
      const activePos = allPositions[selectedBody];
      if (activePos) {
        const activeRadius = scaleMode === 'depth' ? BODY_DEPTH_RADII[selectedBody] : 80;
        const enu = azAltToEnuVector(activePos.azimuthDeg, activePos.altitudeDeg);
        const v3 = enuToThreeJsVector(enu, activeRadius);

        pointLightRef.current.position.copy(v3);
        pointLightRef.current.intensity = activePos.isAboveHorizon ? 2.5 : 0.4;

        // Line-of-sight ray originating from stargazer telescope (y = 1.5) to celestial target
        activeRayRef.current.geometry.setFromPoints([new THREE.Vector3(0, 1.5, 0), v3]);
        (activeRayRef.current.material as THREE.LineBasicMaterial).color.set(activeBodyMeta.color);

        const groundFootprint = new THREE.Vector3(v3.x, 0, v3.z);
        activeProjectionRef.current.geometry.setFromPoints([
          new THREE.Vector3(0, 0, 0),
          groundFootprint,
          v3,
        ]);
        activeProjectionRef.current.computeLineDistances();
      }
    }
  }, [allPositions, selectedBody, showAllBodies, activeBodyMeta.color, scaleMode, BODY_DEPTH_RADII]);

  // 5. Perspective Mode Switch Handler (Whole Map vs Human POV)
  useEffect(() => {
    perspectiveModeRef.current = perspectiveMode;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    if (perspectiveMode === 'human') {
      controls.enabled = false;
      if (avatarGroupRef.current) avatarGroupRef.current.visible = false;

      // Initialize orientation looking towards selected active celestial body
      const initYaw = THREE.MathUtils.degToRad(activeCoords.azimuthDeg);
      const initPitch = THREE.MathUtils.degToRad(Math.max(-10, activeCoords.altitudeDeg));
      humanAnglesRef.current = { yaw: initYaw, pitch: initPitch };

      camera.position.set(0, 1.85, 0);
      const lookX = Math.sin(initYaw) * Math.cos(initPitch);
      const lookY = Math.sin(initPitch);
      const lookZ = -Math.cos(initYaw) * Math.cos(initPitch);
      camera.lookAt(new THREE.Vector3(lookX, 1.85 + lookY, lookZ));

      setHumanHeadingDeg(Math.round(activeCoords.azimuthDeg));
      setHumanPitchDeg(Math.round(activeCoords.altitudeDeg));
    } else {
      controls.enabled = true;
      if (avatarGroupRef.current) avatarGroupRef.current.visible = true;
      camera.fov = 50;
      camera.updateProjectionMatrix();
      camera.position.set(0, 55, 140);
      controls.target.set(0, 0, 0);
      controls.update();
    }
  }, [perspectiveMode]);

  // Turn First-Person Stargazer View directly to look at selected target
  const snapHumanToBody = () => {
    const camera = cameraRef.current;
    if (!camera) return;
    const targetYaw = THREE.MathUtils.degToRad(activeCoords.azimuthDeg);
    const targetPitch = THREE.MathUtils.degToRad(Math.max(-10, activeCoords.altitudeDeg));
    humanAnglesRef.current = { yaw: targetYaw, pitch: targetPitch };

    camera.position.set(0, 1.85, 0);
    const lookX = Math.sin(targetYaw) * Math.cos(targetPitch);
    const lookY = Math.sin(targetPitch);
    const lookZ = -Math.cos(targetYaw) * Math.cos(targetPitch);
    camera.lookAt(new THREE.Vector3(lookX, 1.85 + lookY, lookZ));

    setHumanHeadingDeg(Math.round(activeCoords.azimuthDeg));
    setHumanPitchDeg(Math.round(activeCoords.altitudeDeg));
  };

  // 6. Ground Opacity Mode Switch
  useEffect(() => {
    if (!groundDiscRef.current) return;
    const mat = groundDiscRef.current.material as THREE.MeshBasicMaterial;
    if (groundMode === 'solid') {
      mat.opacity = 0.85;
      mat.wireframe = false;
    } else if (groundMode === 'translucent') {
      mat.opacity = 0.35;
      mat.wireframe = false;
    } else if (groundMode === 'wireframe') {
      mat.opacity = 0.15;
      mat.wireframe = true;
    }
    mat.needsUpdate = true;
  }, [groundMode]);

  // Camera Presets
  const setCameraView = (type: 'default' | 'top' | 'focusBody' | 'closeUp' | 'ground' | 'avatarCenter') => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    if (perspectiveMode !== 'map') {
      setPerspectiveMode('map');
      controls.enabled = true;
      if (avatarGroupRef.current) avatarGroupRef.current.visible = true;
    }

    if (type === 'default') {
      camera.position.set(0, 55, 140);
      controls.target.set(0, 0, 0);
      setIsCloseUp(false);
    } else if (type === 'avatarCenter') {
      camera.position.set(0, 5, 10);
      controls.target.set(0, 1.5, 0);
      setIsCloseUp(false);
    } else if (type === 'top') {
      camera.position.set(0, 180, 0.1);
      controls.target.set(0, 0, 0);
      setIsCloseUp(false);
    } else if (type === 'ground') {
      camera.position.set(0, 3, 10);
      controls.target.set(0, 15, -40);
      setIsCloseUp(false);
    } else if (type === 'focusBody') {
      const mesh = bodyMeshesRef.current[selectedBody];
      if (mesh) {
        const p = mesh.position;
        camera.position.set(p.x * 0.45, p.y * 0.45 + 18, p.z * 0.45 + 35);
        controls.target.copy(p);
        setIsCloseUp(false);
      }
    } else if (type === 'closeUp') {
      const mesh = bodyMeshesRef.current[selectedBody];
      if (mesh) {
        const p = mesh.position;
        // Cinematic macro camera close-up to inspect realistic craters/clouds/rings
        const offset = activeBodyMeta.sizeRadius * 3.2;
        camera.position.set(p.x + offset * 0.5, p.y + offset * 0.3, p.z + offset);
        controls.target.copy(p);
        setIsCloseUp(true);
      }
    }
    controls.update();
  };

  const formatClock = (mins: number) => {
    const h = Math.floor(mins / 60) % 24;
    const m = Math.floor(mins % 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  const isBelowHorizon = activeCoords.altitudeDeg < 0;

  const activeName = selectedBody === 'Sun' || selectedBody === 'Moon' ? `the ${activeBodyMeta.name}` : activeBodyMeta.name;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="skymap-page-title text-3xl sm:text-4xl">The whole sky, from the outside</h1>
        <p className="mt-1 text-slate-300">
          {isBelowHorizon
            ? `${activeName.replace(/^t/, 'T')} is below the ground right now. Slide the time to watch it rise.`
            : `${activeName.replace(/^t/, 'T')} is up in the ${directionWord(activeCoords.azimuthDeg)}, ${heightWord(activeCoords.altitudeDeg)}. The curved line is its path today.`}
        </p>
      </header>

      <CelestialBodySelector selectedBody={selectedBody} onSelectBody={(body) => onSelectBody && onSelectBody(body)} allPositions={allPositions} />

      <div className="rounded-lg overflow-hidden relative bg-[#06080d] h-[60vh] sm:h-[65vh] min-h-[400px] max-h-[720px]">
        <div className="absolute top-3 inset-x-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
          <div className="flex rounded-lg bg-[#0a101b]/95 border border-slate-700 p-1 pointer-events-auto" role="group" aria-label="Where to look from">
            {([['map', 'From outside'], ['human', 'From the ground']] as const).map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={perspectiveMode === mode} onClick={() => setPerspectiveMode(mode)} className={`h-9 px-3 rounded-md text-sm font-medium whitespace-nowrap ${perspectiveMode === mode ? 'bg-slate-100 text-slate-900' : 'text-slate-300 hover:text-white'}`}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={() => setShowSpatialGuide(!showSpatialGuide)} aria-expanded={showSpatialGuide} aria-label="View settings and help" className="ar-icon-button pointer-events-auto">
            {showSpatialGuide ? <X className="w-5 h-5" /> : <Sliders className="w-5 h-5" />}
          </button>
        </div>

        {showSpatialGuide && (
          <div className="absolute top-16 right-3 z-30 w-72 max-w-[calc(100%-1.5rem)] max-h-[calc(100%-5rem)] overflow-y-auto rounded-lg bg-[#0a101b]/95 border border-slate-700 p-4 text-sm text-slate-200 space-y-2">
            {([
              ['Star patterns', showConstellations, setShowConstellations],
              ['All the planets', showAllBodies, setShowAllBodies],
              ['Farther planets are farther out', scaleMode === 'depth', (on: boolean) => setScaleMode(on ? 'depth' : 'dome')],
              ['See through the ground', groundMode !== 'solid', (on: boolean) => setGroundMode(on ? 'translucent' : 'solid')],
            ] as [string, boolean, (on: boolean) => void][]).map(([label, on, set]) => (
              <label key={label} className="flex items-center justify-between gap-3 min-h-[2.5rem] cursor-pointer">
                {label}
                <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="w-5 h-5 accent-orbit-primary" />
              </label>
            ))}
            <div className="border-t border-slate-700 pt-3 space-y-2 text-slate-300">
              <p><b className="text-white">The flat circle</b> is the ground around you. Things above it are in your sky now.</p>
              <p><b className="text-white">The small person</b> is you, with a telescope that follows the world you choose.</p>
              <p><b className="text-white">Planets look much bigger here</b> than they do in the real sky.</p>
            </div>
          </div>
        )}

        {perspectiveMode === 'human' && (
          <div className="absolute inset-0 pointer-events-none grid place-items-center z-10">
            <Crosshair className="w-7 h-7 text-white/60" />
          </div>
        )}

        <div className="absolute bottom-3 inset-x-3 z-20 flex flex-wrap items-end justify-between gap-2 pointer-events-none">
          <p className="text-sm text-slate-200 [text-shadow:0_1px_5px_#000]">
            {perspectiveMode === 'human' ? `Facing ${directionWord(humanHeadingDeg)}, ${humanPitchDeg < 0 ? 'towards the ground' : heightWord(humanPitchDeg)}` : 'Drag to turn, pinch or scroll to zoom'}
          </p>
          <div className="flex flex-wrap gap-2 pointer-events-auto">
            {perspectiveMode === 'human' ? (
              <>
                {([['Wide', 65], ['Zoom in', 18]] as const).map(([label, fov]) => (
                  <button key={label} type="button" aria-pressed={humanFov === fov} className="ar-button" onClick={() => {
                    if (!cameraRef.current) return;
                    cameraRef.current.fov = fov;
                    cameraRef.current.updateProjectionMatrix();
                    setHumanFov(fov);
                  }}>{label}</button>
                ))}
                <button type="button" onClick={snapHumanToBody} className="ar-button-main">Turn to {activeName}</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setCameraView(isCloseUp ? 'default' : 'closeUp')} className="ar-button">{isCloseUp ? 'Whole sky' : `Fly to ${activeName}`}</button>
                <button type="button" onClick={() => setShowDossier(true)} className="ar-button-main">Meet {activeName}</button>
              </>
            )}
          </div>
        </div>

        {showDossier && (
          <PlanetDiscoveryModal bodyId={selectedBody} coordinates={activeCoords} onClose={() => setShowDossier(false)} closeLabel="Back to the 3D sky" />
        )}

        {/* Three.js Canvas Container */}
        <div
          ref={mountRef}
          style={{ touchAction: 'none' }}
          className="w-full h-full cursor-grab active:cursor-grabbing select-none touch-none"
        />
      </div>

      <section aria-label="Time" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => { setPlaybackSpeed(15); setIsPlaying(!isPlaying); }} className="ar-button-main">
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            {isPlaying ? 'Stop' : 'Play the day'}
          </button>
          {([['Rises', bodyEvents.riseUtc], ['Highest', bodyEvents.culminationUtc], ['Sets', bodyEvents.setUtc]] as const).map(([label, at]) => (
            <button key={label} type="button" onClick={() => jumpToTime(at)} disabled={!at} className="ar-button disabled:opacity-40">{label}{at ? ` ${clock(at)}` : ''}</button>
          ))}
          {!isLive && (
            <button type="button" onClick={() => { setIsPlaying(false); setCurrentDate?.(new Date()); setIsLive?.(true); }} className="ar-button">Back to now</button>
          )}
        </div>
        <label className="block text-slate-300">
          Time of day: <b className="text-white tabular-nums">{formatClock(currentMinutes)}</b>
          <input type="range" min={0} max={1439} step={1} value={Math.round(currentMinutes)} onChange={(e) => handleSliderChange(Number(e.target.value))} className="w-full h-10 accent-orbit-primary cursor-pointer" />
          <span className="flex justify-between text-sm text-slate-400"><span>Midnight</span><span>Morning</span><span>Noon</span><span>Evening</span><span>Midnight</span></span>
        </label>
      </section>
    </div>
  );
}
