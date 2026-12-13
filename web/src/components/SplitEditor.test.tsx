import '../test/setup-dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanup, render, screen } from '@testing-library/react';
import type { PublicUser } from '../lib/types';
import { SplitEditor } from './SplitEditor';

const members: PublicUser[] = [
  { id: 1, name: 'Anna', username: 'anna', color: '#c9f24d' },
  { id: 2, name: 'Bruno', username: 'bruno', color: '#8f7dff' },
];

test('SplitEditor: la divisione equa mostra una quota per persona', () => {
  render(
    <SplitEditor
      members={members}
      currentUserId={1}
      currency="EUR"
      amountCents={1000}
      splitType="equal"
      onSplitTypeChange={() => {}}
      selected={{ 1: true, 2: true }}
      onSelectedChange={() => {}}
      values={{}}
      onValuesChange={() => {}}
    />,
  );
  // 10,00 € diviso in due: 5,00 € ciascuno.
  assert.equal(screen.getAllByText(/5,00/).length, 2);
  cleanup();
});

test('SplitEditor: una percentuale che non somma a 100 mostra un errore', () => {
  render(
    <SplitEditor
      members={members}
      currentUserId={1}
      currency="EUR"
      amountCents={1000}
      splitType="percent"
      onSplitTypeChange={() => {}}
      selected={{ 1: true, 2: true }}
      onSelectedChange={() => {}}
      values={{ 1: '60', 2: '30' }}
      onValuesChange={() => {}}
    />,
  );
  assert.ok(screen.getByRole('alert'));
  cleanup();
});
