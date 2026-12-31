/** Join the dots on the real sky. When the last line is drawn, the picture appears over its stars. */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { ArrowUp, Check, X } from 'lucide-react';
import { projectEnuToScreen } from '../../services/coordinateTransforms';
import { ART, LINES, azAlt, centreOf, fitPicture, radiusOf, starsOf, type Vec } from '../../services/starSky';
import { choose, help, isFinished, newPuzzle, nextStars, type Puzzle } from '../../services/joinTheDots';
import { joinedPictures } from '../../services/skyGames';
import { PICTURES, pictureById } from '../../data/starPictures';
import type { SkyAttitude } from './ArSkyScene';

interface Props {
  attitudeRef: MutableRefObject<SkyAttitude>;
  viewport: { width: number; height: number };
  fovDeg: number;
  turner: (v: Vec) => Vec;
  picture: string | null;
  onPick: (id: string | null) => void;
  /** Turns the view for people without motion sensors. */
  onAim: ((az: number, alt: number) => void) | null;
  onFinished: (id: string) => void;
  onExit: () => void;
}

const REACH_PX = 36;

export function StarPictureGame(props: Props) {
  return props.picture ? <Joining key={props.picture} {...props} id={props.picture} /> : <Picker {...props} />;
}

function Picker({ turner, onPick, onExit }: Props) {
  const done = joinedPictures();
  const list = useMemo(
    () => PICTURES.map((p) => ({ ...p, alt: azAlt(turner(centreOf(p.id))).alt })).sort((a, b) => b.alt - a.alt),
    [turner]
  );
  const up = list.filter((p) => p.alt > 12);
  const down = list.filter((p) => p.alt <= 12);
  return (
    <div className="absolute inset-0 z-40 bg-[#070b13]/95 overflow-y-auto pointer-events-auto cursor-default" style={{ touchAction: 'pan-y' }}>
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Star pictures</h2>
            <p className="text-sm text-slate-300 mt-1 max-w-prose">
              Pick one, point at it, then tap from star to star. {done.length} of {PICTURES.length} joined so far.
            </p>
          </div>
          <button type="button" onClick={onExit} aria-label="Close star pictures" className="ar-icon-button shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-4">
          {up.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p.id)}
                className="w-full text-left rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 overflow-hidden transition-colors"
              >
                <img src={`/constellations-art/${ART[p.id].file}`} alt="" loading="lazy" className="w-full h-24 object-contain bg-black" />
                <span className="block px-3 py-2">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                    {p.name}
                    {done.includes(p.id) && <Check className="w-4 h-4 text-emerald-400" aria-label="joined" />}
                  </span>
                  <span className="block text-xs text-slate-400">{p.nick}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {down.length > 0 && (
          <p className="text-sm text-slate-400 mt-5">
            Too low to see right now: {down.map((p) => p.name).join(', ')}. The sky turns, so check again in a few hours or use the clock button to jump ahead.
          </p>
        )}
        <p className="text-xs text-slate-500 mt-4">
          Drawings by Johan Meuris for Stellarium, Free Art License. Star positions from the Hipparcos catalogue.
        </p>
      </div>
    </div>
  );
}

function Joining({ id, attitudeRef, viewport, fovDeg, turner, onPick, onAim, onFinished, onExit }: Props & { id: string }) {
  const puzzle = useRef<Puzzle>(newPuzzle(LINES[id]));
  const [, redraw] = useState(0);
  const [note, setNote] = useState('');
  const press = useRef<{ x: number; y: number } | null>(null);
  const info = pictureById(id);
  const stars = useMemo(() => starsOf(id), [id]);
  const finished = isFinished(puzzle.current);
  const joined = puzzle.current.done.filter(Boolean).length;

  const project = (eq: Vec) => {
    const { heading, pitch, roll } = attitudeRef.current;
    return projectEnuToScreen(new THREE.Vector3(...turner(eq)), heading, pitch, roll, viewport.width, viewport.height, fovDeg);
  };

  const aim = () => {
    const { az, alt } = azAlt(turner(centreOf(id)));
    onAim?.(az, alt - fovDeg * (viewport.width < 640 ? 0.14 : 0.1)); // leaves room for the panel underneath
  };
  useEffect(() => {
    aim();
  }, [id]);

  const after = (result: ReturnType<typeof choose>) => {
    if (result === 'moved') setNote('Those two stars are not joined in this picture. Try a glowing one.');
    else if (result === 'start') setNote('Good. Now tap a glowing star next to it.');
    else setNote('');
    if (result === 'finished') onFinished(id);
    redraw((n) => n + 1);
  };

  const tap = (x: number, y: number) => {
    if (finished) return;
    const near = stars
      .map((s) => ({ hip: s.hip, at: project(s.eq) }))
      .filter((s) => s.at.isInFront)
      .map((s) => ({ hip: s.hip, d: Math.hypot(s.at.u - x, s.at.v - y) }))
      .filter((s) => s.d < REACH_PX)
      .sort((a, b) => a.d - b.d);
    if (!near.length) return;
    const hoped = nextStars(puzzle.current);
    after(choose(puzzle.current, (near.find((s) => hoped.includes(s.hip) && s.d < near[0].d + 14) ?? near[0]).hip));
  };

  const at = new Map(stars.map((s) => [s.hip, project(s.eq)]));
  const next = finished ? [] : nextStars(puzzle.current);
  const centre = project(centreOf(id));
  const lost = !centre.isInFront || Math.abs(centre.u - viewport.width / 2) > viewport.width * 0.55 || Math.abs(centre.v - viewport.height / 2) > viewport.height * 0.55;
  const art = ART[id];
  const corners = art.anchors.map((a) => project(a.eq));
  const fit = corners.every((c) => c.isInFront)
    ? fitPicture(art.anchors, corners.map((c) => ({ x: c.u, y: c.v })))
    : null;

  return (
    <div
      className="absolute inset-0 z-[35]"
      onPointerDown={(e) => {
        press.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const p = press.current;
        press.current = null;
        if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 9 || (e.target as HTMLElement).closest('.pointer-events-auto')) return;
        const box = e.currentTarget.getBoundingClientRect();
        tap(e.clientX - box.left, e.clientY - box.top);
      }}
    >
      {fit && (
        <img
          src={`/constellations-art/${art.file}`}
          alt={finished ? `Drawing of ${info.name}` : ''}
          draggable={false}
          className={`absolute left-0 top-0 max-w-none pointer-events-none brightness-[4] transition-opacity duration-1000 ${finished ? 'opacity-90' : 'opacity-0'}`}
          style={{ width: art.size[0], height: art.size[1], transformOrigin: '0 0', transform: `matrix(${fit.join(',')})`, maskImage: `url(/constellations-art/${art.file})`, maskSize: '100% 100%', maskMode: 'luminance' }}
        />
      )}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {puzzle.current.edges.map(([a, b], i) => {
          const A = at.get(a)!, B = at.get(b)!;
          return puzzle.current.done[i] && A.isInFront && B.isInFront ? (
            <line key={i} x1={A.u} y1={A.v} x2={B.u} y2={B.v} stroke="#ffd48a" strokeWidth={2.5} strokeLinecap="round" />
          ) : null;
        })}
        {!finished && stars.map((s) => {
          const p = at.get(s.hip)!;
          if (!p.isInFront) return null;
          const now = puzzle.current.current === s.hip;
          return (
            <circle
              key={s.hip}
              cx={p.u}
              cy={p.v}
              r={now ? 13 : 10}
              fill={now ? 'rgba(255,212,138,.25)' : 'none'}
              stroke={now ? '#ffd48a' : next.includes(s.hip) ? '#fff' : 'rgba(255,255,255,.28)'}
              strokeWidth={now || next.includes(s.hip) ? 2 : 1}
              className={next.includes(s.hip) && !now ? 'star-next' : undefined}
            />
          );
        })}
      </svg>

      {lost && !finished && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <ArrowUp
            className="w-12 h-12 text-white drop-shadow"
            style={{ transform: `rotate(${(Math.atan2(centre.azimuthOffsetDeg, centre.elevationOffsetDeg) * 180) / Math.PI}deg)` }}
          />
          <p className="text-base font-semibold text-white [text-shadow:0_1px_6px_#000]">{info.name} is this way</p>
        </div>
      )}

      <div className="absolute inset-x-2 bottom-2 sm:inset-x-auto sm:left-3 sm:bottom-3 sm:w-[25rem] rounded-lg bg-[#0a101b]/95 border border-slate-700 p-3.5 pointer-events-auto cursor-default">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white leading-tight">{info.name}</h2>
            <p className="text-sm text-slate-400">{info.nick}</p>
          </div>
          <button type="button" onClick={onExit} aria-label="Leave the game" className="ar-icon-button -mt-1 -mr-1 shrink-0"><X className="w-5 h-5" /></button>
        </div>
        {finished ? (
          <>
            <p className="text-sm text-slate-200 mt-2">{info.story}</p>
            <p className="text-sm text-slate-300 mt-1.5">{info.fact}</p>
            <button type="button" onClick={() => onPick(null)} className="ar-button-main mt-3">Join another picture</button>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-200 mt-2 min-h-[2.5rem]" aria-live="polite">
              {note || (joined ? `${joined} of ${puzzle.current.edges.length} lines drawn.` : 'Tap any glowing star to begin.')}
            </p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button type="button" onClick={() => after(help(puzzle.current))} className="ar-button">Draw one for me</button>
              {onAim && lost && <button type="button" onClick={aim} className="ar-button">Take me there</button>}
              <button type="button" onClick={() => onPick(null)} className="ar-button">Other pictures</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** How far to zoom so the whole picture fits and its closest stars can still be tapped. */
export const pictureFov = (id: string, phone = false) => Math.min(66, Math.max(16, radiusOf(id) * (phone ? 3.7 : 2.9)));
