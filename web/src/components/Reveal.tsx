import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

/**
 * Fades content in when it first mounts.
 *
 * Used on the persistent tabs so the skeleton → data swap does not snap.
 * `MotionConfig reducedMotion="user"` turns the transform off and keeps only
 * the opacity fade. Pass `y={0}` when the subtree contains `position: fixed`
 * elements: a transformed ancestor would become their containing block.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 8,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  return (
    <motion.div
      data-reveal
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay }}
      className={cx(className)}
    >
      {children}
    </motion.div>
  );
}
