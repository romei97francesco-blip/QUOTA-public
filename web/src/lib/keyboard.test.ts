import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyboardState } from './keyboard';

test('tastiera chiusa: nessuno spostamento', () => {
  const state = keyboardState({ layoutHeight: 800, visualHeight: 800, baseline: 800, scale: 1 });
  assert.equal(state.shift, 0);
  assert.equal(state.open, false);
});

test('resizes-visual: compensa l’altezza della tastiera', () => {
  const state = keyboardState({ layoutHeight: 800, visualHeight: 500, baseline: 800, scale: 1 });
  assert.equal(state.shift, 300);
  assert.equal(state.open, true);
});

test('iOS: il layout viewport resta pieno, compensa comunque la tastiera', () => {
  // Su iOS `window.innerHeight` si riduce ma `clientHeight` no: il layout
  // viewport resta 800, quindi lo spostamento è l’altezza della tastiera.
  const state = keyboardState({ layoutHeight: 800, visualHeight: 500, baseline: 800, scale: 1 });
  assert.equal(state.shift, 300);
  assert.equal(state.open, true);
});

test('offsetTop: la pagina scorsa riduce lo spazio da compensare', () => {
  const state = keyboardState({
    layoutHeight: 800,
    visualHeight: 500,
    offsetTop: 100,
    baseline: 800,
    scale: 1,
  });
  assert.equal(state.shift, 200);
  assert.equal(state.open, true);
});

test('resizes-content: il layout è già ridotto, nessuna compensazione', () => {
  const state = keyboardState({ layoutHeight: 500, visualHeight: 500, baseline: 800, scale: 1 });
  assert.equal(state.shift, 0);
  assert.equal(state.open, true);
});

test('barra URL: differenza piccola, non è una tastiera', () => {
  const state = keyboardState({ layoutHeight: 744, visualHeight: 744, baseline: 800, scale: 1 });
  assert.equal(state.shift, 0);
  assert.equal(state.open, false);
  assert.equal(state.baseline, 744);
});

test('pinch zoom: non è una tastiera', () => {
  const state = keyboardState({ layoutHeight: 800, visualHeight: 400, baseline: 800, scale: 2 });
  assert.equal(state.shift, 0);
  assert.equal(state.open, false);
});
