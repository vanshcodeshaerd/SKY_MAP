import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Globe, X } from 'lucide-react';
import { CELESTIAL_BODIES, type CelestialBodyId, type CelestialBodyInfo, type CelestialCoordinates } from '../../types/astronomy';
import { LEVELS, worldById, type Level } from '../../data/worlds';
import { MISSIONS, UNKNOWN, agencyNames, factUrl } from '../../data/spaceMissions';
import { distanceWords, kmFor, lightTime } from '../../services/skyWords';
import { readingLevel, saveQuiz, saveReadingLevel } from '../../services/skyGames';
import { useMissionProgressContext } from '../../hooks/useMissionProgress';

const PlanetGlobe = lazy(() => import('./PlanetGlobe'));

interface PlanetDiscoveryModalProps {
  bodyId: CelestialBodyId | 'Earth';
  coordinates?: CelestialCoordinates;
  onClose: () => void;
  onNavigateTo3DExplorer?: (bodyId: CelestialBodyId) => void;
  closeLabel?: string;
}

const TABS = [
  { id: 'meet', label: 'Explore' },
  { id: 'inside', label: 'Inside' },
  { id: 'missions', label: 'Missions' },
  { id: 'quiz', label: 'Quiz' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Earth is not a target in the sky, but it still deserves a page. */
const EARTH = {
  id: 'Earth',
  name: 'Earth',
  category: 'terrestrial',
  composition: {
    core: 'A solid ball of iron and nickel, with liquid metal flowing around it. That flow makes our magnetic field.',
    mantle: 'Hot rock about 2,900 km thick. It is mostly solid, but it creeps along very slowly.',
    crust: 'A thin shell of cool rock, broken into moving plates. It is about 5 to 70 km thick.',
    atmosphere: 'About 78% nitrogen and 21% oxygen, with a little argon, water vapour and carbon dioxide.',
  },
};

export function PlanetDiscoveryModal({ bodyId, coordinates, onClose, onNavigateTo3DExplorer, closeLabel = 'Back to the sky' }: PlanetDiscoveryModalProps) {
  const body = bodyId === 'Earth' ? EARTH : CELESTIAL_BODIES[bodyId];
  const world = worldById(body.id.toLowerCase())!;
  const [tab, setTab] = useState<Tab>('meet');
  const [spot, setSpot] = useState<number | null>(null);
  const [underClouds, setUnderClouds] = useState(false);
  const [level, setLevel] = useState<Level>(readingLevel);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  const place = spot === null ? null : world.spots[spot];
  const pick = (next: Tab) => {
    setTab(next);
    setSpot(null);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/75 cursor-default pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={world.name}
        className="relative w-full max-w-5xl h-[94dvh] sm:h-[min(88dvh,720px)] bg-[#0a0f1a] sm:rounded-lg border border-slate-700 overflow-hidden flex flex-col md:flex-row outline-none"
        style={{ touchAction: 'auto' }}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="ar-icon-button absolute top-3 right-3 z-20"><X className="w-5 h-5" /></button>

        <div className="relative shrink-0 h-[36%] md:h-auto md:w-[46%] bg-[#03050a] cursor-grab active:cursor-grabbing" style={{ touchAction: 'none' }}>
          <Suspense fallback={<img src={`/worlds/${world.id}.webp`} alt="" className="absolute inset-0 m-auto h-2/3 object-contain" />}>
            <PlanetGlobe world={world} openSpot={spot} onSpot={(i) => { setSpot(spot === i ? null : i); setTab('meet'); }} underClouds={underClouds} />
          </Suspense>
          {world.id === 'venus' && (
            <button type="button" onClick={() => { setUnderClouds(!underClouds); setSpot(null); }} aria-pressed={underClouds} className="ar-button absolute left-3 bottom-3">
              {underClouds ? 'Put the clouds back' : 'See under the clouds'}
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          <header className="px-4 sm:px-6 pt-4 pr-16">
            <h2 className="text-2xl sm:text-3xl font-semibold text-white leading-tight">{world.name}</h2>
            <p className="text-sm sm:text-base text-slate-300">{world.tagline}</p>
          </header>
          <div className="flex px-2 sm:px-4 mt-2 border-b border-slate-700" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => pick(t.id)}
                className={`h-11 px-2.5 sm:px-3 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t.id ? 'border-orbit-primary text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div key={tab} role="tabpanel" className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 text-[15px] leading-relaxed text-slate-200" style={{ touchAction: 'pan-y' }}>
            {tab === 'meet' && (
              <div className="space-y-5">
                {place ? (
                  <section aria-live="polite">
                    <h3 className="text-lg font-semibold text-white">{place.title}</h3>
                    <p className="mt-1">{place.text}</p>
                    <button type="button" className="ar-button mt-3" onClick={() => setSpot(null)}>Back to {world.name}</button>
                  </section>
                ) : (
                  <section>
                    <p>{world.about[level]}</p>
                    <label className="mt-2 flex items-center gap-2 text-sm text-slate-400">
                      Written for
                      <select value={level} onChange={(e) => { const next = e.target.value as Level; setLevel(next); saveReadingLevel(next); }} className="h-9 rounded-md bg-slate-900 border border-slate-600 px-2 text-slate-100">
                        {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.ages}</option>)}
                      </select>
                    </label>
                  </section>
                )}

                <section>
                  <h3 className="font-semibold text-white">Tap a white dot on the globe</h3>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {world.spots.map((s, i) => (
                      <button key={s.title} type="button" aria-pressed={spot === i} onClick={() => { setUnderClouds(false); setSpot(spot === i ? null : i); }} className="ar-button aria-pressed:bg-slate-100 aria-pressed:text-slate-900">{s.title}</button>
                    ))}
                  </div>
                </section>

                {coordinates && (
                  <p className="border-l-2 border-orbit-primary pl-3">
                    Right now it is {distanceWords(kmFor(coordinates))} away. Its light takes {lightTime(kmFor(coordinates))} to reach you, so you see it as it was that long ago.
                  </p>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  {[
                    ['Size', world.id === 'sun' ? '109 Earths would fit side by side across it' : world.diameterKm > 12742 ? `${(world.diameterKm / 12742).toFixed(1)} times as wide as Earth` : `${Math.round((world.diameterKm / 12742) * 100)}% as wide as Earth`],
                    ['Your weight there', `If you weigh 40 kg here, scales there would show ${Math.round(40 * world.gravity)} kg`],
                    ['One day', world.day],
                    ['One year', world.yearDays ? (world.yearDays < 800 ? `${world.yearDays} Earth days` : `${Math.round(world.yearDays / 365.25)} Earth years`) : null],
                    ['Temperature', world.temp.text],
                    ['Moons', world.moons],
                  ].map(([k, v]) => v && (
                    <div key={k}><dt className="text-slate-400">{k}</dt><dd className="text-white">{v}</dd></div>
                  ))}
                </dl>

                <section>
                  <h3 className="font-semibold text-white">Good to know</h3>
                  <ul className="list-disc pl-5 mt-1 space-y-1 marker:text-orbit-primary">{world.facts.map((f) => <li key={f}>{f}</li>)}</ul>
                </section>

                <figure>
                  <img src={`/photos/${world.id}.webp`} alt={`${world.name}, photographed from space`} loading="lazy" className="w-full max-h-80 object-contain bg-black rounded-md" />
                  <figcaption className="text-sm text-slate-400 mt-1.5">A real picture. {world.photo.text} Credit: {world.photo.credit}</figcaption>
                </figure>
              </div>
            )}

            {tab === 'inside' && (
              <div className="space-y-4">
                <p><b className="text-white">{world.surface.title}.</b> {world.surface.text}</p>
                <Layers body={body} />
                <p><b className="text-white">Could you visit?</b> {world.pack}</p>
              </div>
            )}

            {tab === 'missions' && (
              <div className="space-y-5">
                {MISSIONS.filter((m) => m.world === world.id).map((m) => (
                  <article key={m.name + m.year}>
                    <h3 className="text-lg font-semibold text-white leading-tight">{m.name}</h3>
                    <p className="text-sm text-slate-400">{agencyNames(m.agencies)}, {m.year.toLowerCase()}</p>
                    <p className="mt-1.5 font-medium text-white">{m.asked}</p>
                    <p>{m.found}</p>
                    <a href={m.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline underline-offset-4 text-slate-300 hover:text-white py-1.5">Read about it from {m.source.includes('isro.gov') ? 'ISRO' : m.source.includes('esa.int') ? 'ESA' : 'NASA'}<ArrowUpRight className="w-4 h-4" /></a>
                  </article>
                ))}
                <section className="rounded-lg bg-slate-800/60 p-4">
                  <h3 className="font-semibold text-white">Nobody knows yet: {UNKNOWN[world.id].q}</h3>
                  <p className="mt-1">{UNKNOWN[world.id].think}</p>
                </section>
                <a href={factUrl(world.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline underline-offset-4 text-slate-300 hover:text-white">More facts on NASA’s site<ArrowUpRight className="w-4 h-4" /></a>
              </div>
            )}

            {tab === 'quiz' && <Quiz bodyId={body.id} />}
          </div>

          <footer className="flex gap-2 p-3 sm:px-6 border-t border-slate-700">
            {onNavigateTo3DExplorer && bodyId !== 'Earth' && (
              <button type="button" onClick={() => onNavigateTo3DExplorer(bodyId)} className="ar-button"><Globe className="w-4 h-4" />See its path</button>
            )}
            <button type="button" onClick={onClose} className="ar-button-main flex-1">{closeLabel}</button>
          </footer>
        </div>
      </div>
    </div>
  );
}

/** A wedge cut out of the world, from the centre outwards. Layer thickness is not to scale. */
function Layers({ body }: { body: Pick<CelestialBodyInfo, 'composition'> & { id: string; category: string } }) {
  const gas = body.category === 'gas_giant' || body.category === 'ice_giant' || body.id === 'Sun';
  const layers = [
    { name: 'Air', text: body.composition.atmosphere, color: '#7fb4d8' },
    { name: gas ? 'Outer layer' : 'Crust', text: body.composition.crust, color: '#b98556' },
    { name: gas ? 'Middle' : 'Mantle', text: body.composition.mantle, color: '#d9622b' },
    { name: 'Core', text: body.composition.core, color: '#ffd479' },
  ];
  return (
    <div className="grid grid-cols-[88px_1fr] gap-4 items-stretch">
      <svg viewBox="0 0 88 300" preserveAspectRatio="none" className="w-full h-full min-h-[260px]" aria-hidden>
        {[300, 262, 205, 100].map((r, i) => (
          <path key={r} d={`M44 300 L${44 - r * 0.146} ${300 - r * 0.99} Q44 ${300 - r * 1.02} ${44 + r * 0.146} ${300 - r * 0.99} Z`} fill={layers[i].color} />
        ))}
      </svg>
      <dl className="flex flex-col justify-between gap-3 text-sm">
        {layers.map((l) => (
          <div key={l.name}>
            <dt className="font-semibold text-white flex items-center gap-2"><i className="w-3 h-3 rounded-full" style={{ background: l.color }} />{l.name}</dt>
            <dd className="text-slate-300">{l.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Quiz({ bodyId }: { bodyId: string }) {
  const world = worldById(bodyId.toLowerCase())!;
  const { awardGameXp } = useMissionProgressContext();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const q = world.quiz[i];

  if (!q) {
    return (
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-white">You got {right} out of {world.quiz.length}</h3>
        <p>{right === world.quiz.length ? `You really know ${world.name}.` : 'The answers are all in the Explore tab. Have another go whenever you like.'}</p>
        <button type="button" className="ar-button" onClick={() => { setI(0); setRight(0); setPicked(null); }}>Try again</button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">Question {i + 1} of {world.quiz.length}</p>
      <h3 className="text-lg font-semibold text-white">{q.q}</h3>
      <div className="grid gap-2">
        {q.options.map((o, n) => {
          const good = picked !== null && n === q.answer;
          const bad = picked === n && n !== q.answer;
          return (
            <button key={o} type="button" disabled={picked !== null} onClick={() => { setPicked(n); if (n === q.answer) setRight(right + 1); }}
              className={`min-h-[3rem] px-4 rounded-lg text-left font-medium flex items-center justify-between transition-colors ${good ? 'bg-emerald-300 text-slate-950' : bad ? 'bg-slate-700 text-slate-400 line-through' : 'bg-slate-800 text-white enabled:hover:bg-slate-700'}`}>
              {o}{good && <Check className="w-5 h-5" />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div aria-live="polite">
          <p>{picked === q.answer ? 'Yes. ' : 'Not quite. '}{q.why}</p>
          <button type="button" className="ar-button-main mt-3" onClick={() => {
            if (i + 1 === world.quiz.length && saveQuiz(bodyId)) awardGameXp(20, `Finished the ${bodyId} quiz`);
            setI(i + 1);
            setPicked(null);
          }}>{i + 1 === world.quiz.length ? 'See your score' : 'Next question'}</button>
        </div>
      )}
    </div>
  );
}
