import { JSDOM } from 'jsdom';

/**
 * Registra un DOM minimo (jsdom) sui global di Node, così i test di componente
 * possono usare `@testing-library/react` con il runner `tsx --test`.
 *
 * Va importato come primo modulo del file di test: gli import ES vengono
 * valutati in ordine, quindi il DOM esiste prima che Testing Library venga
 * caricata.
 */
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});

const { window } = dom;

function define(name: string, value: unknown) {
  try {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  } catch {
    // Alcuni global di Node sono read-only: se non si possono ridefinire,
    // lasciamo quello nativo.
  }
}

define('window', window);
define('document', window.document);
define('navigator', window.navigator);
define('HTMLElement', window.HTMLElement);
define('HTMLInputElement', window.HTMLInputElement);
define('HTMLButtonElement', window.HTMLButtonElement);
define('Node', window.Node);
define('Event', window.Event);
define('MouseEvent', window.MouseEvent);
define('KeyboardEvent', window.KeyboardEvent);
define('getComputedStyle', window.getComputedStyle.bind(window));
define('requestAnimationFrame', window.requestAnimationFrame.bind(window));
define('cancelAnimationFrame', window.cancelAnimationFrame.bind(window));
define('MutationObserver', window.MutationObserver);
define('IS_REACT_ACT_ENVIRONMENT', true);

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
