import { useState, useEffect, useCallback, useRef } from 'react';
import { DeviceOrientationState } from '../types/astronomy';
import { attitudeOf, deviceRotation, phoneAttitude } from '../services/deviceAttitude';

export interface EnuOrientationState extends DeviceOrientationState {
  compassHeading: number | null; // 0 to 360 clockwise from North
  cameraPitch: number | null;    // -90 to +90 (0 = horizon, +90 = zenith, -90 = nadir)
  cameraRoll: number | null;     // sideways tilt in degrees
}

export function useDeviceOrientation() {
  const [orientation, setOrientation] = useState<EnuOrientationState>({
    alpha: null,
    beta: null,
    gamma: null,
    compassHeading: null,
    cameraPitch: null,
    cameraRoll: null,
    absolute: false,
    compassAccuracy: undefined,
    isSupported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    permissionGranted: false,
  });

  const [needsPermission, setNeedsPermission] = useState<boolean>(false);
  const lastRelativeRef = useRef(-Infinity);
  const lastStateRef = useRef(-Infinity);

  useEffect(() => {
    // Check if iOS 13+ permission is required
    if (
      typeof window !== 'undefined' &&
      typeof (window as any).DeviceOrientationEvent !== 'undefined' &&
      typeof (window as any).DeviceOrientationEvent.requestPermission === 'function'
    ) {
      setNeedsPermission(true);
    } else {
      setNeedsPermission(false);
      setOrientation((prev) => ({ ...prev, permissionGranted: true }));
    }
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (
      typeof window !== 'undefined' &&
      typeof (window as any).DeviceOrientationEvent !== 'undefined' &&
      typeof (window as any).DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const state = await (window as any).DeviceOrientationEvent.requestPermission();
        if (state === 'granted') {
          setOrientation((prev) => ({ ...prev, permissionGranted: true }));
          setNeedsPermission(false);
          return true;
        }
      } catch (err) {
        console.warn('Orientation permission denied:', err);
      }
      return false;
    }
    return true;
  }, []);

  useEffect(() => {
    if (!orientation.permissionGranted && needsPermission) return;

    const screenAngle = () =>
      typeof window.screen?.orientation?.angle === 'number'
        ? window.screen.orientation.angle
        : Number((window as any).orientation) || 0;

    // The scanner reads phoneAttitude on every frame. React only needs to hear about it now and then.
    const publish = (event: DeviceOrientationEvent, absolute: boolean, now: number) => {
      if (now - lastStateRef.current < 120) return;
      const steady = phoneAttitude.at(now);
      if (!steady) return;
      lastStateRef.current = now;
      setOrientation((prev) => ({
        ...prev,
        alpha: event.alpha !== null ? Number(event.alpha.toFixed(2)) : null,
        beta: event.beta !== null ? Number(event.beta.toFixed(2)) : null,
        gamma: event.gamma !== null ? Number(event.gamma.toFixed(2)) : null,
        compassHeading: Number(steady.heading.toFixed(2)),
        cameraPitch: Number(steady.pitch.toFixed(2)),
        cameraRoll: Number(steady.roll.toFixed(2)),
        absolute,
        compassAccuracy: (event as any).webkitCompassAccuracy,
      }));
    };

    // Computers send one empty event; treating it as a real direction would lock the view.
    const isEmpty = (event: DeviceOrientationEvent) => event.beta === null || event.gamma === null;

    // Android: gyroscope and compass mixed. Used for north, and for movement only if nothing steadier arrives.
    const handleAbsoluteOrientation = (event: DeviceOrientationEvent) => {
      if (isEmpty(event)) return;
      const now = performance.now();
      const q = deviceRotation(event.alpha ?? 0, event.beta!, event.gamma!, screenAngle());
      if (now - lastRelativeRef.current > 500) phoneAttitude.motion(q, now);
      phoneAttitude.compass(attitudeOf(q).heading, now);
      publish(event, true, now);
    };

    // Gyroscope movement. On iPhone the same event also carries the compass heading.
    const handleStandardOrientation = (event: DeviceOrientationEvent) => {
      if (isEmpty(event)) return;
      const now = performance.now();
      lastRelativeRef.current = now;
      phoneAttitude.motion(deviceRotation(event.alpha ?? 0, event.beta!, event.gamma!, screenAngle()), now);
      const heading = (event as any).webkitCompassHeading;
      const accuracy = (event as any).webkitCompassAccuracy;
      const hasCompass = typeof heading === 'number' && heading >= 0 && !(accuracy < 0);
      if (hasCompass) phoneAttitude.compass(heading, now);
      publish(event, event.absolute || hasCompass, now);
    };

    if (typeof window !== 'undefined') {
      if ('ondeviceorientationabsolute' in window) {
        window.addEventListener('deviceorientationabsolute', handleAbsoluteOrientation as any, true);
      }
      window.addEventListener('deviceorientation', handleStandardOrientation, true);
    }

    return () => {
      if (typeof window !== 'undefined') {
        if ('ondeviceorientationabsolute' in window) {
          window.removeEventListener('deviceorientationabsolute', handleAbsoluteOrientation as any, true);
        }
        window.removeEventListener('deviceorientation', handleStandardOrientation, true);
      }
    };
  }, [orientation.permissionGranted, needsPermission]);

  return {
    orientation,
    needsPermission,
    requestPermission,
  };
}
