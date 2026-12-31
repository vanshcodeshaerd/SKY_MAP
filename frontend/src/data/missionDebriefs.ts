import type { MissionId } from '../types/missions';

/** Short “what you learned” copy shown after each mission (CGIP learning goals). */
export const MISSION_DEBRIEFS: Record<MissionId, string> = {
  cadet_setup:
    'Your place on Earth and the time are enough to work out where every planet is. People in another city see them in a different spot.',
  math_agreement:
    'Two different methods gave almost the same answer. That is how scientists learn to trust a result.',
  sky_scanner:
    'Your phone used its compass and tilt sensors to work out which part of the sky it was pointing at.',
  orbit_master:
    'The Sun seems to cross the sky because Earth is spinning. The curved line shows its path for one whole day.',
  lab_detective:
    'A computer sees a photo as numbers, and big numbers are bright. It can be fooled, so scientists always check with a second method.',
  planet_collector:
    'You found three worlds. All of them stay close to one line across the sky, because the planets orbit in nearly the same flat plane.',
};

export function getMissionDebrief(missionId: MissionId): string {
  return MISSION_DEBRIEFS[missionId];
}
