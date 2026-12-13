import { useState } from 'react';
import { cx } from '../lib/cx';
import { useReducedMotion } from '../lib/useReducedMotion';

const SIZE = 56;
const HALF = SIZE / 2;

const FACES: { transform: string; label: string; tone: 'primary' | 'accent' }[] = [
  { transform: `translateZ(${HALF}px)`, label: '€', tone: 'primary' },
  { transform: `rotateY(180deg) translateZ(${HALF}px)`, label: '%', tone: 'accent' },
  { transform: `rotateY(90deg) translateZ(${HALF}px)`, label: '=', tone: 'primary' },
  { transform: `rotateY(-90deg) translateZ(${HALF}px)`, label: '÷', tone: 'accent' },
  { transform: `rotateX(90deg) translateZ(${HALF}px)`, label: 'Q', tone: 'primary' },
  { transform: `rotateX(-90deg) translateZ(${HALF}px)`, label: '•', tone: 'accent' },
];

/**
 * A small solid 3D cube that spins a quarter turn on every tap.
 * Pure CSS 3D (transform only) so it stays cheap on mobile.
 */
export function Cube3D({ className }: { className?: string }) {
  const [rotation, setRotation] = useState(-18);
  const reduced = useReducedMotion();

  return (
    <button
      type="button"
      onClick={() => setRotation((value) => value + 90)}
      aria-label="Cubo 3D — tocca per ruotare"
      className={cx(
        'perspective-600 block shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        className,
      )}
      style={{ width: SIZE, height: SIZE }}
    >
      <span
        className="relative block h-full w-full [transform-style:preserve-3d]"
        style={{
          transform: `rotateX(-18deg) rotateY(${rotation}deg)`,
          transition: reduced ? 'none' : 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {FACES.map((face) => (
          <span
            key={face.transform}
            aria-hidden
            className={cx(
              'absolute inset-0 flex items-center justify-center rounded-md border bg-surface font-display text-xl [backface-visibility:hidden]',
              face.tone === 'primary'
                ? 'border-primary/40 text-primary'
                : 'border-accent/40 text-accent',
            )}
            style={{ transform: face.transform }}
          >
            {face.label}
          </span>
        ))}
      </span>
    </button>
  );
}
