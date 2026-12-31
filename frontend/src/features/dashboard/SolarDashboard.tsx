import { useState, useEffect, useMemo } from 'react';
import { Compass, ScanLine } from 'lucide-react';
import {
  GeodeticLocation,
  SolarCoordinates,
  CelestialBodyId,
  CelestialCoordinates,
  CelestialEvents,
  CELESTIAL_BODIES,
  CELESTIAL_BODY_LIST,
} from '../../types/astronomy';
import {
  getAllCelestialPositions,
  getClientCelestialEvents,
} from '../../services/astronomyEngine';
import { fetchServerSolarPosition } from '../../services/api';
import { useMissionProgressContext } from '../../hooks/useMissionProgress';
import { CelestialBodySelector } from '../../components/CelestialBodySelector';
import { CelestialEventsCard } from '../../components/CelestialEventsCard';
import { getPlanetThumbnail } from '../../services/planetPictures';
import { clock, directionWord, distanceWords, heightWord, kmFor, lightTime, nextTimes, seeing, type NextTimes } from '../../services/skyWords';
import { worldById } from '../../data/worlds';
import { PlanetDiscoveryModal } from '../ar-view/PlanetDiscoveryModal';

interface SolarDashboardProps {
  location: GeodeticLocation;
  currentDate: Date;
  setCurrentDate: (d: Date) => void;
  isLive: boolean;
  setIsLive: (live: boolean) => void;
  selectedBody?: CelestialBodyId;
  onSelectBody?: (body: CelestialBodyId) => void;
  onFindInSky?: (body: CelestialBodyId) => void;
  onOpen3D?: (body: CelestialBodyId) => void;
}

export function SolarDashboard({
  location,
  currentDate,
  setCurrentDate,
  isLive,
  setIsLive,
  selectedBody = 'Sun',
  onSelectBody,
  onFindInSky,
  onOpen3D,
}: SolarDashboardProps) {
  // All 9 bodies real-time positions
  const allPositions = useMemo(() => {
    return getAllCelestialPositions(location, currentDate);
  }, [location, currentDate]);

  const activeMeta = CELESTIAL_BODIES[selectedBody] || CELESTIAL_BODIES.Sun;
  const coords: CelestialCoordinates = allPositions[selectedBody] || allPositions.Sun;

  // Active body rise, culmination, set
  const events: CelestialEvents = useMemo(() => {
    return getClientCelestialEvents(selectedBody, location, currentDate);
  }, [selectedBody, location, currentDate]);

  // Server comparison benchmark state
  const [compareServer, setCompareServer] = useState<boolean>(false);
  const [serverCoords, setServerCoords] = useState<SolarCoordinates | null>(null);
  const [serverLoading, setServerLoading] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [compareAttempt, setCompareAttempt] = useState(0);
  const { setServerCompareState } = useMissionProgressContext();

  useEffect(() => {
    if (!compareServer) return;

    let cancelled = false;
    setServerLoading(true);
    setServerError(null);
    setServerCoords(null);

    // Freeze the timestamp — live clock ticks every 1s and must not restart the request.
    const at = currentDate.toISOString();

    fetchServerSolarPosition(
      location.latitude,
      location.longitude,
      location.elevationM,
      at,
      selectedBody.toLowerCase()
    )
      .then((res) => {
        if (!cancelled) {
          setServerCoords(res);
          setServerError(null);
          setServerLoading(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setServerError(err instanceof Error ? err.message : 'Backend server currently offline.');
        setServerLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- live currentDate would cancel the fetch every second
  }, [compareServer, location.latitude, location.longitude, location.elevationM, selectedBody, compareAttempt]);

  useEffect(() => {
    if (!compareServer) {
      setServerCompareState(false, null);
      return;
    }
    if (serverCoords) {
      const deltaDeg = Math.hypot(
        coords.azimuthDeg - serverCoords.azimuthDeg,
        coords.altitudeDeg - serverCoords.altitudeDeg
      );
      setServerCompareState(true, deltaDeg);
    } else {
      setServerCompareState(true, null);
    }
  }, [
    compareServer,
    serverCoords,
    coords.azimuthDeg,
    coords.altitudeDeg,
    setServerCompareState,
  ]);

  // Rise and set times move slowly, so working them out once every ten minutes is plenty
  const timeKey = Math.floor(currentDate.getTime() / 600000);
  const times = useMemo(
    () => Object.fromEntries(CELESTIAL_BODY_LIST.map((b) => [b.id, nextTimes(b.id, location, currentDate)])) as Record<CelestialBodyId, NextTimes>,
    [timeKey, location.latitude, location.longitude]
  );
  const [meeting, setMeeting] = useState(false);

  const say = (id: CelestialBodyId) => {
    const c = allPositions[id];
    const where = `${directionWord(c.azimuthDeg)}, ${heightWord(c.altitudeDeg)}`;
    switch (seeing(id, allPositions)) {
      case 'down': return times[id].rise ? `Rises at ${clock(times[id].rise)}` : 'Does not rise today';
      case 'daylight': return `Up in the ${where}, but the sky is too bright to see it`;
      case 'help': return `In the ${where}. You need a telescope`;
      default: return id === 'Sun' ? `Up in the ${where}. Never look straight at it` : `Look ${where}`;
    }
  };
  const order = { now: 0, help: 1, daylight: 2, down: 3 };
  const list = [...CELESTIAL_BODY_LIST].sort((x, y) => order[seeing(x.id, allPositions)] - order[seeing(y.id, allPositions)]);
  const easy = list.filter((b) => b.id !== 'Sun' && seeing(b.id, allPositions) === 'now');
  const name = selectedBody === 'Sun' || selectedBody === 'Moon' ? `The ${activeMeta.name}` : activeMeta.name;
  const gapDeg = serverCoords ? Math.hypot(coords.azimuthDeg - serverCoords.azimuthDeg, coords.altitudeDeg - serverCoords.altitudeDeg) : null;

  return (
    <div className="space-y-8 pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="skymap-page-title text-3xl sm:text-4xl">{isLive ? 'Your sky right now' : 'Your sky at another time'}</h1>
          <p className="mt-1 text-slate-300">
            {easy.length === 0
              ? 'No planets are easy to see at the moment. Try a later time.'
              : `You could see ${easy.map((b) => (b.id === 'Moon' ? 'the Moon' : b.name)).join(', ').replace(/, ([^,]*)$/, ' and $1')} without a telescope, if the sky is clear.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={new Date(currentDate.getTime() - currentDate.getTimezoneOffset() * 60000).toISOString().slice(0, 16)}
            onChange={(e) => {
              const d = new Date(e.target.value);
              if (isNaN(d.getTime())) return;
              setIsLive(false);
              setCurrentDate(d);
            }}
            className="h-11 bg-slate-900 border border-slate-600 rounded-lg px-3 text-white [color-scheme:dark]"
            aria-label="Show the sky at this date and time"
          />
          {!isLive && <button type="button" onClick={() => { setCurrentDate(new Date()); setIsLive(true); }} className="ar-button-main">Back to now</button>}
        </div>
      </header>

      <CelestialBodySelector selectedBody={selectedBody} onSelectBody={(body) => onSelectBody?.(body)} allPositions={allPositions} />

      <section className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 md:gap-10 items-center">
        <button type="button" onClick={() => setMeeting(true)} aria-label={`Meet ${name}`} className="mx-auto block">
          <img key={selectedBody} src={getPlanetThumbnail(selectedBody)} alt="" className="w-64 h-64 md:w-80 md:h-80 object-contain animate-fade-in" />
        </button>
        <div>
          <h2 className="skymap-page-title text-4xl">{name}</h2>
          <p className="text-lg text-white mt-1">{say(selectedBody)}.</p>
          <p className="mt-3 text-slate-300 max-w-xl leading-relaxed">{worldById(selectedBody.toLowerCase())?.about.explorer}</p>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 mt-5 max-w-xl">
            <div><dt className="text-sm text-slate-400">Next rises</dt><dd className="font-medium text-white">{clock(times[selectedBody].rise)}</dd></div>
            <div><dt className="text-sm text-slate-400">Next sets</dt><dd className="font-medium text-white">{clock(times[selectedBody].set)}</dd></div>
            <div><dt className="text-sm text-slate-400">Highest</dt><dd className="font-medium text-white">{clock(events.culminationUtc)}</dd></div>
            <div><dt className="text-sm text-slate-400">Distance now</dt><dd className="font-medium text-white">{distanceWords(kmFor(coords))}</dd></div>
            <div><dt className="text-sm text-slate-400">Its light takes</dt><dd className="font-medium text-white">{lightTime(kmFor(coords))}</dd></div>
            {coords.phaseFraction !== undefined && selectedBody !== 'Sun' && (
              <div><dt className="text-sm text-slate-400">Lit by the Sun</dt><dd className="font-medium text-white">{Math.round(coords.phaseFraction * 100)}%{coords.phaseName ? `, ${coords.phaseName.toLowerCase()}` : ''}</dd></div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2 mt-6">
            <button type="button" onClick={() => onFindInSky?.(selectedBody)} className="ar-button-main"><ScanLine className="w-5 h-5" />Find it in the sky</button>
            <button type="button" onClick={() => setMeeting(true)} className="ar-button">Facts, missions and quiz</button>
            <button type="button" onClick={() => onOpen3D?.(selectedBody)} className="ar-button"><Compass className="w-4 h-4" />See its path in 3D</button>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Everything in your sky</h2>
        <ul className="mt-2 grid md:grid-cols-2 md:gap-x-10">
          {list.map((b) => (
            <li key={b.id} className="border-b border-slate-800">
              <button type="button" onClick={() => onSelectBody?.(b.id)} aria-pressed={selectedBody === b.id} className="w-full flex items-center gap-4 py-2.5 text-left hover:bg-slate-800/50">
                <img src={getPlanetThumbnail(b.id)} alt="" className={`w-11 h-11 object-contain ${allPositions[b.id].isAboveHorizon ? '' : 'opacity-40'}`} />
                <span>
                  <span className="block font-medium text-white">{b.name}</span>
                  <span className="block text-sm text-slate-300">{say(b.id)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <CelestialEventsCard location={location} currentDate={currentDate} allPositions={allPositions} onSelectBody={onSelectBody} />

      <details className="border-t border-slate-800 pt-3">
        <summary className="cursor-pointer min-h-[2.75rem] flex items-center text-lg font-semibold text-white">How accurate is this?</summary>
        <div className="max-w-2xl text-slate-300 space-y-3 pb-2">
          <p>
            Your device works out where each world is from its orbit. Our server does the same sum in a different way, using planet tables from NASA’s Jet Propulsion Laboratory. If two methods agree, we can trust the answer more.
          </p>
          {!compareServer ? (
            <button type="button" onClick={() => setCompareServer(true)} className="ar-button">Compare for {activeMeta.name}</button>
          ) : (
            <div role="status" className="space-y-3">
              {serverLoading && <p>Asking the server. If it has been asleep, this can take half a minute.</p>}
              {serverError && (
                <>
                  <p className="text-amber-200">The server did not answer. The rest of the app does not need it, so carry on and try again later.</p>
                  <button type="button" className="ar-button" onClick={() => { setServerLoading(true); setServerError(null); setCompareAttempt((n) => n + 1); }}>Try again</button>
                </>
              )}
              {serverCoords && gapDeg !== null && (
                <>
                  <p className="text-lg text-white">The two answers for {activeMeta.name} are {gapDeg < 0.01 ? 'less than 0.01' : gapDeg.toFixed(2)}° apart.</p>
                  <p>For comparison, the full Moon is about 0.5° wide.</p>
                  <table className="text-sm">
                    <thead className="text-slate-400 text-left"><tr><th className="font-normal pr-6 py-1" /><th className="font-normal pr-6">Compass direction</th><th className="font-normal">Height</th></tr></thead>
                    <tbody className="tabular-nums text-white">
                      <tr><th className="font-normal text-left pr-6 py-1">This device</th><td>{coords.azimuthDeg.toFixed(3)}°</td><td>{coords.altitudeDeg.toFixed(3)}°</td></tr>
                      <tr><th className="font-normal text-left pr-6 py-1">NASA JPL tables</th><td>{serverCoords.azimuthDeg.toFixed(3)}°</td><td>{serverCoords.altitudeDeg.toFixed(3)}°</td></tr>
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}
        </div>
      </details>

      {meeting && (
        <PlanetDiscoveryModal bodyId={selectedBody} coordinates={coords} onClose={() => setMeeting(false)} onNavigateTo3DExplorer={onOpen3D} closeLabel="Back to the Dashboard" />
      )}
    </div>
  );
}
