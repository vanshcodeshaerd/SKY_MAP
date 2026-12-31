/** Missions, daily goals and everything collected so far. Opens over any page. */
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { CelestialBodyId } from '../types/astronomy';
import type { MissionNavTab } from '../types/missions';
import { MissionProgressStrip } from './MissionProgressStrip';
import { SafetyQuizCard } from './SafetyQuizCard';
import { DailyChallengeCard } from './DailyChallengeCard';
import { DailyQuestsCard } from './DailyQuestsCard';
import { MissionControlPanel } from './MissionControlPanel';
import { CollectionBook } from './CollectionBook';

interface MissionHubProps {
  onClose: () => void;
  onNavigate: (tab: MissionNavTab) => void;
  onFindInSky: (bodyId: CelestialBodyId) => void;
}

export function MissionHub({ onClose, onNavigate, onFindInSky }: MissionHubProps) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  const go = (tab: MissionNavTab) => {
    onClose();
    onNavigate(tab);
  };
  const find = (id: CelestialBodyId) => {
    onClose();
    onFindInSky(id);
  };

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button type="button" tabIndex={-1} className="absolute inset-0 bg-black/70 cursor-default" aria-label="Close missions" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Missions" className="mission-hub relative w-full max-w-lg h-full bg-[#0a0f1a] sm:border-l border-slate-700 overflow-y-auto overscroll-contain outline-none">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#0a0f1a] pl-5 pr-3 py-3 border-b border-slate-800">
          <h2 className="text-xl font-semibold text-white">Missions</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="ar-icon-button"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-5 py-5 space-y-8">
          <MissionProgressStrip />
          <DailyChallengeCard onStartChallenge={find} />
          <SafetyQuizCard />
          <MissionControlPanel onNavigate={go} />
          <DailyQuestsCard onStartQuestAr={find} onOpenDashboard={() => go('dashboard')} />
          <CollectionBook />
        </div>
      </div>
    </div>
  );
}
