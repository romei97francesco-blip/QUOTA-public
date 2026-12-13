import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simplifyDebts } from './debts.js';

test('settles a simple two-person debt', () => {
  const transfers = simplifyDebts([
    { userId: 1, netCents: -1250 },
    { userId: 2, netCents: 1250 },
  ]);
  assert.deepEqual(transfers, [{ fromUserId: 1, toUserId: 2, amountCents: 1250 }]);
});

test('settles a group with multiple creditors', () => {
  const transfers = simplifyDebts([
    { userId: 1, netCents: -6000 },
    { userId: 2, netCents: 2000 },
    { userId: 3, netCents: 4000 },
  ]);
  assert.equal(
    transfers.reduce((a, t) => a + t.amountCents, 0),
    6000,
  );
  const paidBy = (id: number) =>
    transfers.filter((t) => t.fromUserId === id).reduce((a, t) => a + t.amountCents, 0);
  assert.equal(paidBy(1), 6000);
});

test('returns no transfers when everyone is even', () => {
  assert.deepEqual(
    simplifyDebts([
      { userId: 1, netCents: 0 },
      { userId: 2, netCents: 0 },
    ]),
    [],
  );
});
