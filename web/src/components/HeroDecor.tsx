import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

/**
 * Decorative layers for the editorial hero panels: two soft radial glows, a
 * faint grid, an oversized watermark and a slow light sweep.
 *
 * Purely decorative and non-interactive. Kept cheap: no backdrop-filter, no
 * blend modes, only transform/opacity motion. Drop it inside a panel that
 * already has `relative overflow-hidden` and a rounded radius.
 */
export function HeroDecor({
  glyph,
  className,
  sheen = true,
  plain = false,
}: {
  /** Optional oversized watermark: a string glyph or a decorative React node. */
  glyph?: ReactNode;
  className?: string;
  /** Slow light sweep across the panel. Disable on dense lists. */
  sheen?: boolean;
  /** Render only the light sweep, without glows, grid or watermark. */
  plain?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cx(
        'pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]',
        className,
      )}
    >
      {!plain && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(110%_120%_at_0%_0%,rgba(201,242,77,0.12),transparent_55%),radial-gradient(110%_120%_at_100%_100%,rgba(143,125,255,0.14),transparent_55%)]" />
          <div className="absolute inset-0 opacity-[0.2] [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_20%_0%,black,transparent_70%)]" />
          {glyph && (
            <div className="absolute -right-10 -bottom-12 flex h-[15rem] w-[15rem] items-center justify-center select-none [mask-image:radial-gradient(circle_at_58%_42%,black_18%,transparent_72%)]">
              {typeof glyph === 'string' ? (
                <span className="font-display text-[11rem] leading-none text-white/[0.035]">{glyph}</span>
              ) : (
                glyph
              )}
            </div>
          )}
        </>
      )}
      {sheen && (
        <div className="absolute inset-y-0 left-0 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
      )}
    </div>
  );
}
