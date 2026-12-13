import { motion } from 'motion/react';
import { cx } from '../lib/cx';
import { useReducedMotion } from '../lib/useReducedMotion';

/**
 * A checkmark that draws itself once on mount.
 *
 * `pathLength` is not covered by `MotionConfig`'s reduced-motion handling, so
 * the hook decides whether to animate or render the finished path immediately.
 */
export function SuccessMark({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('h-4 w-4', className)}
      aria-hidden
    >
      <motion.path
        d="M4 12.5 9.5 18 20 6.5"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}
