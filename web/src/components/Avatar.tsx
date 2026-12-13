import { cx } from '../lib/cx';
import { initials, readableText } from '../lib/format';
import type { PublicUser } from '../lib/types';

const sizes = {
  xs: 'h-6 w-6 text-[9px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-16 w-16 text-lg',
};

export function Avatar({
  user,
  size = 'md',
  className,
}: {
  user: Pick<PublicUser, 'name' | 'color'>;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      title={user.name}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-mono font-semibold uppercase tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
        sizes[size],
        className,
      )}
      style={{ backgroundColor: user.color, color: readableText(user.color) }}
      aria-hidden="true"
    >
      {initials(user.name)}
    </span>
  );
}
