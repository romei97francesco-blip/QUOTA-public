import confetti from 'canvas-confetti';
import { haptic } from './haptics';

const COLORS = ['#2dd4bf', '#5eead4', '#a78bfa', '#f472b6', '#34d399'];

// `canvas-confetti` di default disegna in un Web Worker creato da un blob URL,
// che la Content Security Policy dell'app blocca (`worker-src 'self'`). Creiamo
// un'istanza che renderizza sul thread principale: stesso effetto visivo, nessun
// worker e nessuna violazione CSP.
const fire = confetti.create(undefined, { useWorker: false, resize: true });

/**
 * Fires a short confetti burst for positive actions.
 * Silently does nothing when the user prefers reduced motion.
 */
export function celebrate(intensity: 'small' | 'big' = 'big') {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  haptic('success');

  const base = {
    colors: COLORS,
    disableForReducedMotion: true,
    zIndex: 70,
  };

  if (intensity === 'small') {
    void fire({
      ...base,
      particleCount: 45,
      spread: 60,
      startVelocity: 26,
      scalar: 0.8,
      origin: { x: 0.5, y: 0.72 },
    });
    return;
  }

  void fire({
    ...base,
    particleCount: 90,
    spread: 78,
    startVelocity: 38,
    scalar: 0.9,
    origin: { x: 0.5, y: 0.68 },
  });

  window.setTimeout(() => {
    void fire({
      ...base,
      particleCount: 45,
      spread: 100,
      startVelocity: 30,
      scalar: 0.8,
      origin: { x: 0.2, y: 0.72 },
    });
    void fire({
      ...base,
      particleCount: 45,
      spread: 100,
      startVelocity: 30,
      scalar: 0.8,
      origin: { x: 0.8, y: 0.72 },
    });
  }, 180);
}
