import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencySymbol, parseAmount, toCents } from './format';

test('currencySymbol usa la valuta reale e non sempre l’euro', () => {
  assert.equal(currencySymbol('EUR'), '€');
  // C9: prima il simbolo era fisso a €; USD e CHF devono mostrare la loro valuta.
  assert.notEqual(currencySymbol('USD'), '€');
  assert.notEqual(currencySymbol('CHF'), '€');
  assert.match(currencySymbol('USD'), /USD|\$/);
  assert.match(currencySymbol('CHF'), /CHF/);
});

test('parseAmount accetta virgola e punto e rifiuta input ambigui', () => {
  assert.equal(parseAmount('12,34'), 12.34);
  assert.equal(parseAmount('12.34'), 12.34);
  assert.equal(parseAmount(' 7 '), 7);
  assert.equal(parseAmount('0,01'), 0.01);
  // Migliaia e tre decimali sono ambigui: meglio rifiutarli che indovinare.
  assert.equal(parseAmount('1.234'), null);
  assert.equal(parseAmount('12,345'), null);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-3'), null);
});

test('toCents converte in centesimi interi', () => {
  assert.equal(toCents(12.34), 1234);
  assert.equal(toCents(0.01), 1);
  assert.equal(toCents(0.1 + 0.2), 30);
});
