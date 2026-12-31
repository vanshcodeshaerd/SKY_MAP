import { useMemo } from 'react';
import { CelestialBodyId, CelestialCoordinates, GeodeticLocation } from '../types/astronomy';
import {
  getClosestPlanetaryConjunctions,
  getMoonPhaseSnapshot,
  getUpcomingEclipses,
} from '../services/skyHighlights';

interface CelestialEventsCardProps {
  location: GeodeticLocation;
  currentDate: Date;
  allPositions: Record<CelestialBodyId, CelestialCoordinates>;
  onSelectBody?: (body: CelestialBodyId) => void;
}

function formatShortDate(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function CelestialEventsCard({
  location,
  currentDate,
  allPositions,
  onSelectBody,
}: CelestialEventsCardProps) {
  const moon = useMemo(() => getMoonPhaseSnapshot(currentDate), [currentDate]);

  // Day-level key so eclipse search doesn't re-run every second in Live mode
  const dayKey = `${currentDate.getUTCFullYear()}-${currentDate.getUTCMonth()}-${currentDate.getUTCDate()}`;
  const eclipses = useMemo(() => getUpcomingEclipses(currentDate), [dayKey]);

  const conjunctions = useMemo(
    () => getClosestPlanetaryConjunctions(allPositions, location, 3),
    [allPositions, location]
  );

  return (
    <section>
      <h2 className="text-xl font-semibold text-white">Worth staying up for</h2>
      <div className="grid md:grid-cols-3 gap-x-8 gap-y-6 mt-3">
        <div>
          <h3 className="font-semibold text-white">Tonight’s Moon</h3>
          <p className="text-slate-300">{moon.phaseName}, {Math.round(moon.illuminationPct)}% lit</p>
          <p className="text-sm text-slate-400 mt-1">Next full moon {formatShortDate(moon.nextFullMoon)}. Next new moon {formatShortDate(moon.nextNewMoon)}.</p>
        </div>
        <div>
          <h3 className="font-semibold text-white">Next eclipses</h3>
          <p className="text-slate-300">Moon: {formatShortDate(eclipses.lunarPeak)}, {eclipses.lunarKind}</p>
          <p className="text-slate-300">Sun: {formatShortDate(eclipses.solarPeak)}, {eclipses.solarKind}</p>
          <p className="text-sm text-slate-400 mt-1">Each one can be seen from only part of the world.</p>
        </div>
        <div>
          <h3 className="font-semibold text-white">Closest together in the sky</h3>
          <ul>
            {conjunctions.map((pair) => (
              <li key={`${pair.bodyA}-${pair.bodyB}`} className="text-slate-300">
                <button type="button" onClick={() => onSelectBody?.(pair.bodyA)} className="underline underline-offset-4 decoration-slate-600 hover:text-white">{pair.bodyA}</button>
                {' and '}
                <button type="button" onClick={() => onSelectBody?.(pair.bodyB)} className="underline underline-offset-4 decoration-slate-600 hover:text-white">{pair.bodyB}</button>
                {`, ${pair.separationDeg.toFixed(0)}° apart`}
              </li>
            ))}
          </ul>
          <p className="text-sm text-slate-400 mt-1">Your fist at arm’s length covers about 10°.</p>
        </div>
      </div>
    </section>
  );
}
