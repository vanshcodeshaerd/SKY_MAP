import { Component, type ReactNode } from 'react';

const PAGES = {
  dashboard: { world: 'sun', text: 'Working out what is in your sky' },
  sky3d: { world: 'saturn', text: 'Placing the stars and planets' },
  ar: { world: 'moon', text: 'Getting the sky scanner ready' },
  cvlab: { world: 'jupiter', text: 'Setting up the photo lab' },
} as const;
export type LoadingPage = keyof typeof PAGES;

/** A small planet with a moon going round it. The styles live in index.html, so they work before the app does. */
export function OrbitLoader({ world, children }: { world: string; children?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-6 text-center font-semibold text-white">
      <span className="orbit-loader" aria-hidden><img src={`/worlds/${world}.webp`} alt="" /><i /></span>
      {children}
    </div>
  );
}

export function PageLoading({ page }: { page: LoadingPage }) {
  return (
    <div className="page-loading min-h-[70dvh] grid place-items-center">
      <OrbitLoader world={PAGES[page].world}><p>{PAGES[page].text}</p></OrbitLoader>
    </div>
  );
}

/** If a page cannot be fetched (no signal, or a new version just went live) offer a way on instead of a blank screen. */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="min-h-[70dvh] grid place-content-center justify-items-center gap-4 text-center px-6">
        <h1 className="text-2xl font-semibold text-white">This page did not open</h1>
        <p className="max-w-sm text-slate-300">Check your internet connection, then load the page again. Your progress is saved.</p>
        <button type="button" onClick={() => window.location.reload()} className="ar-button-main">Load again</button>
      </div>
    );
  }
}
