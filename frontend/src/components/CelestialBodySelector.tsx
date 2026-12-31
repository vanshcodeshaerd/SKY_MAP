import { CelestialBodyId, CELESTIAL_BODY_LIST } from '../types/astronomy';
import { CelestialCoordinates } from '../types/astronomy';
import { directionWord } from '../services/skyWords';
import { getPlanetThumbnail } from '../services/planetTextures';

interface CelestialBodySelectorProps {
  selectedBody: CelestialBodyId;
  onSelectBody: (body: CelestialBodyId) => void;
  allPositions?: Record<CelestialBodyId, CelestialCoordinates>;
}

export function CelestialBodySelector({
  selectedBody,
  onSelectBody,
  allPositions,
}: CelestialBodySelectorProps) {
  return (
    <div className="w-full overflow-x-auto scrollbar-none" role="group" aria-label="Choose a world">
      <div className="flex items-center gap-1.5 min-w-max">
        {CELESTIAL_BODY_LIST.map((body) => {
          const isSelected = selectedBody === body.id;
          const pos = allPositions ? allPositions[body.id] : null;
          const isVisible = pos ? pos.isAboveHorizon : false;
          const thumbnailSrc = getPlanetThumbnail(body.id);

          return (
            <button
              key={body.id}
              onClick={() => onSelectBody(body.id)}
              className={`min-h-[44px] px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-2.5 transition-colors border ${
                isSelected
                  ? 'bg-slate-800 border-orbit-primary'
                  : 'bg-transparent hover:bg-slate-800/70 border-transparent'
              }`}
              aria-pressed={isSelected}
            >
              <img src={thumbnailSrc} alt="" className={`w-9 h-9 object-contain shrink-0 ${isVisible ? '' : 'opacity-45'}`} />
              <span className="flex flex-col text-left leading-tight">
                <span className="font-medium text-sm text-white">{body.name}</span>
                {pos && (
                  <span className={`text-xs ${isVisible ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {isVisible ? `Up, ${directionWord(pos.azimuthDeg)}` : 'Not up now'}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
