import { CELESTIAL_BODY_LIST } from '../types/astronomy';
import { useMissionProgressContext } from '../hooks/useMissionProgress';
import { getPlanetThumbnail } from '../services/planetTextures';
import { finishedQuizzes, joinedPictures } from '../services/skyGames';
import { PICTURES } from '../data/starPictures';
import { ART } from '../services/starSky';

export function CollectionBook() {
  const { progress } = useMissionProgressContext();
  const found = new Set(progress.discoveredBodyIds);
  const quizzes = finishedQuizzes();
  const joined = joinedPictures();

  return (
    <section className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-white">Worlds you have found</h3>
        <p className="text-sm text-slate-400">{found.size} of {CELESTIAL_BODY_LIST.length} found, {quizzes.length} quizzes finished</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-3">
          {CELESTIAL_BODY_LIST.map((b) => (
            <figure key={b.id} className="text-center">
              <img src={getPlanetThumbnail(b.id)} alt="" className={`h-16 w-full object-contain ${found.has(b.id) ? '' : 'brightness-[0.16] grayscale'}`} />
              <figcaption className={`text-sm mt-1 ${found.has(b.id) ? 'text-white' : 'text-slate-500'}`}>{b.name}</figcaption>
            </figure>
          ))}
        </div>
      </div>
      <div>
        <h3 className="text-lg font-semibold text-white">Star pictures you have joined</h3>
        <p className="text-sm text-slate-400">{joined.length} of {PICTURES.length}. Play “Star pictures” in the sky scanner to add more.</p>
        {joined.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-3">
            {PICTURES.filter((p) => joined.includes(p.id)).map((p) => (
              <figure key={p.id} className="text-center">
                {ART[p.id] && <img src={`/constellations-art/${ART[p.id].file.split('/').pop()}`} alt="" className="h-20 w-full object-contain" />}
                <figcaption className="text-sm mt-1 text-white">{p.name}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
