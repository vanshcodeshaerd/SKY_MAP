import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { WelcomeViewportLayout } from './useWelcomeViewportLayout';
import * as THREE from 'three';

/** Planets above the words on a phone, beside them on anything wider. */
export function WelcomeResponsiveCamera({
  layout,
  controlsRef,
}: {
  layout: WelcomeViewportLayout;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera, size } = useThree();

  useEffect(() => {
    camera.position.set(0, layout.camY, layout.camZ);

    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = layout.fov;

      const xOffset = -Math.round(size.width * layout.viewShiftRatio);
      camera.setViewOffset(size.width, size.height, xOffset, Math.round(size.height * layout.viewLiftRatio), size.width, size.height);
      camera.updateProjectionMatrix();
    }

    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.minDistance = layout.minDist;
      controls.maxDistance = layout.maxDist;
      controls.update();
    }
  }, [layout, camera, size, controlsRef]);

  return null;
}
