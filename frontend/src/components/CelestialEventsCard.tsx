import { useMemo } from 'react';
import { Moon, Eclipse, Sparkles } from 'lucide-react';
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
    <div className="bg-orbit-card border border-orbit-border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-orbit-border pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-orbit-foreground">
            Moon Phase, Eclipses & Planetary Conjunctions
          </h3>
        </div>
        <span className="text-[11px] font-mono text-orbit-muted-foreground">Live Ephemeris</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Moon Phase */}
        <div className="bg-orbit-background border border-orbit-border rounded-md p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-orbit-muted-foreground flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-amber-300" />
              Lunar Phase
            </span>
            <span className="text-xs font-mono text-amber-300 font-semibold">
              {moon.illuminationPct.toFixed(1)}% lit
            </span>
          </div>
          <div className="text-base font-semibold text-orbit-foreground">{moon.phaseName}</div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, moon.illuminationPct))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-orbit-muted-foreground pt-1">
            <span>Full: {formatShortDate(moon.nextFullMoon)}</span>
            <span>New: {formatShortDate(moon.nextNewMoon)}</span>
          </div>
        </div>

        {/* Upcoming Eclipses */}
        <div className="bg-orbit-background border border-orbit-border rounded-md p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-orbit-muted-foreground">
            <Eclipse className="w-3.5 h-3.5 text-sky-400" />
            Upcoming Eclipses
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Lunar ({eclipses.lunarKind})</span>
              <span className="font-mono text-sky-300">{formatShortDate(eclipses.lunarPeak)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Solar ({eclipses.solarKind})</span>
              <span className="font-mono text-amber-300">{formatShortDate(eclipses.solarPeak)}</span>
            </div>
          </div>
          <p className="text-[11px] text-orbit-muted-foreground pt-0.5">
            Next global eclipse events computed from {formatShortDate(currentDate)}.
          </p>
        </div>

        {/* Closest Planetary Conjunctions */}
        <div className="bg-orbit-background border border-orbit-border rounded-md p-3 space-y-2">
          <div className="text-xs font-medium text-orbit-muted-foreground">
            Closest Sky Pairings (Angular Separation)
          </div>
          <div className="space-y-1.5">
            {conjunctions.map((pair) => (
              <div
                key={`${pair.bodyA}-${pair.bodyB}`}
                className="flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectBody?.(pair.bodyA)}
                    className="font-medium text-slate-200 hover:text-amber-300 transition"
                  >
                    {pair.bodyA}
                  </button>
                  <span className="text-slate-500">×</span>
                  <button
                    type="button"
                    onClick={() => onSelectBody?.(pair.bodyB)}
                    className="font-medium text-slate-200 hover:text-amber-300 transition"
                  >
                    {pair.bodyB}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 font-mono">
                  {pair.isCloseConjunction && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                      Conjunction
                    </span>
                  )}
                  <span className="text-amber-300 tabular-nums">
                    {pair.separationDeg.toFixed(1)}°
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
