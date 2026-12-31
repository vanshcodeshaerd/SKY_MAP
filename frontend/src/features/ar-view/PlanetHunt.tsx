/** Read a clue, point the phone at the right world. Uses the scanner's own detection. */
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { CELESTIAL_BODIES, type CelestialBodyId } from '../../types/astronomy';
import { HUNT_CLUES } from '../../services/skyGames';

interface Props {
  targets: CelestialBodyId[];
  lockedId: CelestialBodyId | null;
  sunIsUp: boolean;
  cameraOn: boolean;
  onShowMe: (id: CelestialBodyId) => void;
  onFound: (id: CelestialBodyId) => void;
  onLearnMore: (id: CelestialBodyId) => void;
  onExit: () => void;
}

const MAX_ROUNDS = 5;

export function PlanetHunt({ targets, lockedId, sunIsUp, cameraOn, onShowMe, onFound, onLearnMore, onExit }: Props) {
  // The list is fixed when the game starts, so a planet setting halfway through does not change it.
  const [order] = useState(() => [...targets].sort(() => Math.random() - 0.5).slice(0, MAX_ROUNDS));
  const [round, setRound] = useState(0);
  const [found, setFound] = useState(false);
  const [wrong, setWrong] = useState<CelestialBodyId | null>(null);
  const [shown, setShown] = useState(false);
  const want = order[round];
  const unsafe = sunIsUp && cameraOn;

  useEffect(() => {
    if (!lockedId || !want || found || unsafe) return;
    const t = window.setTimeout(() => {
      if (lockedId === want) {
        setFound(true);
        setWrong(null);
        onFound(want);
      } else setWrong(lockedId);
    }, 700);
    return () => window.clearTimeout(t);
  }, [lockedId, want, found, unsafe]);

  const name = want && CELESTIAL_BODIES[want].name;
  const last = round + 1 >= order.length;
  return (
    <div className="absolute inset-x-2 bottom-2 sm:inset-x-auto sm:left-3 sm:bottom-3 sm:w-[25rem] z-[35] rounded-lg bg-[#0a101b]/95 border border-slate-700 p-3.5 pointer-events-auto cursor-default">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-white">
          {found ? `You found ${name === 'Moon' ? 'the Moon' : name}` : order.length ? `Planet hunt, clue ${round + 1} of ${order.length}` : 'Planet hunt'}
        </h2>
        <button type="button" onClick={onExit} aria-label="Leave the game" className="ar-icon-button -mt-1 -mr-1 shrink-0"><X className="w-5 h-5" /></button>
      </div>
      {unsafe ? (
        <p className="text-sm text-amber-200 mt-1">The Sun is up, so put the camera away for this game. Turn on the sky map with the glasses button, or play after dark.</p>
      ) : !want ? (
        <p className="text-sm text-slate-200 mt-1">No planets are in a good spot right now. Use the clock button to jump to tonight, then start again.</p>
      ) : found ? (
        <>
          <p className="text-sm text-slate-200 mt-1 flex gap-2"><Check className="w-5 h-5 text-emerald-400 shrink-0" />{HUNT_CLUES[want]}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className="ar-button-main" onClick={() => { if (last) onExit(); else { setRound(round + 1); setFound(false); setShown(false); } }}>
              {last ? 'Finish the hunt' : 'Next clue'}
            </button>
            <button type="button" className="ar-button" onClick={() => onLearnMore(want)}>Look closer</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-base text-slate-100 mt-1">{HUNT_CLUES[want]}</p>
          <p className="text-sm text-slate-400 mt-1.5 min-h-[1.25rem]" aria-live="polite">
            {wrong ? `That is ${wrong === 'Moon' || wrong === 'Sun' ? 'the ' : ''}${CELESTIAL_BODIES[wrong].name}. Read the clue again and keep looking.` : shown ? 'It has a bright ring around it now. Bring it into the circle in the middle.' : 'Bring your answer into the circle in the middle and hold still.'}
          </p>
          <button type="button" className="ar-button mt-2" onClick={() => { setShown(true); setWrong(null); onShowMe(want); }}>Show me where to look</button>
        </>
      )}
    </div>
  );
}
