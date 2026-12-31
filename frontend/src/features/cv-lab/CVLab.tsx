import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { uploadVisionImage } from '../../services/api';
import { useMissionProgressContext } from '../../hooks/useMissionProgress';
import { detect, firstThreshold, type Kind, type Stages } from '../../services/detectLight';
import { STARS, centreOf, cross, dot, norm } from '../../services/starSky';

interface CVLabProps {
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

interface Picture { rgba: Uint8ClampedArray; width: number; height: number; canvas: HTMLCanvasElement; name: string }

const MAX_SIDE = 720;
const SAMPLES: { name: string; kind: Kind; src?: string; credit: string }[] = [
  { name: 'The Moon', kind: 'bright', src: '/photos/moon.webp', credit: 'Photo: NASA/GSFC/Arizona State University' },
  { name: 'Saturn', kind: 'bright', src: '/photos/saturn.webp', credit: 'Photo: NASA/JPL/Space Science Institute' },
  { name: 'Orion', kind: 'stars', credit: 'Drawn from real star positions in the Hipparcos catalogue' },
];

/** Orion as a camera would see it: real places and brightness, plus a little camera noise. */
function drawOrion(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 640;
  const g = c.getContext('2d')!;
  g.fillStyle = '#070a14';
  g.fillRect(0, 0, 640, 640);
  const mid = centreOf('Ori');
  const right = norm(cross(mid, [0, 0, 1]));
  const up = cross(right, mid);
  for (const s of STARS) {
    const d = dot(s.eq, mid);
    if (d < 0.8) continue;
    const x = 320 + (dot(s.eq, right) / d) * 1150, y = 320 - (dot(s.eq, up) / d) * 1150;
    const r = Math.max(1.3, 5.2 - s.mag * 0.85);
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 1.6);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.5, s.bv > 1 ? 'rgba(255,205,160,.85)' : 'rgba(205,220,255,.85)');
    glow.addColorStop(1, 'rgba(120,150,255,0)');
    g.fillStyle = glow;
    g.fillRect(x - 12, y - 12, 24, 24);
  }
  return c;
}

function toPicture(source: CanvasImageSource, w: number, h: number, name: string): Picture {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { rgba: g.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height, canvas, name };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be opened as a picture. Try a JPEG or PNG photo.'));
    img.src = url;
  });
}

const ROUND_WORDS = (r: number) => (r > 0.85 ? 'almost a perfect circle' : r > 0.6 ? 'roundish' : 'not very round');

export function CVLab({ initialFile, onConsumeInitialFile }: CVLabProps = {}) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [kind, setKind] = useState<Kind>('bright');
  const [threshold, setThreshold] = useState(200);
  const [found, setFound] = useState<Stages | null>(null);
  const [credit, setCredit] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const chooser = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const { markCvLabProcessed } = useMissionProgressContext();

  const open = (next: Picture, nextKind: Kind, nextCredit = '') => {
    setPicture(next);
    setKind(nextKind);
    setThreshold(firstThreshold(next.rgba, next.width, next.height, nextKind));
    setCredit(nextCredit);
    setError(null);
    setCheck(null);
    markCvLabProcessed();
  };

  const openFile = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      open(toPicture(img, img.naturalWidth, img.naturalHeight, file.name), 'bright');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const openSample = async (s: (typeof SAMPLES)[number]) => {
    try {
      const source = s.src ? await loadImage(s.src) : drawOrion();
      const [w, h] = source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
      open(toPicture(source, w, h, s.name), s.kind, s.credit);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (!initialFile) return;
    void openFile(initialFile);
    onConsumeInitialFile?.();
  }, [initialFile]);

  // A short pause keeps the slider smooth on a phone
  useEffect(() => {
    if (!picture) return;
    const t = setTimeout(() => setFound(detect(picture.rgba, picture.width, picture.height, kind, threshold)), 60);
    return () => clearTimeout(t);
  }, [picture, kind, threshold]);

  const changeKind = (next: Kind) => {
    if (!picture) return;
    setKind(next);
    setCheck(null);
    setThreshold(firstThreshold(picture.rgba, picture.width, picture.height, next));
  };

  const best = kind === 'bright' ? found?.blobs[0] : undefined;

  const compare = async () => {
    if (!picture) return;
    setChecking(true);
    setCheck(null);
    try {
      const blob = await new Promise<Blob | null>((r) => picture.canvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no picture');
      const res = await uploadVisionImage(new File([blob], 'sky.png', { type: 'image/png' }), threshold);
      const theirs = res.primary_candidate;
      if (!theirs || !best) setCheck(!theirs && !best ? 'Both methods found nothing.' : 'The two methods disagree: only one of them found something. Try moving the slider.');
      else {
        const gap = Math.hypot(theirs.centroid_px[0] / res.dimensions.width - best.x / picture.width, theirs.centroid_px[1] / res.dimensions.height - best.y / picture.height) * 100;
        setCheck(`The second program put the centre ${gap < 0.1 ? 'in the same place' : `${gap.toFixed(1)}% of the picture away`}. ${gap < 2 ? 'The two methods agree.' : 'They disagree, so look again at the slider.'}`);
      }
    } catch {
      setCheck('The checking server cannot be reached right now. Everything above was worked out on your device, so it still counts.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6 pb-6">
      <header className="max-w-3xl">
        <h1 className="skymap-page-title text-3xl sm:text-4xl">Teach a computer to see the sky</h1>
        <p className="mt-2 text-slate-300 text-base leading-relaxed">
          Telescopes and spacecraft find their targets by looking for light in pictures. Choose a photo and watch how it works, one step at a time.
        </p>
      </header>

      <input ref={chooser} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openFile(f); }} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openFile(f); }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => camera.current?.click()} className="ar-button-main"><Camera className="w-5 h-5" />Take a photo</button>
        <button type="button" onClick={() => chooser.current?.click()} className="ar-button"><ImagePlus className="w-5 h-5" />Choose a picture</button>
        <span className="text-slate-400 text-sm px-1">or try</span>
        {SAMPLES.map((s) => (
          <button key={s.name} type="button" onClick={() => void openSample(s)} aria-pressed={picture?.name === s.name} className="ar-button aria-pressed:bg-slate-100 aria-pressed:text-slate-900">{s.name}</button>
        ))}
      </div>
      <p className="text-sm text-slate-400 !mt-3">Never point a camera at the Sun. Your pictures stay on this device unless you ask for a second check.</p>
      {error && <p role="alert" className="text-amber-200">{error}</p>}

      {picture && found && (
        <>
          <div className="grid lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
            <figure>
              <div className="relative mx-auto w-fit max-w-full bg-black rounded-lg overflow-hidden">
                <Pixels width={picture.width} height={picture.height} paint={(g) => g.drawImage(picture.canvas, 0, 0)} deps={[picture]} className="max-h-[62vh]" label={`${picture.name}, with the light the computer found marked`} />
                <svg viewBox={`0 0 ${picture.width} ${picture.height}`} className="absolute inset-0 w-full h-full" aria-hidden>
                  {(kind === 'bright' ? found.blobs.slice(0, 1) : found.blobs.slice(0, 400)).map((b, i) => (
                    <circle key={i} cx={b.x} cy={b.y} r={kind === 'bright' ? b.radius + 4 : Math.max(6, b.radius + 4)} fill="none" stroke="#ffd166" strokeWidth={Math.max(1.5, picture.width / (kind === 'bright' ? 220 : 420))} />
                  ))}
                  {best && <path d={`M${best.x - 12} ${best.y}h24M${best.x} ${best.y - 12}v24`} stroke="#ffd166" strokeWidth={picture.width / 260} />}
                </svg>
              </div>
              {credit && <figcaption className="text-sm text-slate-400 mt-2 text-center">{credit}</figcaption>}
            </figure>

            <div className="space-y-5">
              <div role="status">
                <h2 className="text-2xl font-semibold text-white">
                  {kind === 'stars' ? `${found.blobs.length} ${found.blobs.length === 1 ? 'star' : 'stars'} found` : best ? 'Found it' : 'Nothing bright enough'}
                </h2>
                <p className="mt-1 text-slate-200">
                  {kind === 'stars'
                    ? 'Every small bright dot gets a ring. Some dots may be camera noise, a plane or a street light.'
                    : best
                      ? `The biggest bright shape covers ${((best.area / (picture.width * picture.height)) * 100).toFixed(1)}% of the picture and is ${ROUND_WORDS(best.round)}. The cross marks its middle.`
                      : 'Move the slider to the left so that dimmer light counts too.'}
                </p>
              </div>

              <fieldset>
                <legend className="text-sm text-slate-300 mb-2">What are you looking for?</legend>
                <div className="flex gap-2">
                  <button type="button" aria-pressed={kind === 'bright'} onClick={() => changeKind('bright')} className="ar-button aria-pressed:bg-slate-100 aria-pressed:text-slate-900">One bright thing</button>
                  <button type="button" aria-pressed={kind === 'stars'} onClick={() => changeKind('stars')} className="ar-button aria-pressed:bg-slate-100 aria-pressed:text-slate-900">Lots of stars</button>
                </div>
              </fieldset>

              <label className="block">
                <span className="text-sm text-slate-300">How bright must it be to count?</span>
                <input type="range" min={10} max={250} value={threshold} onChange={(e) => { setThreshold(+e.target.value); setCheck(null); }} className="w-full h-10 accent-orbit-primary cursor-pointer" />
                <span className="flex justify-between text-sm text-slate-400"><span>Dim light counts</span><span>Only the brightest</span></span>
              </label>

              {kind === 'bright' && (
                <div>
                  <button type="button" onClick={() => void compare()} disabled={checking} className="ar-button">{checking ? 'Checking' : 'Get a second opinion'}</button>
                  <p className="text-sm text-slate-400 mt-2">{check ?? 'Sends this picture to our server, where a different program, OpenCV, looks for the same thing. The server does not keep it.'}</p>
                </div>
              )}
            </div>
          </div>

          <section>
            <h2 className="text-xl font-semibold text-white">How the computer did it</h2>
            <ol className="grid sm:grid-cols-3 gap-5 mt-3">
              <Step n={1} title="Forget the colours" text="Each dot of the picture becomes one number, from 0 for black to 255 for white." stages={found} data={found.grey} />
              <Step n={2} title="Blur it a little" text="Blurring hides specks of camera noise, so they are not mistaken for something real." stages={found} data={found.smooth} />
              <Step n={3} title="Keep only bright parts" text={`Everything above ${threshold} turns white. Then the computer finds the middle of each white shape.`} stages={found} data={found.mask} scale={255} />
            </ol>
            <p className="mt-5 max-w-3xl border-l-4 border-orbit-primary pl-4 text-slate-200">
              <b className="text-white">Can you fool it?</b> Try a photo of a lamp, or a cloud lit by the Sun. The computer only knows “bright”. That is why scientists also work out where a planet should be, and check that both answers match.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function Step({ n, title, text, stages, data, scale = 1 }: { n: number; title: string; text: string; stages: Stages; data: Uint8Array; scale?: number }) {
  return (
    <li>
      <Pixels
        width={stages.width}
        height={stages.height}
        className="w-full max-h-64 bg-black rounded-md"
        label={title}
        deps={[data]}
        paint={(g) => {
          const img = g.createImageData(stages.width, stages.height);
          for (let i = 0; i < data.length; i++) {
            img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = data[i] * scale;
            img.data[i * 4 + 3] = 255;
          }
          g.putImageData(img, 0, 0);
        }}
      />
      <h3 className="font-semibold text-white mt-2">{n}. {title}</h3>
      <p className="text-sm text-slate-300">{text}</p>
    </li>
  );
}

function Pixels({ width, height, paint, deps, className, label }: { width: number; height: number; paint: (g: CanvasRenderingContext2D) => void; deps: unknown[]; className?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (g) paint(g);
  }, deps);
  return <canvas ref={ref} width={width} height={height} role="img" aria-label={label} className={`block max-w-full object-contain ${className ?? ''}`} />;
}
