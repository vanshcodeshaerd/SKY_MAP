import { useMissionProgressContext } from '../hooks/useMissionProgress';

/** Rank, points and how far along the missions are. */
export function MissionProgressStrip() {
  const { rank, completedCount, totalMissions, progress, xpLevelProgress } = useMissionProgressContext();
  return (
    <section>
      <p className="text-2xl font-semibold text-white">{rank.title}</p>
      <p className="text-sm text-slate-300">
        {completedCount} of {totalMissions} missions done, {progress.stargazerXp} points
        {progress.dailyStreak > 1 && `, ${progress.dailyStreak} days in a row`}
      </p>
      <div className="flex gap-1 mt-3" role="img" aria-label={`${completedCount} of ${totalMissions} missions done`}>
        {Array.from({ length: totalMissions }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < completedCount ? 'bg-orbit-primary' : 'bg-slate-700'}`} />
        ))}
      </div>
      <p className="text-sm text-slate-400 mt-2">
        Points level: {xpLevelProgress.level.title}. Progress is saved only on this device.
      </p>
    </section>
  );
}
