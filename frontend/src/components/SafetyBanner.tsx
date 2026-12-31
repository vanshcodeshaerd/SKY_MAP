import { useState } from 'react';
import { X } from 'lucide-react';

const STORAGE_KEY = 'skygazer_safety_banner_dismissed';

export function SafetyBanner() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  if (dismissed) return null;

  return (
    <div className="relative z-40 w-full bg-amber-300 text-slate-950 px-4 py-1">
      <div className="max-w-7xl mx-auto flex items-center gap-3">
        <p className="flex-1 min-w-0 text-sm">
          <strong>Never look straight at the Sun</strong>, with your eyes or a camera. It can hurt your eyes for good.
        </p>
        <button type="button" onClick={dismiss} className="shrink-0 w-10 h-10 grid place-items-center" aria-label="Dismiss safety note">
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
