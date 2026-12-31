/** Every page that is fetched only when needed, and a way to fetch it a little early. */
import { lazy } from 'react';

const load = {
  dashboard: () => import('./features/dashboard/SolarDashboard'),
  sky3d: () => import('./features/sky-explorer/ThreeSkyExplorer'),
  ar: () => import('./features/ar-view/ARSkyView'),
  cvlab: () => import('./features/cv-lab/CVLab'),
  missions: () => import('./components/MissionHub'),
  nav: () => import('./components/MobileBottomNav'),
};

export const SolarDashboard = lazy(() => load.dashboard().then((m) => ({ default: m.SolarDashboard })));
export const ThreeSkyExplorer = lazy(() => load.sky3d().then((m) => ({ default: m.ThreeSkyExplorer })));
export const ARSkyView = lazy(() => load.ar().then((m) => ({ default: m.ARSkyView })));
export const CVLab = lazy(() => load.cvlab().then((m) => ({ default: m.CVLab })));
export const MissionHub = lazy(() => load.missions().then((m) => ({ default: m.MissionHub })));
export const MobileBottomNav = lazy(() => load.nav().then((m) => ({ default: m.MobileBottomNav })));

/** Once the first page is up and quiet, fetch the others one by one so they open at once. */
export async function fetchPagesAhead() {
  const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (link?.saveData || /2g/.test(link?.effectiveType ?? '')) return;
  for (const page of ['ar', 'nav', 'dashboard', 'missions', 'sky3d', 'cvlab'] as const) {
    try { await load[page](); } catch { return; }
  }
}
