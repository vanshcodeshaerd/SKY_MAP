/**
 * Mission catalog for SkyGazer AR gamification (Steps 1–8 roadmap).
 */

import type { BadgeDefinition, MissionDefinition, RankDefinition } from '../types/missions';

export const MISSION_STORAGE_KEY = 'skygazer_missions_v1';

export const RANKS: RankDefinition[] = [
  { id: 'cadet', title: 'Cadet', minCompletedMissions: 0 },
  { id: 'navigator', title: 'Navigator', minCompletedMissions: 2 },
  { id: 'observer', title: 'Observer', minCompletedMissions: 4 },
  { id: 'mission_specialist', title: 'Mission Specialist', minCompletedMissions: 5 },
  { id: 'skygazer_pro', title: 'SkyGazer Pro', minCompletedMissions: 6 },
];

export const BADGES: BadgeDefinition[] = [
  {
    id: 'badge_cadet',
    title: 'Cadet Badge',
    description: 'Completed observatory setup and read live Sun coordinates.',
    emoji: '🎖️',
  },
  {
    id: 'badge_agreement',
    title: 'Agreement Achieved',
    description: 'Checked the sky maths against NASA’s planet tables.',
    emoji: '🎯',
  },
  {
    id: 'badge_ar_navigator',
    title: 'AR Navigator',
    description: 'Safely locked a sky target in AR view.',
    emoji: '📡',
  },
  {
    id: 'badge_orbit_master',
    title: 'Orbit Master',
    description: 'Explored the whole sky in 3D.',
    emoji: '🪐',
  },
  {
    id: 'badge_lab_detective',
    title: 'Lab Detective',
    description: 'Taught a computer to find light in a photo.',
    emoji: '🔬',
  },
  {
    id: 'badge_collector',
    title: 'Planet Collector',
    description: 'Found several worlds with the sky scanner.',
    emoji: '🌌',
  },
  {
    id: 'badge_helios_seeker',
    title: 'Helios Seeker',
    description: 'Aligned with the Sun safely in AR during daylight.',
    emoji: '☀️',
  },
  {
    id: 'badge_lunar_observer',
    title: 'Lunar Observer',
    description: 'Spotted the Moon across three different phase types.',
    emoji: '🌙',
  },
  {
    id: 'badge_lord_of_rings',
    title: 'Lord of the Rings',
    description: 'Locked onto Saturn in AR.',
    emoji: '🪐',
  },
  {
    id: 'badge_red_planet',
    title: 'Red Planet Rover',
    description: 'Locked onto Mars in AR.',
    emoji: '🔴',
  },
];

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'cadet_setup',
    title: 'Mission 1: Set up your observatory',
    subtitle: 'Tell the app where you are, then watch the Sun move.',
    steps: [
      { id: 'location', label: 'Set your location' },
      { id: 'dashboard', label: 'Open the Dashboard' },
      { id: 'live_sun', label: 'Watch the live sky for 3 seconds' },
    ],
    rewardBadgeId: 'badge_cadet',
    requires: [],
    suggestedTab: 'dashboard',
  },
  {
    id: 'math_agreement',
    title: 'Mission 2: Check the maths',
    subtitle: 'Good scientists check their work. Compare our answer with NASA’s planet tables.',
    steps: [
      { id: 'compare_on', label: 'Open “How accurate is this?” on the Dashboard and compare' },
      { id: 'within_threshold', label: 'See the two answers agree to within a tenth of a degree' },
    ],
    rewardBadgeId: 'badge_agreement',
    requires: ['cadet_setup'],
    suggestedTab: 'dashboard',
  },
  {
    id: 'sky_scanner',
    title: 'Mission 3: Scan the sky',
    subtitle: 'Find a real world with your phone. Never look straight at the Sun.',
    steps: [
      { id: 'ar_lock', label: 'Hold the ring on a world that is above the horizon' },
    ],
    rewardBadgeId: 'badge_ar_navigator',
    requires: ['cadet_setup'],
    suggestedTab: 'ar',
  },
  {
    id: 'orbit_master',
    title: 'Mission 4: Step outside the sky',
    subtitle: 'See the whole sky from the outside, in 3D.',
    steps: [
      { id: 'visit_3d', label: 'Open the 3D Explorer' },
    ],
    rewardBadgeId: 'badge_orbit_master',
    requires: ['cadet_setup'],
    suggestedTab: 'sky3d',
  },
  {
    id: 'lab_detective',
    title: 'Mission 5: Photo detective',
    subtitle: 'Teach a computer to find light in a photo.',
    steps: [
      { id: 'cv_process', label: 'Search one photo in the CV Lab' },
    ],
    rewardBadgeId: 'badge_lab_detective',
    requires: ['cadet_setup'],
    suggestedTab: 'cvlab',
  },
  {
    id: 'planet_collector',
    title: 'Mission 6: Planet collector',
    subtitle: 'Find three different worlds with the scanner.',
    steps: [
      { id: 'discover_three', label: 'Find 3 different worlds' },
    ],
    rewardBadgeId: 'badge_collector',
    requires: ['sky_scanner'],
    suggestedTab: 'ar',
  },
];

export function getMissionById(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return BADGES.find((b) => b.id === id);
}
