import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SafetyBanner } from './components/SafetyBanner';
import { CalibrationDrawer } from './components/CalibrationDrawer';
import { MissionCompleteToast } from './components/MissionCompleteToast';
import { XpGainToast } from './components/XpGainToast';
import { MissionHub } from './components/MissionHub';
import { WelcomeView } from './features/welcome/WelcomeView';
import { SolarDashboard } from './features/dashboard/SolarDashboard';
import { useGeolocation } from './hooks/useGeolocation';
import { useDeviceOrientation } from './hooks/useDeviceOrientation';
import { MissionProgressProvider, useMissionProgressContext } from './hooks/useMissionProgress';
import { GeodeticLocation, ManualCalibration, CelestialBodyId } from './types/astronomy';
import { fetchMagneticDeclination, probeServerHealth, type ServerHealthState } from './services/api';

// The heavy 3D pages load when first opened, which keeps the first visit quick on a phone
const ThreeSkyExplorer = lazy(() => import('./features/sky-explorer/ThreeSkyExplorer').then((m) => ({ default: m.ThreeSkyExplorer })));
const ARSkyView = lazy(() => import('./features/ar-view/ARSkyView').then((m) => ({ default: m.ARSkyView })));
const CVLab = lazy(() => import('./features/cv-lab/CVLab').then((m) => ({ default: m.CVLab })));

type TabId = 'welcome' | 'dashboard' | 'sky3d' | 'ar' | 'cvlab';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('welcome');
  const [isLive, setIsLive] = useState(true);
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const geolocation = useGeolocation();

  useEffect(() => {
    if (!isLive) return;
    const interval = setInterval(() => setCurrentDate(new Date()), 1000);
    return () => clearInterval(interval);
  }, [isLive]);

  return (
    <MissionProgressProvider
      dashboardLiveActive={activeTab === 'dashboard' && isLive}
      isLiveGps={geolocation.isLiveGps}
      location={geolocation.location}
      currentDate={currentDate}
    >
      <AppMain
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isLive={isLive}
        setIsLive={setIsLive}
        geolocation={geolocation}
        currentDate={currentDate}
        setCurrentDate={setCurrentDate}
      />
    </MissionProgressProvider>
  );
}

function AppMain({
  activeTab,
  setActiveTab,
  isLive,
  setIsLive,
  geolocation,
  currentDate,
  setCurrentDate,
}: {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  isLive: boolean;
  setIsLive: (live: boolean) => void;
  geolocation: ReturnType<typeof useGeolocation>;
  currentDate: Date;
  setCurrentDate: (d: Date) => void;
}) {
  const {
    location,
    loading: gpsLoading,
    isLiveGps,
    requestGpsLocation,
    setManualLocation,
  } = geolocation;

  const [missionsOpen, setMissionsOpen] = useState(false);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(false);
  const [serverHealth, setServerHealth] = useState<ServerHealthState>({
    online: false,
    lastError: null,
    lastOkAt: null,
    coldStartHint: false,
  });
  const [selectedBody, setSelectedBody] = useState<CelestialBodyId>('Sun');
  const [capturedArFile, setCapturedArFile] = useState<File | null>(null);

  const { orientation, needsPermission, requestPermission } = useDeviceOrientation();
  const {
    markLocationConfigured,
    markVisitedSky3d,
    lastNewlyCompleted,
    clearLastNewlyCompleted,
  } = useMissionProgressContext();

  const [calibration, setCalibration] = useState<ManualCalibration>({
    azimuthNudgeDeg: 0,
    altitudeNudgeDeg: 0,
    fieldOfViewDeg: 60,
    declinationDeg: 0,
  });

  const [manualYaw, setManualYaw] = useState<number>(180);
  const [manualPitch, setManualPitch] = useState<number>(25);
  const [manualRoll, setManualRoll] = useState<number>(0);

  const handleManualLocation = useCallback(
    (newLoc: GeodeticLocation) => {
      setManualLocation(newLoc);
      markLocationConfigured();
    },
    [setManualLocation, markLocationConfigured]
  );

  useEffect(() => {
    if (isLiveGps) markLocationConfigured();
  }, [isLiveGps, markLocationConfigured]);

  useEffect(() => {
    let first = true;
    const checkHealth = async () => {
      const state = await probeServerHealth(first);
      first = false;
      setServerHealth(state);
    };
    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isLiveGps) return;
    let cancelled = false;
    fetchMagneticDeclination(location.latitude, location.longitude).then((dec) => {
      if (cancelled || dec === null) return;
      setCalibration((c) =>
        Math.abs(c.declinationDeg - dec) < 0.05 ? c : { ...c, declinationDeg: dec }
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isLiveGps, location.latitude, location.longitude]);

  useEffect(() => {
    if (activeTab === 'sky3d') markVisitedSky3d();
  }, [activeTab, markVisitedSky3d]);

  const findInSky = (bodyId: CelestialBodyId) => {
    setSelectedBody(bodyId);
    setActiveTab('ar');
  };

  return (
    <div className="skymap-app-shell orbitarium-root min-h-screen flex flex-col font-welcome-body text-orbit-foreground">
      <MissionCompleteToast missionIds={lastNewlyCompleted} onDismiss={clearLastNewlyCompleted} />
      <XpGainToast />

      {activeTab !== 'welcome' && (
        <div className="sticky top-0 z-50 bg-orbit-background">
          <SafetyBanner />
          <Navbar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            location={location}
            onOpenCalibration={() => setIsCalibrationOpen(true)}
            onOpenMissions={() => setMissionsOpen(true)}
            onRequestGps={requestGpsLocation}
            gpsLoading={gpsLoading}
            isLiveGps={isLiveGps}
          />
        </div>
      )}

      {activeTab === 'welcome' ? (
        <main className="flex-1 w-full min-h-0 bg-orbit-background">
          <WelcomeView
            onNavigate={setActiveTab}
            onOpenMissions={() => setMissionsOpen(true)}
            onOpenBodyInAr={findInSky}
            location={location}
            isLiveGps={isLiveGps}
            onRequestGps={requestGpsLocation}
          />
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6">
          <Suspense fallback={<p className="py-24 text-center text-slate-300">Opening the sky</p>}>
          {activeTab === 'dashboard' && (
            <SolarDashboard
              location={location}
              currentDate={currentDate}
              setCurrentDate={setCurrentDate}
              isLive={isLive}
              setIsLive={setIsLive}
              selectedBody={selectedBody}
              onSelectBody={setSelectedBody}
              onFindInSky={findInSky}
              onOpen3D={(id) => {
                setSelectedBody(id);
                setActiveTab('sky3d');
              }}
            />
          )}
          {activeTab === 'sky3d' && (
            <ThreeSkyExplorer
              location={location}
              currentDate={currentDate}
              setCurrentDate={setCurrentDate}
              isLive={isLive}
              setIsLive={setIsLive}
              selectedBody={selectedBody}
              onSelectBody={setSelectedBody}
            />
          )}
          {activeTab === 'ar' && (
            <ARSkyView
              location={location}
              currentDate={currentDate}
              serverOnline={serverHealth.online}
              setCurrentDate={setCurrentDate}
              isLive={isLive}
              setIsLive={setIsLive}
              orientation={orientation}
              needsOrientationPermission={needsPermission}
              onRequestOrientationPermission={requestPermission}
              calibration={calibration}
              onOpenCalibration={() => setIsCalibrationOpen(true)}
              manualYaw={manualYaw}
              manualPitch={manualPitch}
              manualRoll={manualRoll}
              selectedBody={selectedBody}
              onSelectBody={setSelectedBody}
              onRequestGps={requestGpsLocation}
              gpsLoading={gpsLoading}
              onNavigateTo3DExplorer={(id) => {
                setSelectedBody(id);
                setActiveTab('sky3d');
              }}
              onCaptureToCvLab={(file) => {
                setCapturedArFile(file);
                setActiveTab('cvlab');
              }}
            />
          )}
          {activeTab === 'cvlab' && (
            <CVLab
              initialFile={capturedArFile}
              onConsumeInitialFile={() => setCapturedArFile(null)}
            />
          )}
          </Suspense>
        </main>
      )}

      <CalibrationDrawer
        isOpen={isCalibrationOpen}
        onClose={() => setIsCalibrationOpen(false)}
        calibration={calibration}
        setCalibration={setCalibration}
        location={location}
        setLocation={handleManualLocation}
        onRequestGps={requestGpsLocation}
        gpsLoading={gpsLoading}
        manualYaw={manualYaw}
        setManualYaw={setManualYaw}
        manualPitch={manualPitch}
        setManualPitch={setManualPitch}
        manualRoll={manualRoll}
        setManualRoll={setManualRoll}
      />

      {missionsOpen && (
        <MissionHub onClose={() => setMissionsOpen(false)} onNavigate={setActiveTab} onFindInSky={findInSky} />
      )}

      {activeTab !== 'welcome' && (
        <footer className="border-t border-orbit-border px-4 pt-4 pb-28 md:pb-4 text-sm text-slate-400">
          <details className="max-w-7xl mx-auto">
            <summary className="cursor-pointer min-h-[2.25rem] flex items-center">Where our pictures and data come from</summary>
            <ul className="mt-2 space-y-1 max-w-3xl">
              <li>Planet positions: the Astronomy Engine library, checked against NASA JPL’s DE421 planet tables.</li>
              <li>Star positions: the European Space Agency’s Hipparcos catalogue.</li>
              <li>Planet surface maps: Solar System Scope, CC BY 4.0. They are based on NASA images, with some colours made up or made stronger.</li>
              <li>Photos: NASA, with the full credit under each one.</li>
              <li>Constellation drawings: Johan Meuris for Stellarium, Free Art License.</li>
              <li>This is an independent project. It is not made or endorsed by NASA, ISRO or ESA.</li>
            </ul>
          </details>
        </footer>
      )}

      {/* Mobile Bottom Navigation Dock (shown on dashboard, 3D, AR, and CV lab) */}
      {activeTab !== 'welcome' && (
        <MobileBottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
      )}
    </div>
  );
}
