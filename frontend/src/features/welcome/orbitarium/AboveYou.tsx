/** The first thing people read: which worlds are over their heads at this moment. */
import { useEffect, useMemo, useState } from 'react';
import { MapPin, Rocket, Telescope } from 'lucide-react';
import { CELESTIAL_BODIES, CELESTIAL_BODY_LIST, type CelestialBodyId, type GeodeticLocation } from '../../../types/astronomy';
import { getAllCelestialPositions } from '../../../services/astronomyEngine';
import { getPlanetThumbnail } from '../../../services/planetTextures';
import { clock, directionWord, heightWord, nextTimes, seeing } from '../../../services/skyWords';

interface Props {
  location: GeodeticLocation;
  isLiveGps: boolean;
  onRequestGps: () => void;
  onScan: () => void;
  onObservatory: () => void;
  onMissions: () => void;
  onFind: (id: CelestialBodyId) => void;
}

const theName = (id: CelestialBodyId) => (id === 'Moon' ? 'the Moon' : CELESTIAL_BODIES[id].name);

export function AboveYou({ location, isLiveGps, onRequestGps, onScan, onObservatory, onMissions, onFind }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);

  const { shown, line } = useMemo(() => {
    const all = getAllCelestialPositions(location, now);
    const others = CELESTIAL_BODY_LIST.filter((b) => b.id !== 'Sun').map((b) => b.id);
    const up = others.filter((id) => all[id].altitudeDeg > 0);
    const easy = up.filter((id) => seeing(id, all) === 'now');
    const day = all.Sun.altitudeDeg > -3;
    const list = [...easy, ...up.filter((id) => !easy.includes(id))].slice(0, 3);
    const line = !list.length
      ? `Every planet is below the horizon. The next to rise is ${theName(others.map((id) => ({ id, at: nextTimes(id, location, now).rise })).filter((x) => x.at).sort((a, b) => +new Date(a.at!) - +new Date(b.at!))[0]?.id ?? 'Moon')}.`
      : easy.length
        ? `You can see ${easy.map(theName).join(', ').replace(/, ([^,]*)$/, ' and $1')} without a telescope, if the sky is clear.`
        : day
          ? `These worlds are up there, hidden by daylight. The Sun sets at ${clock(nextTimes('Sun', location, now).set)}.`
          : 'These worlds are up, but you need a telescope to see them.';
    return { line, shown: list.map((id) => ({ id, where: `${directionWord(all[id].azimuthDeg)}, ${heightWord(all[id].altitudeDeg)}` })) };
  }, [location.latitude, location.longitude, now]);

  return (
    <>
      <h1 className="font-welcome-serif !font-extrabold leading-[0.92] !tracking-[-0.03em] text-balance text-[clamp(3rem,7.4vw,6.75rem)]">What is above you right now?</h1>
      <p className="mt-4 max-w-md text-[15px] sm:text-lg leading-relaxed text-slate-100">{line}</p>

      {shown.length > 0 && (
        <ul className="flex gap-5 sm:gap-8 mt-4 sm:mt-6">
          {shown.map(({ id, where }) => (
            <li key={id}>
              <button type="button" onClick={() => onFind(id)} aria-label={`Find ${theName(id)} in my sky. It is ${where}`} className="group text-left">
                <img src={getPlanetThumbnail(id)} alt="" className="w-14 h-14 sm:w-[4.5rem] sm:h-[4.5rem] object-contain transition-transform duration-300 group-hover:scale-110" />
                <span className="block font-semibold text-white mt-1.5 group-hover:text-orbit-primary">{CELESTIAL_BODIES[id].name}</span>
                <span className="block text-sm leading-snug text-slate-300 max-w-[7rem]">{where}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-7 sm:gap-9 mt-7 sm:mt-9 ml-2">
        <button type="button" onClick={onScan} className="scan-ring text-lg">Scan<br />the sky</button>
        <div className="flex flex-col">
          <button type="button" onClick={onObservatory} className="min-h-[44px] flex items-center gap-2.5 text-left font-semibold text-white hover:text-orbit-primary"><Telescope className="w-5 h-5 shrink-0 text-orbit-primary" />Enter Observatory</button>
          <button type="button" onClick={onMissions} className="min-h-[44px] flex items-center gap-2.5 font-semibold text-white hover:text-orbit-primary"><Rocket className="w-5 h-5 text-orbit-primary" />Missions</button>
          {!isLiveGps && <button type="button" onClick={onRequestGps} className="min-h-[44px] flex items-center gap-2.5 text-left text-sm text-slate-300 hover:text-white"><MapPin className="w-5 h-5 shrink-0" />Use my place, not {Math.abs(location.latitude).toFixed(0)}°{location.latitude >= 0 ? 'N' : 'S'} {Math.abs(location.longitude).toFixed(0)}°{location.longitude >= 0 ? 'E' : 'W'}</button>}
        </div>
      </div>
    </>
  );
}
