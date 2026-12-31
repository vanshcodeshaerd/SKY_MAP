import { Sun, Compass, Camera, Sparkles, Home, Sliders, MapPin, RefreshCw, Rocket } from 'lucide-react';
import { GeodeticLocation } from '../types/astronomy';
import { useMissionProgressContext } from '../hooks/useMissionProgress';

type Tab = 'welcome' | 'dashboard' | 'sky3d' | 'ar' | 'cvlab';

interface NavbarProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  location: GeodeticLocation;
  onOpenCalibration: () => void;
  onOpenMissions: () => void;
  onRequestGps?: () => void;
  gpsLoading?: boolean;
  isLiveGps?: boolean;
}

const TABS = [
  { id: 'welcome', label: 'Welcome', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: Sun },
  { id: 'sky3d', label: '3D Explorer', icon: Compass },
  { id: 'ar', label: 'AR Sky View', icon: Camera },
  { id: 'cvlab', label: 'CV Lab', icon: Sparkles },
] as const;

export function Navbar({ activeTab, setActiveTab, location, onOpenCalibration, onOpenMissions, onRequestGps, gpsLoading, isLiveGps }: NavbarProps) {
  const { rank, completedCount, totalMissions } = useMissionProgressContext();
  const place = `${Math.abs(location.latitude).toFixed(1)}°${location.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(location.longitude).toFixed(1)}°${location.longitude >= 0 ? 'E' : 'W'}`;

  return (
    <header className="relative z-30 border-b border-orbit-border bg-orbit-background">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
        <button type="button" onClick={() => setActiveTab('welcome')} className="flex items-center gap-2.5 shrink-0 min-h-[44px] text-lg font-semibold tracking-tight text-white">
          <img src="/worlds/saturn.webp" alt="" className="w-9 h-9 object-contain" />
          SkyMap AR
        </button>

        <nav className="hidden md:flex h-full" aria-label="Main">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 lg:px-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeTab === id ? 'border-orbit-primary text-white' : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 hidden lg:block" />
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onOpenMissions} className="ar-button !px-3" aria-label={`Missions, ${completedCount} of ${totalMissions} done, rank ${rank.title}`}>
            <Rocket className="w-4 h-4 text-orbit-primary" />
            <span className="hidden xl:inline">Missions</span>
            <span className="text-slate-400 tabular-nums">{completedCount}/{totalMissions}</span>
          </button>
          <button
            type="button"
            onClick={onRequestGps}
            aria-label={isLiveGps ? `Using your location, ${place}. Update it` : `Using ${place}. Find my location`}
            title={isLiveGps ? `Your location: ${place}` : `Using ${place}. Press to find your location`}
            className={`ar-icon-button ${isLiveGps ? '' : '!border-orbit-primary'}`}
          >
            {gpsLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <MapPin className={`w-4 h-4 ${isLiveGps ? 'text-emerald-300' : 'text-orbit-primary'}`} />}
          </button>
          <button type="button" onClick={onOpenCalibration} aria-label="Settings" title="Location and sensor settings" className="ar-icon-button">
            <Sliders className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
