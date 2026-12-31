import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Rocket, ScanLine, Telescope, X } from 'lucide-react';
import type { CelestialBodyId, GeodeticLocation } from '../../../types/astronomy';
import { OrbitLoader } from '../../../components/PageLoading';
import { AboveYou } from './AboveYou';
import type { OrbitariumInfo } from './planets';

const SpaceFlight = lazy(() => import('./SpaceFlight'));
const PlanetDiscoveryModal = lazy(() => import('../../ar-view/PlanetDiscoveryModal').then((m) => ({ default: m.PlanetDiscoveryModal })));

interface OrbitariumWelcomePageProps {
  onNavigate: (tab: 'dashboard' | 'sky3d' | 'ar' | 'cvlab') => void;
  onOpenBodyInAr: (bodyId: CelestialBodyId) => void;
  onOpenMissions: () => void;
  location: GeodeticLocation;
  isLiveGps: boolean;
  onRequestGps: () => void;
}

const STOPS: { name: string; body?: CelestialBodyId; title: string; text: string }[] = [
  { name: 'Earth', title: '', text: '' },
  { name: 'The Moon', body: 'Moon', title: 'Twelve people have walked here', text: 'Moonlight takes only 1.3 seconds to reach you. It is the easiest world to find, so start with this one.' },
  { name: 'Mars', body: 'Mars', title: 'A volcano taller than two Everests', text: 'Olympus Mons is about two and a half times as high as Mount Everest. In your sky, Mars is a steady orange dot.' },
  { name: 'Jupiter', body: 'Jupiter', title: 'One storm here is wider than Earth', text: 'People have watched the Great Red Spot for more than 150 years. Jupiter is one of the brightest dots in the night sky.' },
  { name: 'Saturn', body: 'Saturn', title: 'Giant rings, about as thick as a house is tall', text: 'They are billions of pieces of ice and rock. In most places the main rings are only about 10 metres thick.' },
  { name: 'The stars', title: 'Join the dots and a hunter appears', text: 'These are real stars in their real places. People have seen Orion here for thousands of years. In the sky scanner, you draw the lines yourself.' },
  { name: 'The solar system', title: 'Which world will you find first?', text: 'Tap any planet to meet it. Sizes and distances are squeezed to fit the screen.' },
];
const placeName = (i: number) => STOPS[i].name.replace(/^The/, 'the');
const STARS_AT = 5;
const LAST = STOPS.length - 1;

const STILLS = ['/worlds/earth.webp', '/worlds/moon.webp', '/worlds/mars.webp', '/worlds/jupiter.webp', '/worlds/saturn.webp', '/constellations-art/orion.png', '/worlds/sun.webp'];

/** If 3D cannot start on a device, the page still works with a still picture. */
class Still extends Component<{ children: ReactNode; stop: number; onBroken: () => void }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch() { this.props.onBroken(); }
  render() {
    return this.state.broken ? <img src={STILLS[this.props.stop]} alt="" className="absolute right-0 top-0 w-full sm:w-1/2 h-1/2 sm:h-full object-contain opacity-80" /> : this.props.children;
  }
}

export function OrbitariumWelcomePage({ onNavigate, onOpenBodyInAr, onOpenMissions, location, isLiveGps, onRequestGps }: OrbitariumWelcomePageProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [stop, setStop] = useState(0);
  const [selected, setSelected] = useState<OrbitariumInfo | null>(null);
  const [arrived, setArrived] = useState<number[]>([]);
  const [broken, setBroken] = useState(false);
  const onArrive = useCallback((i: number) => setArrived((a) => (a.includes(i) ? a : [...a, i])), []);
  const [closeUp, setCloseUp] = useState<CelestialBodyId | 'Earth' | null>(null);

  useEffect(() => { if (stop !== LAST) setSelected(null); }, [stop]);
  useEffect(() => { scroller.current?.focus({ preventScroll: true }); }, []);

  const flyTo = (i: number) => {
    const box = scroller.current;
    box?.scrollTo({ top: i * box.clientHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const mainButtons = (
    <div className="flex flex-wrap gap-2.5 mt-6">
      <button type="button" onClick={() => onNavigate('ar')} className="ar-button-main sm:!min-h-[3.25rem] sm:!px-6 sm:!text-base"><ScanLine className="w-5 h-5" />Scan the sky</button>
      <button type="button" onClick={() => onNavigate('dashboard')} className="ar-button sm:!min-h-[3.25rem] sm:!px-5 sm:!text-base"><Telescope className="w-5 h-5" />Enter Observatory</button>
      <button type="button" onClick={onOpenMissions} className="ar-button sm:!min-h-[3.25rem] sm:!px-5 sm:!text-base"><Rocket className="w-5 h-5" />Missions</button>
    </div>
  );

  return (
    <>
      <div className="orbitarium-root relative h-[100dvh] w-full overflow-hidden bg-black text-orbit-foreground font-welcome-body">
        <Still stop={stop} onBroken={() => setBroken(true)}>
          <Suspense fallback={null}>
            <SpaceFlight scroller={scroller} stop={stop} onArrive={onArrive} paused={closeUp !== null} onSelect={setSelected} />
          </Suspense>
        </Still>
        {!broken && !arrived.includes(stop) && (
          <div className="page-loading absolute pointer-events-none left-1/2 top-[24%] sm:left-[70%] sm:top-1/2 -translate-x-1/2 -translate-y-1/2">
            <OrbitLoader world={STILLS[stop].match(/worlds\/(\w+)/)?.[1] ?? 'moon'}><p className="text-sm">{stop === LAST ? 'Gathering the planets' : `Flying to ${placeName(stop)}`}</p></OrbitLoader>
          </div>
        )}
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/90 via-black/20 via-55% to-transparent sm:bg-gradient-to-r sm:from-black/75 sm:via-black/20 sm:to-transparent" />

        <div ref={scroller} onScroll={(e) => setStop(Math.min(LAST, Math.round(e.currentTarget.scrollTop / Math.max(1, e.currentTarget.clientHeight))))} tabIndex={0} aria-label="A flight from Earth to the edge of the solar system. Scroll to travel." className="absolute inset-0 overflow-y-auto overscroll-contain snap-y snap-mandatory scrollbar-none outline-none">
          {STOPS.map((s, i) => {
            const card = i === LAST ? selected : null;
            return (
              <section key={s.name} className="h-[100dvh] snap-start snap-always flex items-end sm:items-center">
                <div className={`w-full sm:max-w-[min(38rem,48vw)] px-5 pr-14 sm:pr-0 pb-[max(4.25rem,calc(env(safe-area-inset-bottom)+4rem))] sm:pb-0 sm:pl-8 lg:pl-12 xl:pl-[clamp(2.5rem,7vw,6rem)] transition-opacity duration-500 [text-shadow:0_1px_14px_rgb(0_0_0/0.7)] ${stop === i ? 'opacity-100' : 'opacity-0'}`}>
                  {i === 0 ? (
                    <AboveYou location={location} isLiveGps={isLiveGps} onRequestGps={onRequestGps} onScan={() => onNavigate('ar')} onObservatory={() => onNavigate('dashboard')} onMissions={onOpenMissions} onFind={onOpenBodyInAr} />
                  ) : card ? (
                    <div aria-live="polite">
                      <div className="flex items-start gap-4">
                        <h2 className="font-welcome-serif text-3xl sm:text-5xl">{card.name}</h2>
                        <button type="button" onClick={() => setSelected(null)} aria-label={`Close ${card.name}`} className="ar-icon-button shrink-0"><X className="w-5 h-5" /></button>
                      </div>
                      <p className="mt-3 max-w-md leading-relaxed text-slate-200">{card.description}</p>
                      <div className="flex flex-wrap gap-2.5 mt-5">
                        <button type="button" onClick={() => setCloseUp(card.name as CelestialBodyId | 'Earth')} className="ar-button-main">Look closer</button>
                        {card.name !== 'Earth' && <button type="button" onClick={() => onOpenBodyInAr(card.name as CelestialBodyId)} className="ar-button"><ScanLine className="w-4 h-4" />Find it in my sky</button>}
                      </div>
                    </div>
                  ) : (
                    <>
                      <h2 className="font-welcome-serif !font-extrabold leading-[0.98] !tracking-[-0.035em] text-balance text-[clamp(2.2rem,5vw,4.5rem)]">{s.title}</h2>
                      <p className="mt-3 sm:mt-4 max-w-md text-[15px] sm:text-lg leading-relaxed text-slate-200">{s.text}</p>
                      {i === LAST && mainButtons}
                      {s.body && (
                        <div className="flex flex-wrap gap-2.5 mt-5">
                          <button type="button" onClick={() => onOpenBodyInAr(s.body!)} className="ar-button-main"><ScanLine className="w-4 h-4" />Find it in my sky</button>
                          <button type="button" onClick={() => setCloseUp(s.body!)} className="ar-button">Look closer</button>
                        </div>
                      )}
                      {i === STARS_AT && <button type="button" onClick={() => onNavigate('ar')} className="ar-button-main mt-5"><ScanLine className="w-4 h-4" />Open the sky scanner</button>}
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <nav aria-label="Places on this flight" className="absolute right-1 sm:right-4 top-1/2 -translate-y-1/2 flex flex-col">
          {STOPS.map((s, i) => (
            <button key={s.name} type="button" onClick={() => flyTo(i)} aria-label={`Fly to ${s.name}`} aria-current={stop === i ? 'step' : undefined} title={s.name} className="w-11 h-9 grid place-items-center group">
              <span className={`rounded-full transition-all ${stop === i ? 'w-3 h-3 bg-orbit-primary' : 'w-2 h-2 bg-white/50 group-hover:bg-white'}`} />
            </button>
          ))}
        </nav>

        {stop < LAST && (
          <button type="button" onClick={() => flyTo(stop + 1)} className="absolute bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 min-h-[44px] px-4 flex items-center gap-2 text-sm text-slate-200 hover:text-white whitespace-nowrap">
            Fly to {placeName(stop + 1)}<ChevronDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {closeUp && <Suspense fallback={<div className="fixed inset-0 z-[90] grid place-items-center bg-black/80"><OrbitLoader world={closeUp.toLowerCase()} /></div>}><PlanetDiscoveryModal bodyId={closeUp} onClose={() => setCloseUp(null)} closeLabel="Back to the flight" /></Suspense>}
    </>
  );
}
