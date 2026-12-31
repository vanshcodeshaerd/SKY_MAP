import type { CelestialBodyId, GeodeticLocation } from '../../types/astronomy';
import { OrbitariumWelcomePage } from './orbitarium/OrbitariumWelcomePage';

interface WelcomeViewProps {
  onNavigate: (tab: 'dashboard' | 'sky3d' | 'ar' | 'cvlab') => void;
  onOpenBodyInAr: (bodyId: CelestialBodyId) => void;
  onOpenMissions: () => void;
  location: GeodeticLocation;
  isLiveGps: boolean;
  onRequestGps: () => void;
}

/** Landing experience: Orbitarium 3D solar system (imported atlas) + links into SkyMap AR tools. */
export function WelcomeView(props: WelcomeViewProps) {
  return <OrbitariumWelcomePage {...props} />;
}
