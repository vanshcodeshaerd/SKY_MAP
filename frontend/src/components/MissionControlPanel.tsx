import { CheckCircle2, Circle, Download, Lock } from 'lucide-react';
import { BADGES, MISSIONS, getBadgeById, getMissionById } from '../data/missions';
import { useMissionProgressContext } from '../hooks/useMissionProgress';
import { isMissionComplete, isMissionUnlocked } from '../services/missionEngine';
import type { MissionNavTab } from '../types/missions';

interface MissionControlPanelProps {
  onNavigate: (tab: MissionNavTab) => void;
}

export function MissionControlPanel({ onNavigate }: MissionControlPanelProps) {
  const { progress, evaluations, nextMissionId, exportProgressCsv } = useMissionProgressContext();

  return (
    <section>
      <h3 className="text-lg font-semibold text-white">Your missions</h3>
      <ol className="mt-2 space-y-2">
        {MISSIONS.map((mission) => {
          const evaluation = evaluations.find((e) => e.missionId === mission.id);
          const complete = isMissionComplete(progress, mission.id);
          const unlocked = isMissionUnlocked(progress, mission.id);
          const next = nextMissionId === mission.id;
          return (
            <li key={mission.id}>
              <details open={next} className={`rounded-lg ${next ? 'bg-slate-800/70' : ''}`}>
                <summary className="cursor-pointer list-none flex items-center gap-3 px-3 min-h-[3rem] rounded-lg hover:bg-slate-800/70">
                  {complete ? <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" /> : unlocked ? <Circle className="w-5 h-5 text-orbit-primary shrink-0" /> : <Lock className="w-5 h-5 text-slate-500 shrink-0" />}
                  <span className={`font-medium ${unlocked || complete ? 'text-white' : 'text-slate-400'}`}>{mission.title}</span>
                </summary>
                <div className="pl-11 pr-3 pb-3">
                  <p className="text-sm text-slate-300">{mission.subtitle}</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {mission.steps.map((step) => {
                      const done = complete || (evaluation?.completedSteps.includes(step.id) ?? false);
                      return <li key={step.id} className={done ? 'text-emerald-300' : 'text-slate-200'}>{done ? 'Done: ' : 'To do: '}{step.label}</li>;
                    })}
                  </ul>
                  {unlocked && !complete && mission.suggestedTab && (
                    <button type="button" onClick={() => onNavigate(mission.suggestedTab!)} className={`mt-3 ${next ? 'ar-button-main' : 'ar-button'}`}>Start this mission</button>
                  )}
                  {!unlocked && !complete && (
                    <p className="mt-2 text-sm text-slate-400">Finish “{mission.requires.map((id) => getMissionById(id)?.title ?? id).join('” and “')}” first.</p>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      {progress.earnedBadgeIds.length > 0 && (
        <div className="mt-6">
          <h3 className="text-lg font-semibold text-white">Badges</h3>
          <p className="text-sm text-slate-400">{progress.earnedBadgeIds.length} of {BADGES.length} earned</p>
          <dl className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {progress.earnedBadgeIds.map((id) => {
              const badge = getBadgeById(id);
              return badge && <div key={id}><dt className="font-medium text-white">{badge.title}</dt><dd className="text-slate-400">{badge.description}</dd></div>;
            })}
          </dl>
        </div>
      )}

      <div className="mt-6 text-sm">
        <h3 className="text-lg font-semibold text-white">For teachers</h3>
        <p className="text-slate-300 mt-1">Each learner can save their progress as a spreadsheet file and hand it in. There are no accounts, and progress stays on this device until they share the file.</p>
        <button type="button" onClick={exportProgressCsv} className="ar-button mt-3"><Download className="w-4 h-4" />Save progress file</button>
      </div>
    </section>
  );
}
