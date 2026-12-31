import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { visibilityFromMode, type CelestialFilterMode } from '../../services/celestialVisibility';
import {
  ArrowRight,
  Camera,
  Clock,
  Compass,
  Gamepad2,
  Glasses,
  MapPin,
  RefreshCw,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  GeodeticLocation,
  ManualCalibration,
  DeviceOrientationState,
  CelestialBodyId,
  CELESTIAL_BODIES,
  CELESTIAL_BODY_LIST,
} from '../../types/astronomy';
import { getAllCelestialPositions, getEclipticPathEnuPoints, CELESTIAL_DETECTION_PRIORITY } from '../../services/astronomyEngine';
import { getHybridEphemeris } from '../../services/serverEphemeris';
import { azAltToEnuVector, projectEnuToScreen } from '../../services/coordinateTransforms';
import { useCameraStream } from '../../hooks/useCameraStream';
import { STARS, centreOf, skyTurner, type Vec } from '../../services/starSky';
import { PICTURES } from '../../data/starPictures';
import { huntTargets, saveHuntFind, savePicture } from '../../services/skyGames';
import { localDateKey } from '../../services/dailyChallenge';
import { getPlanetThumbnail } from '../../services/planetPictures';
import { CelestialBodySelector } from '../../components/CelestialBodySelector';
import {
  buildSubHorizonCatalog,
  classifyArBodyVisibility,
  isInArViewport,
  AR_SUB_HORIZON_BOTTOM_EXTRA_PX,
  AR_VIEWPORT_MARGIN_PX,
} from './arSubHorizon';
import { PlanetDiscoveryModal } from './PlanetDiscoveryModal';
import { ArSkyScene, bodyRadius, type SkyAttitude } from './ArSkyScene';
import { StarPictureGame, pictureFov } from './StarPictureGame';
import { PlanetHunt } from './PlanetHunt';
import { phoneAttitude } from '../../services/deviceAttitude';
import { useMissionProgressContext } from '../../hooks/useMissionProgress';
import * as THREE from 'three';

interface ARSkyViewProps {
  location: GeodeticLocation;
  currentDate: Date;
  serverOnline?: boolean;
  setCurrentDate?: (d: Date) => void;
  isLive?: boolean;
  setIsLive?: (live: boolean) => void;
  orientation: DeviceOrientationState;
  needsOrientationPermission: boolean;
  onRequestOrientationPermission: () => Promise<boolean>;
  calibration: ManualCalibration;
  onOpenCalibration: () => void;
  manualYaw: number;
  manualPitch: number;
  manualRoll: number;
  selectedBody?: CelestialBodyId;
  onSelectBody?: (body: CelestialBodyId) => void;
  onRequestGps?: () => void;
  gpsLoading?: boolean;
  onNavigateTo3DExplorer?: (body: CelestialBodyId) => void;
  onCaptureToCvLab?: (file: File) => void;
}

export function ARSkyView({
  location,
  currentDate,
  serverOnline = false,
  setCurrentDate,
  isLive = true,
  setIsLive,
  orientation,
  needsOrientationPermission,
  onRequestOrientationPermission,
  calibration,
  onOpenCalibration,
  manualYaw,
  manualPitch,
  manualRoll,
  selectedBody = 'Sun',
  onSelectBody,
  onRequestGps,
  gpsLoading,
  onNavigateTo3DExplorer,
  onCaptureToCvLab,
}: ARSkyViewProps) {
  const { setArBodyLocked, reportArAlignmentHold, alignmentHoldProgress, awardGameXp } =
    useMissionProgressContext();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    videoRef,
    isActive: isCameraActive,
    error: cameraError,
    startCamera,
    toggleFacingMode,
    facingMode,
  } = useCameraStream();

  // Mode: AR (Camera Passthrough) vs VR (Gyro Cosmic Planetarium)
  const [viewMode, setViewMode] = useState<'ar' | 'vr'>('ar');
  const [nightVisionMode, setNightVisionMode] = useState<boolean>(false);
  const [celestialFilterMode, setCelestialFilterMode] = useState<CelestialFilterMode>('BOTH');
  const skyVisibility = useMemo(() => visibilityFromMode(celestialFilterMode), [celestialFilterMode]);
  const [showConstellations, setShowConstellations] = useState<boolean>(true);
  /** Games played on the live sky: joining star pictures, or hunting planets from clues. */
  const [game, setGame] = useState<'stars' | 'hunt' | null>(null);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const [picture, setPicture] = useState<string | null>(null);
  const [huntHint, setHuntHint] = useState<CelestialBodyId | null>(null);
  const [huntFound, setHuntFound] = useState<CelestialBodyId[]>([]);
  const [webglMissing, setWebglMissing] = useState(false);
  const [cameraNoteClosed, setCameraNoteClosed] = useState(false);
  /** Star pictures zoom in, like looking through binoculars. */
  const fov = game === 'stars' && picture ? pictureFov(picture, window.innerWidth < 640) : calibration.fieldOfViewDeg;
  const [showAllPlanetsInAR, setShowAllPlanetsInAR] = useState<boolean>(true);
  const constellationsLayerOn =
    skyVisibility.stars && skyVisibility.constellationLines && showConstellations;
  const planetsLayerOn = skyVisibility.planets;
  const applyCelestialFilterMode = useCallback((mode: CelestialFilterMode) => {
    setCelestialFilterMode(mode);
    if (mode === 'CONSTELLATIONS') {
      setShowConstellations(true);
      setShowAllPlanetsInAR(false);
    } else if (mode === 'PLANETS') {
      setShowAllPlanetsInAR(true);
      setShowConstellations(false);
    } else {
      setShowConstellations(true);
      setShowAllPlanetsInAR(true);
    }
  }, []);
  const [showEcliptic, setShowEcliptic] = useState<boolean>(true);
  const [skyOpacity, setSkyOpacity] = useState<number>(0.45);

  // Modern UI states: clean popover menus to eliminate screen clutter
  const [isLayersOpen, setIsLayersOpen] = useState<boolean>(false);
  const [showSubHorizonPlanets, setShowSubHorizonPlanets] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('skygazer_sub_horizon');
      return stored !== null ? stored === 'true' : true;
    } catch {
      return true;
    }
  });
  const [invertPitch, setInvertPitch] = useState<boolean>(false);

  // Quick compass & altitude tilt trim for real-life magnetic/attitude alignment (+/- degrees on the fly)
  const [quickAzimuthNudge, setQuickAzimuthNudge] = useState<number>(0);
  const [quickAltitudeNudge, setQuickAltitudeNudge] = useState<number>(0);

  // Auto-Scan vs Manual Pin Mode (Free Sky Exploration)
  const [autoScanMode, setAutoScanMode] = useState<boolean>(true);
  const [discoveredBodyId, setDiscoveredBodyId] = useState<CelestialBodyId | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const lockHoldTimerRef = useRef<{ bodyId: CelestialBodyId; startTime: number } | null>(null);
  const lastDismissedRef = useRef<{ bodyId: CelestialBodyId; time: number } | null>(null);
  const lastLockedBodyRef = useRef<CelestialBodyId | null>(null);

  const [viewport, setViewport] = useState({ width: 800, height: 600 });


  const clientEphemeris = useMemo(
    () => getAllCelestialPositions(location, currentDate),
    [location, currentDate]
  );

  const clientBodyEnuVectors = useMemo(() => {
    const vectors = {} as Record<CelestialBodyId, THREE.Vector3>;
    for (const info of CELESTIAL_BODY_LIST) {
      const pos = clientEphemeris[info.id];
      vectors[info.id] = azAltToEnuVector(pos.azimuthDeg, pos.altitudeDeg);
    }
    return vectors;
  }, [clientEphemeris]);

  const [allPositions, setAllPositions] = useState(clientEphemeris);
  const [bodyEnuVectors, setBodyEnuVectors] = useState<Record<CelestialBodyId, THREE.Vector3>>(
    clientBodyEnuVectors
  );

  const activeBodyEnuVectors =
    Object.keys(bodyEnuVectors).length >= 8 ? bodyEnuVectors : clientBodyEnuVectors;

  useEffect(() => {
    setAllPositions(clientEphemeris);
    setBodyEnuVectors(clientBodyEnuVectors);
  }, [clientEphemeris, clientBodyEnuVectors]);

  useEffect(() => {
    let cancelled = false;
    getHybridEphemeris(location, currentDate, serverOnline).then((hybrid) => {
      if (!cancelled) {
        // The server sends positions only, so phase and brightness come from the local calculation.
        const merged = { ...hybrid.positions };
        for (const { id } of CELESTIAL_BODY_LIST) merged[id] = { ...clientEphemeris[id], ...hybrid.positions[id] };
        setAllPositions(merged);
        setBodyEnuVectors(hybrid.vectors);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [location, currentDate, serverOnline, clientEphemeris]);

  const subHorizonCatalog = useMemo(
    () => buildSubHorizonCatalog(allPositions),
    [allPositions]
  );

  // Star directions, worked out again every few seconds as the sky turns
  const starTick = Math.floor(currentDate.getTime() / 5000);
  const turner = useMemo(
    () => skyTurner({ lat: location.latitude, lon: location.longitude }, new Date(starTick * 5000)),
    [location.latitude, location.longitude, starTick]
  );
  const skyLabels = useMemo(() => {
    const toVector = (v: Vec) => new THREE.Vector3(...turner(v));
    return {
      stars: STARS.filter((star) => star.name && star.mag < 1.6).map((star) => ({ name: star.name!, mag: star.mag, enu: toVector(star.eq) })),
      pictures: PICTURES.map((p) => ({ name: p.name, enu: toVector(centreOf(p.id)) })),
    };
  }, [turner]);

  // Ecliptic path uses the same Horizon pipeline as planet positions (consistent refraction)
  const eclipticEnuPoints = useMemo(() => {
    return getEclipticPathEnuPoints(location, currentDate, 10);
  }, [location, currentDate]);

  // Cardinal Horizon Directions (N, NE, E, SE, S, SW, W, NW) at Alt = 0
  const cardinalEnuPoints = useMemo(() => {
    const cardinals = [
      { label: 'N', az: 0 },
      { label: 'NE', az: 45 },
      { label: 'E', az: 90 },
      { label: 'SE', az: 135 },
      { label: 'S', az: 180 },
      { label: 'SW', az: 225 },
      { label: 'W', az: 270 },
      { label: 'NW', az: 315 },
    ];
    return cardinals.map((c) => ({
      label: c.label,
      az: c.az,
      enu: azAltToEnuVector(c.az, 0),
    }));
  }, []);

  // Projected screen coordinates map for all 9 bodies
  const [projectedBodies, setProjectedBodies] = useState<
    Record<
      CelestialBodyId,
      {
        u: number;
        v: number;
        isInFront: boolean;
        angularSeparationDeg: number;
        azimuthOffsetDeg: number;
        elevationOffsetDeg: number;
      }
    >
  >({} as any);

  // Names drawn over the 3D sky
  const [projectedConstellationLabels, setProjectedConstellationLabels] = useState<
    { name: string; x: number; y: number }[]
  >([]);
  const [isTimeTravelOpen, setIsTimeTravelOpen] = useState<boolean>(false);

  // Projected star points for AR canvas overlay
  const [projectedStars, setProjectedStars] = useState<
    { u: number; v: number; name: string }[]
  >([]);

  // Projected Ecliptic Path lines
  const [projectedEcliptic, setProjectedEcliptic] = useState<{ x: number; y: number; inFront: boolean }[]>([]);

  // Projected Horizon Cardinal Points
  const [projectedCardinals, setProjectedCardinals] = useState<
    { label: string; x: number; y: number; inFront: boolean }[]
  >([]);

  // Azimuth beacons on the horizon arc for sub-horizon bodies (sky-view underground layer)
  const [projectedSubHorizonBeacons, setProjectedSubHorizonBeacons] = useState<
    Record<CelestialBodyId, { u: number; v: number; isInFront: boolean; azimuthOffsetDeg: number }>
  >({} as Record<CelestialBodyId, { u: number; v: number; isInFront: boolean; azimuthOffsetDeg: number }>);

  // Gyro Smoothing State for jitter-free 60 FPS motion
  const smoothedAnglesRef = useRef({ heading: 180, pitch: 30, roll: 0 });
  const attitudeRef = useRef<SkyAttitude>({ heading: 180, pitch: 30, roll: 0 });
  const renderFrameRef = useRef(0);
  const [hudHeading, setHudHeading] = useState<number>(180);
  const [hudPitch, setHudPitch] = useState<number>(30);

  // Handle container resize
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setViewport({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight || 560,
        });
      }
    };
    updateSize();
    // The view also changes height when a game or the motion note opens, not only with the window
    const watcher = new ResizeObserver(updateSize);
    if (containerRef.current) watcher.observe(containerRef.current);
    return () => watcher.disconnect();
  }, []);

  // 60 FPS Real-Time Projection Engine for AR & VR
  useEffect(() => {
    let animId: number;

    const renderLoop = () => {
      animId = requestAnimationFrame(renderLoop);

      const hasSensor =
        orientation.compassHeading !== undefined &&
        orientation.compassHeading !== null &&
        orientation.cameraPitch !== undefined &&
        orientation.cameraPitch !== null;

      const targetAlpha = hasSensor ? orientation.compassHeading! : manualYaw;
      const targetBeta = hasSensor ? orientation.cameraPitch! : manualPitch;
      const targetGamma =
        orientation.cameraRoll !== undefined && orientation.cameraRoll !== null ? orientation.cameraRoll! : manualRoll;

      // Steadied by phoneAttitude for this exact frame, so it is used as it is.
      const steady = hasSensor ? phoneAttitude.at(performance.now()) : null;
      if (steady) {
        smoothedAnglesRef.current = steady;
      } else {
        const dHeading = ((targetAlpha - smoothedAnglesRef.current.heading + 540) % 360) - 180;
        const dPitch = targetBeta - smoothedAnglesRef.current.pitch;
        const dRoll = targetGamma - smoothedAnglesRef.current.roll;
        const motionSpeed = Math.abs(dHeading) + Math.abs(dPitch);
        const adaptiveFactor =
          motionSpeed > 8 ? 0.78 : motionSpeed > 2.5 ? 0.5 : motionSpeed > 0.45 ? 0.22 : 0.07;
        smoothedAnglesRef.current.heading =
          (smoothedAnglesRef.current.heading + dHeading * adaptiveFactor + 360) % 360;
        smoothedAnglesRef.current.pitch += dPitch * adaptiveFactor;
        smoothedAnglesRef.current.roll += dRoll * adaptiveFactor;
      }

      const rawAlpha = smoothedAnglesRef.current.heading;
      const rawBeta = smoothedAnglesRef.current.pitch;
      const rawGamma = smoothedAnglesRef.current.roll;

      const effectiveHeading =
        (rawAlpha + calibration.declinationDeg + calibration.azimuthNudgeDeg + quickAzimuthNudge + 360) % 360;
      const basePitch = invertPitch ? -rawBeta : rawBeta;
      const effectivePitch = Math.max(
        -89.9,
        Math.min(89.9, basePitch + calibration.altitudeNudgeDeg + quickAltitudeNudge)
      );
      const effectiveRoll = rawGamma;

      attitudeRef.current = { heading: effectiveHeading, pitch: effectivePitch, roll: effectiveRoll };
      setHudHeading(effectiveHeading);
      setHudPitch(effectivePitch);

      // Project all 9 Solar System bodies using pre-computed ENU vectors
      const bodyProjs: Record<CelestialBodyId, any> = {} as any;
      CELESTIAL_BODY_LIST.forEach((body) => {
        const enu = activeBodyEnuVectors[body.id];
        if (enu) {
          bodyProjs[body.id] = projectEnuToScreen(
            enu,
            effectiveHeading,
            effectivePitch,
            effectiveRoll,
            viewport.width,
            viewport.height,
            fov
          );
        }
      });
      setProjectedBodies(bodyProjs);

      if (showSubHorizonPlanets && subHorizonCatalog.length > 0) {
        const beacons = {} as Record<
          CelestialBodyId,
          { u: number; v: number; isInFront: boolean; azimuthOffsetDeg: number }
        >;
        subHorizonCatalog.forEach(({ bodyId, horizonEnu }) => {
          const bp = projectEnuToScreen(
            horizonEnu,
            effectiveHeading,
            effectivePitch,
            effectiveRoll,
            viewport.width,
            viewport.height,
            fov
          );
          beacons[bodyId] = {
            u: bp.u,
            v: bp.v,
            isInFront: bp.isInFront,
            azimuthOffsetDeg: bp.azimuthOffsetDeg,
          };
        });
        setProjectedSubHorizonBeacons(beacons);
      } else if (renderFrameRef.current % 12 === 0) {
        setProjectedSubHorizonBeacons({} as typeof projectedSubHorizonBeacons);
      }

      renderFrameRef.current += 1;
      const refreshDecorLayers = renderFrameRef.current % 3 === 0;

      // Project Ecliptic golden arc (every 3rd frame — static relative to slow ephemeris drift)
      if (showEcliptic && refreshDecorLayers) {
        const eclipticCoords = eclipticEnuPoints.map((vec) => {
          const p = projectEnuToScreen(
            vec,
            effectiveHeading,
            effectivePitch,
            effectiveRoll,
            viewport.width,
            viewport.height,
            fov
          );
          return { x: p.u, y: p.v, inFront: p.isInFront };
        });
        setProjectedEcliptic(eclipticCoords);
      }

      // Project Horizon Cardinal Points (N, E, S, W)
      if (refreshDecorLayers) {
        const cardinalCoords = cardinalEnuPoints.map((c) => {
          const p = projectEnuToScreen(
            c.enu,
            effectiveHeading,
            effectivePitch,
            effectiveRoll,
            viewport.width,
            viewport.height,
            fov
          );
          return { label: c.label, x: p.u, y: p.v, inFront: p.isInFront };
        });
        setProjectedCardinals(cardinalCoords);
      }

      // Star and constellation names (every 3rd frame)
      if (constellationsLayerOn && refreshDecorLayers) {
        const place = (enu: THREE.Vector3) => {
          const p = projectEnuToScreen(enu, effectiveHeading, effectivePitch, effectiveRoll, viewport.width, viewport.height, fov);
          return p.isInFront && p.u > -30 && p.u < viewport.width + 30 && p.v > 0 && p.v < viewport.height ? p : null;
        };
        const visible = <T extends { name: string; enu: THREE.Vector3 }>(list: T[]) =>
          list.flatMap((l) => {
            const p = l.enu.z > 0 ? place(l.enu) : null;
            return p ? [{ name: l.name, u: p.u, v: p.v }] : [];
          });
        setProjectedStars(visible(skyLabels.stars));
        setProjectedConstellationLabels(visible(skyLabels.pictures).map((l) => ({ name: l.name, x: l.u, y: l.v })));
      }
    };

    renderLoop();
    return () => cancelAnimationFrame(animId);
  }, [
    orientation,
    manualYaw,
    manualPitch,
    manualRoll,
    allPositions,
    activeBodyEnuVectors,
    calibration,
    quickAzimuthNudge,
    quickAltitudeNudge,
    viewport,
    skyLabels,
    fov,
    eclipticEnuPoints,
    cardinalEnuPoints,
    constellationsLayerOn,
    showEcliptic,
    invertPitch,
    showSubHorizonPlanets,
    subHorizonCatalog,
  ]);

  const hasSensor = orientation.compassHeading !== undefined && orientation.compassHeading !== null;

  /** Glides the view to a direction. Only used without motion sensors, where the phone cannot be pointed. */
  const aimFrameRef = useRef(0);
  const aimAt = useCallback((az: number, alt: number) => {
    cancelAnimationFrame(aimFrameRef.current);
    let left = 1;
    const step = () => {
      const k = Math.min(1, 0.12 / left);
      left = Math.max(0, left - 0.02);
      const { heading, pitch } = attitudeRef.current;
      const dAz = ((az - heading + 540) % 360) - 180;
      const dAlt = Math.min(88, alt) - pitch;
      if (left <= 0 || Math.hypot(dAz, dAlt) < 0.2) return;
      setQuickAzimuthNudge((n) => (n + dAz * k + 360) % 360);
      setQuickAltitudeNudge((n) => n + dAlt * k);
      aimFrameRef.current = requestAnimationFrame(step);
    };
    step();
  }, []);
  useEffect(() => () => cancelAnimationFrame(aimFrameRef.current), []);

  // Without sensors, open facing something worth seeing instead of an empty patch of sky.
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current || hasSensor) return;
    openedRef.current = true;
    const chosen = selectedBody !== 'Sun' && allPositions[selectedBody]?.altitudeDeg > 0 ? selectedBody : null;
    const best = chosen ?? (['Moon', 'Jupiter', 'Saturn', 'Venus', 'Mars'] as const).find((id) => allPositions[id]?.altitudeDeg > 10);
    if (!best) return;
    const t = window.setTimeout(() => {
      if (attitudeRef.current) aimAt(allPositions[best].azimuthDeg - 11, allPositions[best].altitudeDeg - 5);
    }, 500);
    return () => {
      window.clearTimeout(t);
      openedRef.current = false;
    };
  }, []);

  // The phone's own direction takes over: drop any turn made before motion was on, or the horizon sits wrong.
  useEffect(() => {
    if (!hasSensor) return;
    cancelAnimationFrame(aimFrameRef.current);
    setQuickAzimuthNudge(0);
    setQuickAltitudeNudge(0);
  }, [hasSensor]);

  // No camera (or not allowed): show the sky map straight away instead of an empty screen.
  useEffect(() => {
    if (cameraError) setViewMode('vr');
  }, [cameraError]);

  // Auto-start camera when entering AR Mode
  useEffect(() => {
    if (viewMode === 'ar' && !isCameraActive && !cameraError) {
      startCamera();
    }
  }, [viewMode, isCameraActive, cameraError, startCamera]);

  // Touch and pointer dragging to pan AR sky view (for manual fine-tuning and desktop/mobile without gyro)
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, startAz: 0, startAlt: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    cancelAnimationFrame(aimFrameRef.current);
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('.pointer-events-auto')) return;
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startAz: quickAzimuthNudge,
      startAlt: quickAltitudeNudge,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const newAz = (dragStartRef.current.startAz - dx * 0.18 * (fov / 60) + 360) % 360;
    const newAlt = Math.max(-110, Math.min(75, dragStartRef.current.startAlt + dy * 0.18 * (fov / 60)));
    setQuickAzimuthNudge(newAz);
    setQuickAltitudeNudge(newAlt);
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
  };

  // Angular-first detection: crosshair lock uses verified ephemeris + priority disambiguation
  const LOCK_ANGULAR_DEG = 5.5;
  const LOCK_PIXEL_PX = 68;
  const NEAR_ANGULAR_DEG = 18;
  const HYSTERESIS_ANGULAR_DEG = 1.0;
  const HYSTERESIS_PIXEL_PX = 22;

  const scoreCandidate = (angularSeparationDeg: number, distPx: number) =>
    angularSeparationDeg + (distPx / Math.max(viewport.width, 1)) * 6;

  const isCandidateLocked = (onScreen: boolean, angularSeparationDeg: number, distPx: number) =>
    onScreen && angularSeparationDeg < LOCK_ANGULAR_DEG && distPx < LOCK_PIXEL_PX;

  // Find the closest on-screen body to the optical crosshairs (Auto-Detection vs Manual Pin)
  const detectedTarget = useMemo(() => {
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;

    if (!autoScanMode && selectedBody) {
      const pos = allPositions[selectedBody];
      const proj = projectedBodies[selectedBody];
      if (!proj || !pos) return null;

      const vis = classifyArBodyVisibility(pos.altitudeDeg, proj, viewport, showSubHorizonPlanets);
      if (vis === 'hidden') return null;

      const onScreen =
        vis === 'sub-surface'
          ? proj.isInFront &&
            isInArViewport(
              proj.u,
              proj.v,
              viewport,
              AR_VIEWPORT_MARGIN_PX,
              AR_SUB_HORIZON_BOTTOM_EXTRA_PX
            )
          : proj.isInFront && isInArViewport(proj.u, proj.v, viewport);

      const distPx = Math.hypot(proj.u - cx, proj.v - cy);
      const isLocked =
        onScreen && isCandidateLocked(onScreen, proj.angularSeparationDeg, distPx);

      return {
        bodyId: selectedBody,
        proj,
        isOnScreen: onScreen,
        isLocked,
        isSubHorizon: pos.altitudeDeg < 0,
      };
    }

    const candidates: {
      bodyId: CelestialBodyId;
      proj: (typeof projectedBodies)[CelestialBodyId];
      isOnScreen: boolean;
      isLocked: boolean;
      isSubHorizon: boolean;
      distFromCenterPx: number;
      score: number;
    }[] = [];

    CELESTIAL_BODY_LIST.forEach((b) => {
      const pos = allPositions[b.id];
      if (!pos) return;

      const p = projectedBodies[b.id];
      const vis = classifyArBodyVisibility(pos.altitudeDeg, p, viewport, showSubHorizonPlanets);

      if (vis === 'above' || vis === 'sub-surface') {
        if (!p || !p.isInFront) return;

        const onScreen =
          vis === 'sub-surface'
            ? isInArViewport(
                p.u,
                p.v,
                viewport,
                AR_VIEWPORT_MARGIN_PX,
                AR_SUB_HORIZON_BOTTOM_EXTRA_PX
              )
            : isInArViewport(p.u, p.v, viewport);

        const distPx = Math.hypot(p.u - cx, p.v - cy);
        const isLocked = isCandidateLocked(onScreen, p.angularSeparationDeg, distPx);

        candidates.push({
          bodyId: b.id,
          proj: p,
          isOnScreen: onScreen,
          isLocked,
          isSubHorizon: pos.altitudeDeg < 0,
          distFromCenterPx: distPx,
          score: scoreCandidate(p.angularSeparationDeg, distPx),
        });
        return;
      }

      if (vis === 'sub-beacon') {
        const beacon = projectedSubHorizonBeacons[b.id];
        if (!beacon || !beacon.isInFront || !p) return;
        if (Math.abs(beacon.azimuthOffsetDeg) > 24) return;

        const distPx = Math.hypot(beacon.u - cx, beacon.v - cy);
        candidates.push({
          bodyId: b.id,
          proj: p,
          isOnScreen: false,
          isLocked: false,
          isSubHorizon: true,
          distFromCenterPx: distPx,
          score:
            Math.abs(beacon.azimuthOffsetDeg) +
            Math.abs(pos.altitudeDeg) * 0.12 +
            p.angularSeparationDeg * 0.35,
        });
      }
    });

    const rankCandidates = (list: typeof candidates) =>
      [...list].sort((a, b) => {
        if (a.isOnScreen !== b.isOnScreen) return a.isOnScreen ? -1 : 1;
        const scoreDiff = a.score - b.score;
        if (Math.abs(scoreDiff) > 0.15) return scoreDiff;
        return CELESTIAL_DETECTION_PRIORITY[a.bodyId] - CELESTIAL_DETECTION_PRIORITY[b.bodyId];
      });

    const onScreenCandidates = candidates.filter((c) => c.isOnScreen);
    if (onScreenCandidates.length > 0) {
      const ranked = rankCandidates(onScreenCandidates);
      const best = ranked[0];
      const currentlyFocused = lastLockedBodyRef.current;

      if (currentlyFocused && currentlyFocused !== best.bodyId) {
        const currentCandidate = ranked.find((c) => c.bodyId === currentlyFocused);
        if (currentCandidate) {
          const angularGap = best.proj.angularSeparationDeg - currentCandidate.proj.angularSeparationDeg;
          const pixelGap = best.distFromCenterPx - currentCandidate.distFromCenterPx;
          if (angularGap + HYSTERESIS_ANGULAR_DEG > 0 && pixelGap + HYSTERESIS_PIXEL_PX > 0) {
            return currentCandidate;
          }
        }
      }

      lastLockedBodyRef.current = best.bodyId;
      return best;
    }

    lastLockedBodyRef.current = null;

    const guidanceCandidates = candidates.filter((c) => c.isSubHorizon || c.proj.isInFront);
    if (guidanceCandidates.length > 0) {
      return rankCandidates(guidanceCandidates)[0];
    }

    return null;
  }, [
    autoScanMode,
    selectedBody,
    projectedBodies,
    projectedSubHorizonBeacons,
    viewport,
    allPositions,
    showSubHorizonPlanets,
  ]);

  // Conjunction / Close Cluster Detection (when 2+ planets are within close proximity on screen)
  const nearbyClusterBodies = useMemo(() => {
    if (!detectedTarget || !detectedTarget.isOnScreen) return [];
    const targetProj = detectedTarget.proj;
    return CELESTIAL_BODY_LIST.filter((b) => {
      if (b.id === detectedTarget.bodyId) return false;
      const pos = allPositions[b.id];
      if (!pos) return false;
      const vis = classifyArBodyVisibility(pos.altitudeDeg, projectedBodies[b.id], viewport, showSubHorizonPlanets);
      if (vis === 'hidden') return false;
      const p = projectedBodies[b.id];
      if (!p || !p.isInFront) return false;
      const dist = Math.hypot(p.u - targetProj.u, p.v - targetProj.v);
      return dist < 120 || p.angularSeparationDeg < 12;
    }).map((b) => ({
      body: b,
      proj: projectedBodies[b.id],
      coords: allPositions[b.id],
    }));
  }, [detectedTarget, projectedBodies, viewport, allPositions, showSubHorizonPlanets]);

  // Current active body metadata and coordinates for HUD
  const currentTargetBodyId = detectedTarget?.bodyId || selectedBody;
  const currentMeta = CELESTIAL_BODIES[currentTargetBodyId] || CELESTIAL_BODIES.Sun;
  const currentCoords = allPositions[currentTargetBodyId] || allPositions[selectedBody] || allPositions.Sun;
  const currentProj = detectedTarget?.proj || (projectedBodies[currentTargetBodyId] || {
    u: -1000,
    v: -1000,
    isInFront: false,
    angularSeparationDeg: 180,
    azimuthOffsetDeg: 0,
    elevationOffsetDeg: 0,
  });

  const currentVisibility = classifyArBodyVisibility(
    currentCoords.altitudeDeg,
    currentProj,
    viewport,
    showSubHorizonPlanets
  );
  const isCurrentPlacedOnSky =
    currentVisibility === 'above' || currentVisibility === 'sub-surface';
  const isCurrentSubBeacon = currentVisibility === 'sub-beacon';
  const isCurrentLocked = detectedTarget?.isLocked ?? false;
  const isCurrentSubHorizon = currentCoords.altitudeDeg < 0;
  const isCurrentNear =
    detectedTarget &&
    (detectedTarget.proj.angularSeparationDeg < NEAR_ANGULAR_DEG ||
      detectedTarget.isOnScreen ||
      isCurrentSubBeacon);

  // Auto Lock-On Countdown & Pop-Up Trigger
  useEffect(() => {
    if (!detectedTarget || !detectedTarget.isLocked || game || gameMenuOpen) {
      lockHoldTimerRef.current = null;
      return;
    }

    const { bodyId } = detectedTarget;

    // Check if dismissed recently within cooldown (2.2 seconds)
    if (
      lastDismissedRef.current &&
      lastDismissedRef.current.bodyId === bodyId &&
      Date.now() - lastDismissedRef.current.time < 2200
    ) {
      return;
    }

    if (!lockHoldTimerRef.current || lockHoldTimerRef.current.bodyId !== bodyId) {
      lockHoldTimerRef.current = { bodyId, startTime: Date.now() };
    } else if (Date.now() - lockHoldTimerRef.current.startTime > 1900) {
      // Leave time to see the planet swell and spin in the sky, then open its page
      setDiscoveredBodyId(bodyId);
      setIsModalOpen(true);
      lockHoldTimerRef.current = null;
      if (onSelectBody) onSelectBody(bodyId);
    }
  }, [detectedTarget, onSelectBody, game, gameMenuOpen]);

  const handleCloseModal = () => {
    if (discoveredBodyId) {
      lastDismissedRef.current = { bodyId: discoveredBodyId, time: Date.now() };
    }
    setIsModalOpen(false);
  };

  // What to do next, in words
  const guidanceInstruction = (() => {
    const name = currentMeta.id === 'Sun' || currentMeta.id === 'Moon' ? `the ${currentMeta.name}` : currentMeta.name;
    if (!planetsLayerOn) return '';
    if (isCurrentLocked) return alignmentHoldProgress >= 1 ? `You held steady on ${name}. Perfect aim!` : `You found ${name}. Hold still.`;
    if (isCurrentSubHorizon) return `${name[0].toUpperCase()}${name.slice(1)} is below the horizon right now.`;
    if (!isCurrentNear) return autoScanMode ? 'Move slowly across the sky to find a planet.' : `Looking for ${name}.`;
    const turn = currentProj.azimuthOffsetDeg;
    const lift = currentProj.elevationOffsetDeg;
    const way = [Math.abs(turn) > 2.5 && (turn > 0 ? 'right' : 'left'), Math.abs(lift) > 2.5 && (lift > 0 ? 'up' : 'down')].filter(Boolean);
    return `${name[0].toUpperCase()}${name.slice(1)} is ${way.length ? `a little ${way.join(' and ')}` : 'right here'}.`;
  })();

  useEffect(() => {
    if (detectedTarget?.isLocked && currentCoords.altitudeDeg >= 0) {
      setArBodyLocked(true, detectedTarget.bodyId, {
        moonPhaseName: currentCoords.phaseName,
        sunAltitudeDeg: currentCoords.altitudeDeg,
      });
    } else {
      setArBodyLocked(false, null);
    }
  }, [
    detectedTarget?.isLocked,
    detectedTarget?.bodyId,
    currentCoords.altitudeDeg,
    currentCoords.phaseName,
    setArBodyLocked,
  ]);

  useEffect(() => {
    const bodyId = detectedTarget?.bodyId ?? selectedBody;
    if (!isCurrentLocked || currentCoords.altitudeDeg < 0) {
      reportArAlignmentHold(bodyId, false, 0);
      return;
    }
    const timer = window.setInterval(() => {
      reportArAlignmentHold(bodyId, true, 0.25);
    }, 250);
    return () => {
      window.clearInterval(timer);
      reportArAlignmentHold(bodyId, false, 0);
    };
  }, [
    isCurrentLocked,
    detectedTarget?.bodyId,
    selectedBody,
    currentCoords.altitudeDeg,
    reportArAlignmentHold,
  ]);

  // 1-Tap Alignment Calibration to Target Body (Syncs both Azimuth and Altitude offsets immediately)
  const handleAlignToTargetBody = () => {
    const trueAz = currentCoords.azimuthDeg;
    const trueAlt = currentCoords.altitudeDeg;
    const azDiff = ((trueAz - hudHeading + 540) % 360) - 180;
    const altDiff = trueAlt - hudPitch;

    setQuickAzimuthNudge((prev) => (prev + azDiff + 360) % 360);
    setQuickAltitudeNudge((prev) => Math.max(-60, Math.min(60, prev + altDiff)));
  };

  const cameraShowing = viewMode === 'ar' && isCameraActive;
  const joining = game === 'stars' && !!picture;
  /** Keeps the camera picture the same size as the sky when a star picture zooms in. */
  const half = (deg: number) => Math.tan((deg * Math.PI) / 360);
  const cameraZoom = half(calibration.fieldOfViewDeg) / half(fov);

  const useCamera = () => {
    setViewMode('ar');
    startCamera();
  };
  const openBody = (id: CelestialBodyId) => {
    lastLockedBodyRef.current = id;
    onSelectBody?.(id);
    setDiscoveredBodyId(id);
    setIsModalOpen(true);
  };
  const jumpTo = (date: Date) => {
    setIsLive?.(false);
    setCurrentDate?.(date);
  };
  const startGame = (which: 'stars' | 'hunt') => {
    setGameMenuOpen(false);
    setPicture(null);
    setHuntHint(null);
    setHuntFound([]);
    setAutoScanMode(true);
    applyCelestialFilterMode('BOTH');
    setGame(which);
  };
  const leaveGame = () => {
    setGame(null);
    setPicture(null);
    setHuntHint(null);
  };
  const takePhoto = () => {
    const video = videoRef.current;
    if (!video?.videoWidth || !onCaptureToCvLab) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) onCaptureToCvLab(new File([blob], `ar-sky-${Date.now()}.png`, { type: 'image/png' }));
    }, 'image/png');
  };

  /** An arrow at the edge of the view, or a ring when the thing is already on screen. */
  const pointer = (() => {
    if (joining || gameMenuOpen || isLayersOpen || isTimeTravelOpen) return null;
    const id = game === 'hunt' ? huntHint : game || isCurrentPlacedOnSky || !planetsLayerOn ? null : currentTargetBodyId;
    const proj = id && projectedBodies[id];
    if (!id || !proj) return null;
    if (isInArViewport(proj.u, proj.v, viewport) && proj.isInFront) return { x: proj.u, y: proj.v, ring: true, angle: 0, label: '' };
    const dx = proj.azimuthOffsetDeg;
    const dy = -proj.elevationOffsetDeg;
    const len = Math.hypot(dx, dy) || 1;
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;
    return {
      x: Math.min(viewport.width - 52, Math.max(52, cx + (dx / len) * cx)),
      y: Math.min(viewport.height - (game ? 230 : 100), Math.max(165, cy + (dy / len) * cy)),
      ring: false,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      label: game === 'hunt' ? 'This way' : CELESTIAL_BODIES[id].name,
    };
  })();

  // Compass strip across the top, drawn to the same scale as the sky below it
  const compassMarks = Array.from({ length: 24 }, (_, i) => i * 15).flatMap((deg) => {
    const x = ((((deg - hudHeading + 540) % 360) - 180) * viewport.width) / 90;
    if (Math.abs(x) > viewport.width / 2 + 30) return [];
    const word = deg % 45 === 0 ? Object.values(COMPASS_WORDS)[deg / 45] : '';
    return [{ deg, x, word }];
  });
  const facingWords = `${Object.values(COMPASS_WORDS)[Math.round(hudHeading / 45) % 8].toLowerCase()}, ${
    hudPitch > 75 ? 'straight up' : hudPitch > 45 ? 'high up' : hudPitch > 12 ? 'partway up' : hudPitch > -8 ? 'level' : 'towards the ground'
  }`;

  return (
    <div className="space-y-3">
      {!game && (
        <CelestialBodySelector
          selectedBody={selectedBody}
          onSelectBody={(id) => {
            onSelectBody?.(id);
            if (!hasSensor) aimAt(allPositions[id].azimuthDeg, allPositions[id].altitudeDeg);
          }}
          allPositions={allPositions}
        />
      )}

      {needsOrientationPermission && !game && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-sm text-amber-100">
          <span className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-amber-300 shrink-0" />
            Let the sky follow your phone as you move it.
          </span>
          <button type="button" onClick={onRequestOrientationPermission} className="ar-button-main shrink-0">
            Turn on motion
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        className={`relative w-full ${needsOrientationPermission && !game ? 'h-[calc(100dvh-20rem)]' : 'h-[calc(100dvh-14.5rem)]'} min-h-[400px] md:h-[72vh] md:min-h-[480px] md:max-h-[820px] rounded-lg overflow-hidden bg-[#04070f] select-none cursor-grab active:cursor-grabbing`}
      >
        {viewMode === 'ar' && (
          <video
            ref={videoRef}
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
            style={{ transform: `scale(${cameraZoom})` }}
          />
        )}

        <ArSkyScene
          attitudeRef={attitudeRef}
          width={viewport.width}
          height={viewport.height}
          fovDeg={fov}
          bodyVectors={activeBodyEnuVectors}
          positions={allPositions}
          targetId={currentTargetBodyId}
          locked={isCurrentLocked}
          showPlanets={planetsLayerOn && !joining}
          showOnlyTarget={!showAllPlanetsInAR}
          showBelowHorizon={showSubHorizonPlanets}
          showStars={constellationsLayerOn}
          skyOpacity={cameraShowing ? skyOpacity : 1}
          turner={turner}
          hiddenPicture={joining ? picture : null}
          paused={isModalOpen}
          onUnavailable={() => setWebglMissing(true)}
        />

        <svg className="absolute inset-0 w-full h-full pointer-events-none z-[5]" aria-hidden>
          {planetsLayerOn && showEcliptic && !joining &&
            projectedEcliptic.map((pt, i) => {
              const next = projectedEcliptic[(i + 1) % projectedEcliptic.length];
              if (!pt.inFront || !next.inFront || Math.hypot(next.x - pt.x, next.y - pt.y) > viewport.width * 0.6) return null;
              return <line key={i} x1={pt.x} y1={pt.y} x2={next.x} y2={next.y} stroke="#f3c37a" strokeWidth={1} opacity={0.22} />;
            })}
          <g className="ar-sky-text">
            {constellationsLayerOn && !joining &&
              projectedConstellationLabels.map((l) => (
                <text key={l.name} x={l.x} y={l.y} textAnchor="middle" fill="#a9c8ea" fontSize={13} opacity={0.8}>{l.name}</text>
              ))}
            {constellationsLayerOn && !joining &&
              projectedStars.filter((s) => !planetsLayerOn || !CELESTIAL_BODY_LIST.some(({ id }) => projectedBodies[id]?.isInFront && Math.hypot(projectedBodies[id].u - s.u, projectedBodies[id].v - s.v) < 60)).map((s) => (
                <text key={s.name} x={s.u + 11} y={s.v + 4} fill="#e6e9f0" fontSize={11.5} opacity={0.72}>{s.name}</text>
              ))}
            {projectedCardinals.map((c) =>
              c.inFront && c.x > -30 && c.x < viewport.width + 30 ? (
                <text key={c.label} x={c.x} y={c.y + 19} textAnchor="middle" fill="#cfe2ea" fontSize={13} fontWeight={600}>{COMPASS_WORDS[c.label]}</text>
              ) : null
            )}
          </g>
        </svg>

        {/* Aiming ring: it opens around a world that is found, and fills while you hold still. */}
        {!joining && !gameMenuOpen && (
          <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10" width={240} height={240} aria-hidden>
            <circle cx={120} cy={120} r={isCurrentLocked ? 104 : 46} fill="none" stroke="#fff" strokeWidth={1.5} opacity={isCurrentLocked ? 0.25 : 0.38} style={{ transition: 'r .45s cubic-bezier(.2,.9,.3,1.2), opacity .3s' }} />
            {isCurrentLocked && alignmentHoldProgress > 0 && (
              <circle cx={120} cy={120} r={104} fill="none" stroke="#ffc86b" strokeWidth={3} strokeLinecap="round" pathLength={1} strokeDasharray={`${Math.min(1, alignmentHoldProgress)} 1`} transform="rotate(-90 120 120)" style={{ transition: 'stroke-dasharray .25s linear' }} />
            )}
            {!isCurrentLocked && <circle cx={120} cy={120} r={2} fill="#fff" opacity={0.7} />}
          </svg>
        )}

        {/* Planet names and tap areas. The planets themselves are drawn in 3D underneath. */}
        {planetsLayerOn && !joining &&
          CELESTIAL_BODY_LIST.map((b) => {
            const isTarget = b.id === currentTargetBodyId;
            if (!isTarget && !showAllPlanetsInAR) return null;
            const pos = allPositions[b.id];
            const proj = projectedBodies[b.id];
            if (!pos || !proj?.isInFront) return null;
            const vis = classifyArBodyVisibility(pos.altitudeDeg, proj, viewport, showSubHorizonPlanets);
            if (vis !== 'above' && vis !== 'sub-surface') return null;
            const locked = isTarget && isCurrentLocked;
            const reach = Math.max(24, bodyRadius(b.id, proj.angularSeparationDeg, isTarget, locked, viewport.width, viewport.height) + 5);
            const secret = game === 'hunt' && !huntFound.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                aria-label={secret ? 'A world in the sky' : `Open ${b.name}`}
                disabled={secret}
                onClick={() => openBody(b.id)}
                className="absolute z-[12] rounded-full pointer-events-auto cursor-pointer disabled:pointer-events-none"
                style={{ width: reach * 2, height: reach * 2, left: proj.u - reach, top: proj.v - reach }}
              >
                {webglMissing && <img src={getPlanetThumbnail(b.id)} alt="" className="w-full h-full object-contain" />}
                {!secret && (
                  <span className="ar-planet-name">
                    {b.name}
                    {pos.altitudeDeg < 0 && <small>below the ground</small>}
                    {locked && <small>Tap to explore</small>}
                  </span>
                )}
              </button>
            );
          })}

        {/* Worlds under the horizon, marked where they will rise or have set */}
        {!game && planetsLayerOn && showAllPlanetsInAR && showSubHorizonPlanets &&
          subHorizonCatalog.map(({ bodyId, coords }, i) => {
            const at = projectedSubHorizonBeacons[bodyId];
            if (bodyId === currentTargetBodyId || !at?.isInFront || at.u < 20 || at.u > viewport.width - 20 || at.v < 150 || at.v > viewport.height - 150) return null;
            if (classifyArBodyVisibility(coords.altitudeDeg, projectedBodies[bodyId], viewport, true) !== 'sub-beacon') return null;
            // Worlds that set close together share one spot, so only the first is named.
            if (subHorizonCatalog.slice(0, i).some((o) => Math.abs((projectedSubHorizonBeacons[o.bodyId]?.u ?? -999) - at.u) < 110)) return null;
            return (
              <button key={bodyId} type="button" onClick={() => openBody(bodyId)} className="absolute z-[11] -translate-x-1/2 pointer-events-auto text-xs text-slate-300 hover:text-white px-2 py-1 [text-shadow:0_1px_4px_#000]" style={{ left: at.u, top: at.v + 24 }}>
                {CELESTIAL_BODIES[bodyId].name}, below
              </button>
            );
          })}

        {/* Which way to turn: towards the chosen world, or a hint in the planet hunt */}
        {pointer && (
          <div className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-1/2" style={{ left: pointer.x, top: pointer.y }}>
            {pointer.ring ? (
              <span className="block w-24 h-24 rounded-full border-2 border-white/80 star-next" />
            ) : (
              <span className="flex flex-col items-center gap-1 text-sm font-semibold text-white [text-shadow:0_1px_5px_#000]">
                <ArrowRight className="w-8 h-8" style={{ transform: `rotate(${pointer.angle}deg)` }} />
                {pointer.label}
              </span>
            )}
          </div>
        )}

        {joining || (game === 'stars' && !picture) ? null : (
          <div className="absolute top-0 inset-x-0 z-20 flex flex-col gap-2 pointer-events-none">
            <div className="relative h-9 overflow-hidden bg-gradient-to-b from-black/70 to-transparent" role="img" aria-label={`Facing ${facingWords}`}>
              {compassMarks.map((m) => (
                <span key={m.deg} className={`absolute top-2 -translate-x-1/2 ${m.word ? 'text-[13px] font-semibold text-white' : 'w-px h-2 mt-1 bg-white/40'}`} style={{ left: viewport.width / 2 + m.x }}>{m.word}</span>
              ))}
              <span className="absolute left-1/2 bottom-0 w-0.5 h-2 -translate-x-1/2 bg-orbit-primary" />
            </div>

            <div className="flex items-start justify-between gap-2 px-2">
              <div className="flex rounded-lg bg-[#0a101b]/90 border border-slate-700 p-0.5 pointer-events-auto" role="group" aria-label="What to show">
                {(['BOTH', 'PLANETS', 'CONSTELLATIONS'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={celestialFilterMode === mode}
                    disabled={game === 'hunt'}
                    onClick={() => applyCelestialFilterMode(mode)}
                    className={`h-9 px-2.5 rounded-md text-[13px] font-medium transition-colors disabled:opacity-60 ${celestialFilterMode === mode ? 'bg-slate-100 text-slate-900' : 'text-slate-300 hover:text-white'}`}
                  >
                    {mode === 'BOTH' ? 'All' : mode === 'PLANETS' ? 'Planets' : 'Stars'}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 pointer-events-auto">
                {setCurrentDate && (
                  <button type="button" onClick={() => { setIsTimeTravelOpen(!isTimeTravelOpen); setIsLayersOpen(false); }} aria-pressed={!isLive || isTimeTravelOpen} aria-label="Change the time" title="Change the time" className="ar-icon-button">
                    <Clock className="w-5 h-5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { if (viewMode === 'ar') setViewMode('vr'); else useCamera(); }}
                  aria-label={viewMode === 'ar' ? 'Show the sky map without the camera' : 'Use the camera'}
                  title={viewMode === 'ar' ? 'Sky map without the camera' : 'Use the camera'}
                  className="ar-icon-button"
                >
                  {viewMode === 'ar' ? <Glasses className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                </button>
                <button type="button" onClick={() => { setIsLayersOpen(!isLayersOpen); setIsTimeTravelOpen(false); }} aria-pressed={isLayersOpen} aria-label="Sky settings" title="Sky settings" className="ar-icon-button">
                  <SlidersHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!game && !isLayersOpen && !isTimeTravelOpen && (
              <div className="flex flex-col items-center gap-1.5 px-3">
                <p className="text-sm font-medium text-white text-center [text-shadow:0_1px_5px_#000]" aria-live="polite">{guidanceInstruction}</p>
                {currentMeta.id === 'Sun' && currentCoords.altitudeDeg > 0 && cameraShowing && (
                  <p className="rounded-md bg-amber-300 text-slate-950 text-sm font-medium px-3 py-1.5 text-center max-w-md">
                    Never look straight at the Sun, and keep the camera off it too.
                  </p>
                )}
                {isCurrentLocked && nearbyClusterBodies.length > 0 && (
                  <p className="flex flex-wrap justify-center items-center gap-x-2 text-sm text-slate-200 [text-shadow:0_1px_5px_#000]">
                    Close by:
                    {nearbyClusterBodies.map(({ body }) => (
                      <button key={body.id} type="button" onClick={() => openBody(body.id)} className="pointer-events-auto underline underline-offset-4 decoration-slate-400 hover:text-white py-1">{body.name}</button>
                    ))}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {isTimeTravelOpen && setCurrentDate && (
          <div className="ar-panel">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Change the time</h2>
              <button type="button" onClick={() => setIsTimeTravelOpen(false)} aria-label="Close" className="ar-icon-button"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-3xl font-semibold text-white tabular-nums">
              {currentDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </p>
            <input
              type="range"
              aria-label="Time of day"
              min={0}
              max={1439}
              value={currentDate.getHours() * 60 + currentDate.getMinutes()}
              onChange={(e) => {
                const next = new Date(currentDate);
                next.setHours(Math.floor(Number(e.target.value) / 60), Number(e.target.value) % 60, 0, 0);
                jumpTo(next);
              }}
              className="w-full accent-amber-400 h-8"
            />
            <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
              Date
              <input
                type="date"
                value={localDateKey(currentDate)}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [y, m, d] = e.target.value.split('-').map(Number);
                  const next = new Date(currentDate);
                  next.setFullYear(y, m - 1, d);
                  jumpTo(next);
                }}
                className="bg-slate-900 border border-slate-600 rounded-md px-2 h-10 text-slate-100 [color-scheme:dark]"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="ar-button" onClick={() => { const next = new Date(currentDate); next.setHours(21, 0, 0, 0); jumpTo(next); }}>9 tonight</button>
              <button type="button" className="ar-button" onClick={() => jumpTo(new Date(currentDate.getTime() - 3600e3))}>1 hour back</button>
              <button type="button" className="ar-button" onClick={() => jumpTo(new Date(currentDate.getTime() + 3600e3))}>1 hour on</button>
              <button type="button" className="ar-button" disabled={isLive} onClick={() => { setIsLive?.(true); setCurrentDate(new Date()); }}>Back to now</button>
            </div>
          </div>
        )}

        {isLayersOpen && (
          <div className="ar-panel">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Sky settings</h2>
              <button type="button" onClick={() => setIsLayersOpen(false)} aria-label="Close" className="ar-icon-button"><X className="w-5 h-5" /></button>
            </div>
            <div className="divide-y divide-slate-800">
              <Switch label="Stars and star pictures" on={showConstellations} set={setShowConstellations} />
              <Switch label="All the planets" on={showAllPlanetsInAR} set={setShowAllPlanetsInAR} />
              <Switch label="Path the planets follow" on={showEcliptic} set={setShowEcliptic} />
              <Switch
                label="Worlds below the ground"
                on={showSubHorizonPlanets}
                set={(next) => {
                  setShowSubHorizonPlanets(next);
                  try {
                    localStorage.setItem('skygazer_sub_horizon', String(next));
                  } catch {
                    /* ignore */
                  }
                }}
              />
              <Switch label="Find whatever I point at" on={autoScanMode} set={setAutoScanMode} />
              <Switch label="Red light, to keep your night eyes" on={nightVisionMode} set={setNightVisionMode} />
            </div>
            {cameraShowing && (
              <>
                <label className="block text-sm text-slate-200">
                  Darken the camera picture
                  <input type="range" min="0.1" max="1" step="0.05" value={skyOpacity} onChange={(e) => setSkyOpacity(parseFloat(e.target.value))} className="w-full accent-amber-400 h-8" />
                </label>
                <button type="button" onClick={toggleFacingMode} className="ar-button"><RefreshCw className="w-4 h-4" />Switch to the {facingMode === 'environment' ? 'front' : 'back'} camera</button>
              </>
            )}
            <details className="text-sm text-slate-200 border-t border-slate-800 pt-2">
              <summary className="cursor-pointer min-h-[2.25rem] flex items-center">The sky does not line up</summary>
              <p className="text-slate-400 pb-2">Point at something you can really see, such as the Moon, then nudge the picture until it matches.</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="ar-button" onClick={() => setQuickAzimuthNudge((n) => n - 5)}>Left</button>
                <button type="button" className="ar-button" onClick={() => setQuickAzimuthNudge((n) => n + 5)}>Right</button>
                <button type="button" className="ar-button" onClick={() => setQuickAltitudeNudge((n) => n + 3)}>Up</button>
                <button type="button" className="ar-button" onClick={() => setQuickAltitudeNudge((n) => n - 3)}>Down</button>
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                <button type="button" className="ar-button" onClick={handleAlignToTargetBody}>Put {currentMeta.name} in the middle</button>
                <button type="button" className="ar-button" onClick={() => { setQuickAzimuthNudge(0); setQuickAltitudeNudge(0); }}><RotateCcw className="w-4 h-4" />Undo nudges</button>
                <button type="button" className="ar-button" onClick={() => { setIsLayersOpen(false); onOpenCalibration(); }}>More adjustments</button>
              </div>
              <Switch label="Up and down are swapped" on={invertPitch} set={setInvertPitch} />
            </details>
            {onRequestGps && (
              <button type="button" onClick={onRequestGps} disabled={gpsLoading} className="ar-button"><MapPin className="w-4 h-4" />{gpsLoading ? 'Finding you' : 'Use my exact place'}</button>
            )}
            <p className="text-xs text-slate-400">Planets are drawn much bigger than they look in the real sky, but in their true places.</p>
          </div>
        )}

        {!game && !isLayersOpen && !isTimeTravelOpen && (
          <div className="absolute bottom-0 inset-x-0 z-20 p-3 flex flex-col gap-2 pointer-events-none">
            {gameMenuOpen ? (
              <div className="pointer-events-auto cursor-default rounded-lg bg-[#0a101b]/95 border border-slate-700 p-3.5 sm:w-[25rem]">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-base font-semibold text-white">Play with the real sky</h2>
                  <button type="button" onClick={() => setGameMenuOpen(false)} aria-label="Close" className="ar-icon-button -mr-1"><X className="w-5 h-5" /></button>
                </div>
                <button type="button" onClick={() => startGame('hunt')} className="ar-choice">
                  <img src={getPlanetThumbnail('Saturn')} alt="" />
                  <span><b>Planet hunt</b>Solve a clue, then point at the right world.</span>
                </button>
                <button type="button" onClick={() => startGame('stars')} className="ar-choice mt-2">
                  <img src="/constellations-art/orion.png" alt="" />
                  <span><b>Star pictures</b>Join real stars and see who appears.</span>
                </button>
              </div>
            ) : (
              <>
                {viewMode === 'vr' && cameraError && !cameraNoteClosed && (
                  <div className="pointer-events-auto cursor-default self-start flex items-center gap-2 rounded-lg bg-[#0a101b]/95 border border-slate-700 pl-3 text-sm text-slate-200 max-w-full">
                    <span className="py-2">The camera is off, so this is the sky map.</span>
                    <button type="button" onClick={useCamera} className="underline underline-offset-4 whitespace-nowrap text-white py-2">Try again</button>
                    <button type="button" onClick={() => setCameraNoteClosed(true)} aria-label="Hide this note" className="ar-icon-button !border-0 !bg-transparent"><X className="w-4 h-4" /></button>
                  </div>
                )}
                <div className="flex items-end justify-between gap-3">
                  <p className="text-sm text-slate-200 [text-shadow:0_1px_5px_#000]">
                    Facing {facingWords}
                    {!hasSensor && <span className="block text-slate-400">Drag to look around</span>}
                  </p>
                  <div className="flex gap-2 pointer-events-auto">
                    {onCaptureToCvLab && cameraShowing && (
                      <button type="button" onClick={takePhoto} className="ar-button"><ScanLine className="w-4 h-4" />Take photo</button>
                    )}
                    <button type="button" onClick={() => setGameMenuOpen(true)} className="ar-button-main"><Gamepad2 className="w-5 h-5" />Play</button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {game === 'stars' && (
          <StarPictureGame
            attitudeRef={attitudeRef}
            viewport={viewport}
            fovDeg={fov}
            turner={turner}
            picture={picture}
            onPick={setPicture}
            onAim={hasSensor ? null : aimAt}
            onFinished={(id) => {
              if (savePicture(id)) awardGameXp(40, `Joined ${PICTURES.find((p) => p.id === id)?.name}`);
            }}
            onExit={leaveGame}
          />
        )}
        {game === 'hunt' && (
          <PlanetHunt
            targets={huntTargets(allPositions)}
            lockedId={isCurrentLocked && currentCoords.altitudeDeg > 0 ? currentTargetBodyId : null}
            sunIsUp={isLive && allPositions.Sun.altitudeDeg > -2}
            cameraOn={cameraShowing}
            onShowMe={(id) => {
              setHuntHint(id);
              // Without motion sensors, turn most of the way and leave the last bit to the player
              if (!hasSensor) aimAt(allPositions[id].azimuthDeg - 9, allPositions[id].altitudeDeg - 5);
            }}
            onFound={(id) => {
              setHuntHint(null);
              setHuntFound((all) => [...all, id]);
              if (saveHuntFind(id, new Date())) awardGameXp(30, `Hunted down ${CELESTIAL_BODIES[id].name}`);
            }}
            onLearnMore={openBody}
            onExit={leaveGame}
          />
        )}

        {/* Only red light leaves the screen, so eyes stay used to the dark */}
        {nightVisionMode && <div className="absolute inset-0 z-[60] pointer-events-none mix-blend-multiply bg-[#ff3018]" />}

        {isModalOpen && discoveredBodyId && (
          <PlanetDiscoveryModal
            bodyId={discoveredBodyId}
            coordinates={allPositions[discoveredBodyId]}
            onClose={handleCloseModal}
            onNavigateTo3DExplorer={onNavigateTo3DExplorer}
          />
        )}
      </div>
    </div>
  );
}

const COMPASS_WORDS: Record<string, string> = {
  N: 'North', NE: 'North-east', E: 'East', SE: 'South-east', S: 'South', SW: 'South-west', W: 'West', NW: 'North-west',
};

function Switch({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="w-full min-h-[2.75rem] flex items-center justify-between gap-3 text-sm text-slate-100 text-left">
      {label}
      <span className={`w-10 h-6 rounded-full p-0.5 shrink-0 transition-colors ${on ? 'bg-amber-400' : 'bg-slate-700'}`}>
        <span className={`block w-5 h-5 rounded-full transition-transform ${on ? 'translate-x-4 bg-slate-950' : 'bg-slate-300'}`} />
      </span>
    </button>
  );
}
