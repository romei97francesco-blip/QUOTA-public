import { useEffect } from 'react';

/** Sotto queste soglie la differenza è la UI del browser (barra URL), non la tastiera. */
const LAYOUT_SHRINK_THRESHOLD = 80;
const KEYBOARD_THRESHOLD = 120;

export interface KeyboardMetrics {
  /**
   * Altezza del layout viewport (`document.documentElement.clientHeight`).
   * È il riferimento di `position: fixed`: su iOS non si riduce con la
   * tastiera, mentre `window.innerHeight` sì (riflette il visual viewport).
   */
  layoutHeight: number;
  /** Altezza del visual viewport (`visualViewport.height`). */
  visualHeight: number;
  /** Scostamento del visual viewport dal layout viewport (scroll della pagina). */
  offsetTop?: number;
  /** Altezza di riferimento senza tastiera, conservata tra le misure. */
  baseline: number;
  /** Scala del visual viewport (pinch zoom). */
  scale: number;
}

export interface KeyboardState {
  /** Di quanto alzare gli elementi ancorati in basso. */
  shift: number;
  /** Se la tastiera virtuale è aperta. */
  open: boolean;
  /** Baseline da riusare alla misura successiva. */
  baseline: number;
}

/**
 * Calcola lo spostamento da applicare agli elementi ancorati in basso.
 *
 * Con `interactive-widget=resizes-visual` (impostato nel viewport meta) il
 * layout viewport non si restringe: la tastiera copre la parte bassa e va
 * compensata con `layoutHeight - visualHeight`. Con `resizes-content` il
 * layout viewport si restringe già, quindi non serve compensare (`shift = 0`).
 * Su iOS il layout viewport non si restringe mai: `layoutHeight` resta pieno
 * e lo spostamento è l'altezza della tastiera. In tutti i casi `open` dice se
 * la tastiera è visibile.
 */
export function keyboardState({
  layoutHeight,
  visualHeight,
  offsetTop = 0,
  baseline,
  scale,
}: KeyboardMetrics): KeyboardState {
  // Il pinch zoom restringe il visual viewport ma non è una tastiera.
  if (scale > 1.01) return { shift: 0, open: false, baseline };

  const layoutShrank = baseline - layoutHeight > LAYOUT_SHRINK_THRESHOLD;
  const shift = layoutShrank
    ? 0
    : Math.max(0, Math.round(layoutHeight - offsetTop - visualHeight));
  const open = layoutShrank || shift > KEYBOARD_THRESHOLD;

  return {
    shift,
    open,
    // Solo a tastiera chiusa la baseline può cambiare (barra URL, rotazione).
    baseline: open ? baseline : Math.max(layoutHeight, visualHeight),
  };
}

/**
 * Tiene aggiornati `--kb-inset` (px) e `data-keyboard` su `<html>`.
 *
 * `--kb-inset` è lo spazio da lasciare sopra la tastiera per gli elementi
 * `fixed` ancorati in basso; `data-keyboard` attiva le regole CSS che li
 * riposizionano. Va montato una sola volta, a livello di app.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const root = document.documentElement;
    // Il layout viewport (riferimento di `position: fixed`) non si riduce con
    // la tastiera su iOS: usiamo `clientHeight`, non `window.innerHeight`.
    let baseline = Math.max(root.clientHeight, viewport.height);
    let frame = 0;
    let lastShift = -1;
    let lastOpen: boolean | null = null;

    const measure = () => {
      frame = 0;
      const next = keyboardState({
        layoutHeight: root.clientHeight,
        visualHeight: viewport.height,
        offsetTop: viewport.offsetTop,
        baseline,
        scale: viewport.scale,
      });
      baseline = next.baseline;
      // `visualViewport.scroll` scatta a ogni frame di scroll: scrivi solo
      // quando il valore cambia davvero.
      if (next.shift !== lastShift) {
        lastShift = next.shift;
        root.style.setProperty('--kb-inset', `${next.shift}px`);
      }
      if (next.open !== lastOpen) {
        lastOpen = next.open;
        root.dataset.keyboard = next.open ? 'true' : 'false';
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    // Su iOS gli eventi di `visualViewport` non sono sempre puntuali: al focus
    // di un campo rimisuriamo su più frame per cogliere la tastiera che sale.
    const onFocusChange = () => {
      schedule();
      window.setTimeout(schedule, 120);
      window.setTimeout(schedule, 320);
    };

    measure();
    viewport.addEventListener('resize', schedule);
    viewport.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', schedule);
      viewport.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
      root.style.removeProperty('--kb-inset');
      delete root.dataset.keyboard;
    };
  }, []);
}
