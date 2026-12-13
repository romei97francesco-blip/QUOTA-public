/**
 * Light haptic feedback where the platform supports it.
 *
 * iOS Safari does not implement `navigator.vibrate`, so this is a no-op there.
 * Skipped when the user prefers reduced motion, matching the rest of the UI.
 */
export function haptic(pattern: 'tap' | 'success' | 'warning' = 'tap') {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const patterns: Record<'tap' | 'success' | 'warning', number | number[]> = {
    tap: 8,
    success: [12, 40, 18],
    warning: [20, 60, 20],
  };

  navigator.vibrate(patterns[pattern]);
}
