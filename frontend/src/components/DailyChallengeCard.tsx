import { CheckCircle2, ScanLine } from 'lucide-react';
import { useMissionProgressContext } from '../hooks/useMissionProgress';
import type { CelestialBodyId } from '../types/astronomy';
import { getPlanetThumbnail } from '../services/planetPictures';

interface DailyChallengeCardProps {
  onStartChallenge: (bodyId: CelestialBodyId) => void;
}

export function DailyChallengeCard({ onStartChallenge }: DailyChallengeCardProps) {
  const { dailyChallenge, isDailyChallengeDoneToday } = useMissionProgressContext();
  if (!dailyChallenge) return null;
  const { bodyId, bodyName, hint, isAboveHorizon } = dailyChallenge;

  return (
    <section className="flex gap-4 items-center rounded-lg bg-slate-800/70 p-4">
      <img src={getPlanetThumbnail(bodyId)} alt="" className="w-20 h-20 object-contain shrink-0" />
      <div className="min-w-0">
        <h3 className="text-lg font-semibold text-white leading-tight">Today: find {bodyId === 'Sun' || bodyId === 'Moon' ? 'the ' : ''}{bodyName}</h3>
        <p className="text-sm text-slate-300 mt-0.5">
          {hint}
          {!isAboveHorizon && ' You can still follow the arrow to see where it is hiding.'}
        </p>
        {isDailyChallengeDoneToday ? (
          <p className="mt-2 flex items-center gap-2 font-medium text-emerald-300"><CheckCircle2 className="w-5 h-5" />Found today</p>
        ) : (
          <button type="button" onClick={() => onStartChallenge(bodyId)} className="ar-button-main mt-3"><ScanLine className="w-4 h-4" />Start scanning</button>
        )}
      </div>
    </section>
  );
}
