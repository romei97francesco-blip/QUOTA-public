import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { cx } from '../lib/cx';
import { useReducedMotion } from '../lib/useReducedMotion';

const IDLE_TRANSITION = 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)';
const ACTIVE_TRANSITION = 'transform 0.12s ease-out';

/**
 * Wraps content in a 3D card that reacts to the pointer.
 *
 * - Desktop: the card tilts toward the cursor on hover.
 * - Touch: tapping (or dragging) tilts the card toward the finger and springs
 *   back on release, with a specular glare that tracks the touch point.
 *
 * The transform is driven by CSS custom properties written straight to the DOM
 * node (no React state, no re-render) and only ever animates `transform` /
 * `opacity`, so it stays smooth on mobile. Disabled under reduced motion.
 */
export function TiltCard({
  children,
  className,
  max = 7,
  glare = true,
  radius = '1.5rem',
}: {
  children: ReactNode;
  className?: string;
  max?: number;
  glare?: boolean;
  radius?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const pressed = useRef(false);
  const latest = useRef({ x: 0, y: 0, scale: 1 });
  const reduced = useReducedMotion();

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  function flush() {
    frame.current = null;
    const el = ref.current;
    if (!el) return;
    const { x, y, scale } = latest.current;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = (x - rect.left) / rect.width - 0.5;
    const py = (y - rect.top) / rect.height - 0.5;
    el.style.setProperty('--tilt-x', `${(-py * max).toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${(px * max).toFixed(2)}deg`);
    el.style.setProperty('--glare-x', `${((px + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${((py + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--tilt-scale', `${scale}`);
  }

  function schedule(x: number, y: number, scale: number) {
    latest.current = { x, y, scale };
    if (frame.current === null) frame.current = requestAnimationFrame(flush);
  }

  function activate() {
    const el = ref.current;
    if (!el) return;
    el.style.transition = ACTIVE_TRANSITION;
    el.style.willChange = 'transform';
    el.style.setProperty('--glare-opacity', '1');
  }

  function reset() {
    const el = ref.current;
    pressed.current = false;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    if (!el) return;
    el.style.transition = IDLE_TRANSITION;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--tilt-scale', '1');
    el.style.setProperty('--glare-opacity', '0');
    el.style.willChange = '';
  }

  function handleDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (reduced) return;
    pressed.current = true;
    activate();
    if (event.pointerType !== 'mouse') {
      schedule(event.clientX, event.clientY, 1.04);
    }
  }

  function handleMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (reduced) return;
    if (event.pointerType === 'mouse') {
      activate();
      schedule(event.clientX, event.clientY, 1);
    } else if (pressed.current) {
      schedule(event.clientX, event.clientY, 1.04);
    }
  }

  return (
    <div
      ref={ref}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={reset}
      onPointerCancel={reset}
      onPointerLeave={reset}
      className={cx('relative', className)}
      style={{
        borderRadius: radius,
        transform:
          'perspective(1000px) rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg)) scale(var(--tilt-scale, 1))',
        transformStyle: 'preserve-3d',
        transition: IDLE_TRANSITION,
      }}
    >
      {children}
      {glare && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: 'inherit',
            background:
              'radial-gradient(circle at var(--glare-x, 50%) var(--glare-y, 50%), rgba(255,255,255,0.16), transparent 55%)',
            opacity: 'var(--glare-opacity, 0)',
            transition: 'opacity 0.35s ease',
          }}
        />
      )}
    </div>
  );
}
