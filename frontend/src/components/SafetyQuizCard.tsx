import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useMissionProgressContext } from '../hooks/useMissionProgress';

const QUESTIONS = [
  {
    q: 'Is it safe to look at the Sun if you do it through a phone camera?',
    options: [
      { label: 'Yes, the screen protects my eyes', correct: false },
      { label: 'No, never point it at the Sun or look at the Sun', correct: true },
    ],
    why: 'You could easily glance past the phone at the real Sun, and strong sunlight can also damage the camera.',
  },
  {
    q: 'How should you find where the Sun is?',
    options: [
      { label: 'Use the sky map and look only at the screen', correct: true },
      { label: 'Stare until it lines up', correct: false },
    ],
    why: 'The sky map knows where the Sun is, so you never need to look at it.',
  },
];

export function SafetyQuizCard() {
  const { progress, passSafetyQuiz } = useMissionProgressContext();
  const [step, setStep] = useState(0);
  const [wrong, setWrong] = useState(false);

  if (progress.safetyQuizPassed) {
    return <p className="flex items-center gap-2 text-sm text-slate-300"><CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />You passed the Sun safety check.</p>;
  }
  const current = QUESTIONS[step];
  const answer = (correct: boolean) => {
    setWrong(!correct);
    if (!correct) return;
    if (step + 1 === QUESTIONS.length) passSafetyQuiz();
    else setStep(step + 1);
  };

  return (
    <section className="border-l-4 border-amber-300 pl-4">
      <h3 className="text-lg font-semibold text-white">Sun safety check</h3>
      <p className="text-slate-200 mt-1">{current.q}</p>
      <div className="grid gap-2 mt-3">
        {current.options.map((o) => (
          <button key={o.label} type="button" onClick={() => answer(o.correct)} className="min-h-[2.75rem] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-left text-white">{o.label}</button>
        ))}
      </div>
      {wrong && <p className="mt-2 text-amber-200" role="status">Not that one. {current.why}</p>}
    </section>
  );
}
