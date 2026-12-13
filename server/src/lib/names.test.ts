import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeNameKey } from './names.js';

test('normalizeNameKey folds case, accents and Unicode forms', () => {
  assert.equal(normalizeNameKey('CAFFÈ'), 'caffè');
  assert.equal(normalizeNameKey('caffè'), 'caffè');
  assert.equal(normalizeNameKey('  Caffè   '), 'caffè');
  // Forma decomposta (e + accento combinante) equivalente a "caffè".
  assert.equal(normalizeNameKey('caffe\u0300'), 'caffè');
  assert.equal(normalizeNameKey('Sacchetti  per   congelatore'), 'sacchetti per congelatore');
});
