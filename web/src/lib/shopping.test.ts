import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoriesFor, guessCategory } from './shopping';

test('categoriesFor include le categorie personalizzate dello spazio', () => {
  const categories = categoriesFor([{ category: 'animali' }, { category: 'produce' }]);
  const ids = categories.map((category) => category.id);
  // B1: una categoria non predefinita (es. «Animali») deve comparire una volta.
  assert.ok(ids.includes('animali'));
  assert.equal(ids.filter((id) => id === 'produce').length, 1);
  assert.equal(ids.filter((id) => id === 'animali').length, 1);
});

test('guessCategory non confonde tovaglioli e sacchetti con verdura o surgelati', () => {
  // B4: falsi abbinamenti per sottostringa («aglio» in «tovaglioli»,
  // «congelat» in «sacchetti per congelatore»).
  assert.equal(guessCategory('Tovaglioli'), 'home');
  assert.equal(guessCategory('Sacchetti per congelatore'), 'home');
  assert.equal(guessCategory('Sacchetti secco con lacci'), 'home');
  // I prodotti davvero surgelati restano tali.
  assert.equal(guessCategory('Pizze surgelate'), 'frozen');
  // L'ortaggio «Aglio» non deve essere confuso con «tovaglioli».
  assert.equal(guessCategory('Aglio'), 'produce');
  // «Crocchette» resta nella categoria generica, non in Verdura.
  assert.equal(guessCategory('Crocchette'), 'other');
});
