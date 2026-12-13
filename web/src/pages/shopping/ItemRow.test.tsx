import '../../test/setup-dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ShoppingItem } from '../../lib/types';
import { ItemRow } from './ItemRow';

function makeItem(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
  return {
    id: 1,
    name: 'Latte',
    quantity: '',
    category: 'dairy',
    checked: false,
    needed: true,
    assignedTo: null,
    createdAt: '',
    updatedAt: '',
    checkedAt: null,
    ...overrides,
  };
}

test('ItemRow: il click sul prodotto chiama onToggle', () => {
  let toggled = 0;
  render(
    <ItemRow
      item={makeItem()}
      members={[]}
      onToggle={() => {
        toggled += 1;
      }}
      onMenu={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Segna Latte come preso' }));
  assert.equal(toggled, 1);
  cleanup();
});

test('ItemRow: in modalità catalogo distingue aggiungi e rimuovi', () => {
  const { rerender } = render(
    <ItemRow
      item={makeItem({ needed: false })}
      members={[]}
      onToggle={() => {}}
      onMenu={() => {}}
      mode="catalog"
    />,
  );
  assert.ok(screen.getByRole('button', { name: 'Aggiungi Latte alla lista' }));

  rerender(
    <ItemRow
      item={makeItem({ needed: true })}
      members={[]}
      onToggle={() => {}}
      onMenu={() => {}}
      mode="catalog"
    />,
  );
  assert.ok(screen.getByRole('button', { name: 'Rimuovi Latte dalla lista' }));
  cleanup();
});
