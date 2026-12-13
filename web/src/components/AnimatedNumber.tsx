import NumberFlow from '@number-flow/react';
import { cx } from '../lib/cx';

/**
 * Animated currency value (in cents) rendered with an odometer effect.
 * NumberFlow automatically respects the user's reduced-motion preference.
 */
export function AnimatedNumber({
  value,
  currency,
  signed = false,
  className,
}: {
  value: number;
  currency: string;
  signed?: boolean;
  className?: string;
}) {
  return (
    <NumberFlow
      value={value / 100}
      locales="it-IT"
      format={{
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay: signed ? 'exceptZero' : 'auto',
      }}
      className={cx('tnum', className)}
      respectMotionPreference
    />
  );
}
