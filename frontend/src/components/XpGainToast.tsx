import { X } from 'lucide-react';
import { useMissionProgressContext } from '../hooks/useMissionProgress';

export function XpGainToast() {
  const { lastXpGain, clearLastXpGain } = useMissionProgressContext();

  if (!lastXpGain) return null;

  return (
    <div role="status" className="fixed top-20 inset-x-3 z-[100] flex justify-center pointer-events-none">
      <div className="pointer-events-auto rounded-lg border border-slate-600 bg-[#0a101b] shadow-2xl pl-4 pr-1.5 py-1.5 flex items-center gap-3 text-sm">
        <span className="text-white">{lastXpGain.reason}</span>
        <span className="font-semibold text-orbit-primary whitespace-nowrap">+{lastXpGain.amount} XP</span>
        <button type="button" onClick={clearLastXpGain} aria-label="Hide" className="w-9 h-9 grid place-items-center text-slate-400 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
