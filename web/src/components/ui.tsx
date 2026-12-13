import {
  forwardRef,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { cx } from '../lib/cx';
import { HeroDecor } from './HeroDecor';

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium tracking-tight transition-[background-color,border-color,color,box-shadow,filter] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-50';

const buttonVariants = {
  primary:
    'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_12px_26px_-14px_rgba(201,242,77,0.75)] hover:bg-primary-hover active:brightness-95',
  secondary:
    'border border-line bg-white/[0.04] text-ink hover:border-line-strong hover:bg-white/[0.07]',
  ghost: 'text-ink-soft hover:bg-white/[0.06] hover:text-ink',
  subtle: 'bg-primary-soft text-primary-ink hover:bg-primary/20',
  danger: 'bg-negative text-negative-foreground hover:brightness-110',
};

const buttonSizes = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children?: ReactNode;
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, block = false, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={cx(buttonBase, buttonVariants[variant], buttonSizes[size], block && 'w-full', className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </motion.button>
  );
});

export const inputClass =
  'w-full rounded-xl border border-line bg-white/[0.04] px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return <input ref={ref} className={cx(inputClass, className)} {...rest} />;
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(inputClass, 'min-h-[90px] resize-y', className)} {...rest} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select ref={ref} className={cx(inputClass, 'pr-9', className)} {...rest}>
        {children}
      </select>
    );
  },
);

export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="label block">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-negative" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Card({
  className,
  children,
  ref,
  glyph,
  decor = true,
  animateDecor = true,
  flat = false,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>;
  /** Optional oversized watermark rendered in the decoration. */
  glyph?: ReactNode;
  /** Set to false for a plain glass panel without the editorial decoration. */
  decor?: boolean;
  /** Set to false to keep the decoration but stop the light sweep. */
  animateDecor?: boolean;
  /** Solid dark panel: no glass gradient or decorative layers. */
  flat?: boolean;
}) {
  return (
    <div
      ref={ref}
      className={cx(
        'relative isolate overflow-hidden rounded-2xl',
        flat ? 'border border-line bg-surface' : 'glass-card',
        !flat && decor && 'hero-ring shadow-lift',
        className,
      )}
      {...rest}
    >
      {/* `contents` keeps the decorative layer out of `divide-y`'s child list
          (no box → no stray border) while still letting it paint behind content. */}
      {decor && (!flat || animateDecor) && (
        <div className="contents">
          <HeroDecor
            glyph={flat ? undefined : glyph}
            sheen={animateDecor}
            plain={flat}
            className="-z-10"
          />
        </div>
      )}
      {children}
    </div>
  );
}

/** A Card whose children animate in, out and when reordered. */
export function AnimatedCard({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const [ref] = useAutoAnimate<HTMLDivElement>({ duration: 220, easing: 'ease-out' });
  return (
    <Card ref={ref} className={className} {...rest}>
      {children}
    </Card>
  );
}

type BadgeTone = 'neutral' | 'primary' | 'accent' | 'positive' | 'negative';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'border-line bg-white/[0.04] text-ink-soft',
  primary: 'border-primary/30 bg-primary-soft text-primary-ink',
  accent: 'border-accent/30 bg-accent-soft text-accent-ink',
  positive: 'border-positive/30 bg-positive-soft text-positive',
  negative: 'border-negative/30 bg-negative-soft text-negative',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em]',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('h-5 w-5 animate-spin text-primary', className)} aria-hidden />;
}

export function LoadingBlock({ label = 'Caricamento…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cx(
        'animate-shimmer rounded-xl bg-[linear-gradient(90deg,var(--color-line)_25%,var(--color-surface-muted)_50%,var(--color-line)_75%)] bg-[length:200%_100%]',
        className,
      )}
      aria-hidden
    />
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <AlertCircle className="h-8 w-8 text-negative" aria-hidden />
      <p className="text-sm text-ink-soft">{message ?? 'Qualcosa è andato storto.'}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Riprova
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-white/[0.02] px-6 py-10 text-center">
      {icon && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mb-1"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-muted animate-float-slow">
            {icon}
          </div>
        </motion.div>
      )}
      <p className="font-display text-xl text-ink">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}) {
  // `layoutId` deve essere univoco per istanza: se due `Segmented` fossero montati
  // insieme, un id fisso farebbe animare la pillola da uno all'altro.
  const pillId = useId();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex w-full rounded-xl border border-line bg-white/[0.03] p-1"
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'relative flex-1 rounded-lg px-3 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              active ? 'text-primary-foreground' : 'text-muted hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-pill-${pillId}`}
                className="absolute inset-0 rounded-lg bg-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-4xl leading-[0.95] text-balance text-ink sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
