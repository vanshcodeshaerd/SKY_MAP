import { CheckCircle2, Circle } from 'lucide-react';
import { useMissionProgressContext } from '../hooks/useMissionProgress';
import type { CelestialBodyId } from '../types/astronomy';

interface DailyQuestsCardProps {
  onStartQuestAr: (bodyId: CelestialBodyId) => void;
  onOpenDashboard: () => void;
}

export function DailyQuestsCard({ onStartQuestAr, onOpenDashboard }: DailyQuestsCardProps) {
  const { dailyQuests, isDailyQuestComplete } = useMissionProgressContext();
  if (dailyQuests.length === 0) return null;

  return (
    <section>
      <h3 className="text-lg font-semibold text-white">Extra goals for today</h3>
      <ul className="divide-y divide-slate-800">
        {dailyQuests.map((quest) => {
          const done = isDailyQuestComplete(quest.id);
          return (
            <li key={quest.id} className="flex items-center gap-3 py-3">
              {done ? <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" /> : <Circle className="w-5 h-5 text-slate-500 shrink-0" />}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white">{quest.title}</p>
                <p className="text-sm text-slate-400">{quest.description} Worth {quest.xpReward} points.</p>
              </div>
              {!done && (
                <button type="button" className="ar-button shrink-0" onClick={() => (quest.bodyId && quest.kind === 'align_hold' ? onStartQuestAr(quest.bodyId) : onOpenDashboard())}>Go</button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
