import { cx } from '../lib/cx';

const sizes = {
  sm: 'h-8 w-8 rounded-lg text-lg',
  md: 'h-10 w-10 rounded-xl text-2xl',
  lg: 'h-14 w-14 rounded-2xl text-4xl',
};

/**
 * The Quota mark: a lime tile with a serif Q, tilted a few degrees and set on
 * a hard offset shadow. Decorative — always pair it with the "Quota" wordmark.
 */
export function Logo({ size = 'md', className }: { size?: keyof typeof sizes; className?: string }) {
  return (
    <span className={cx('relative inline-flex shrink-0', className)} aria-hidden>
      <span
        className={cx(
          'relative flex items-center justify-center bg-primary font-display leading-none text-primary-foreground shadow-[3px_3px_0_0_rgba(0,0,0,0.6)] ring-1 ring-white/25',
          sizes[size],
        )}
        style={{ transform: 'rotate(-6deg)' }}
      >
        Q
      </span>
    </span>
  );
}
