import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocate, computeShares } from './splits.js';

test('equal split sums exactly to the total', () => {
  const shares = computeShares(1000, 'equal', [
    { userId: 1 },
    { userId: 2 },
    { userId: 3 },
  ]);
  assert.deepEqual(
    shares.map((s) => s.shareCents),
    [334, 333, 333],
  );
  assert.equal(
    shares.reduce((a, s) => a + s.shareCents, 0),
    1000,
  );
});

test('allocate distributes leftover cents deterministically', () => {
  assert.deepEqual(allocate(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(allocate(101, [1, 1]), [51, 50]);
});

test('exact split accepts values that add up', () => {
  const shares = computeShares(1234, 'exact', [
    { userId: 1, value: 10 },
    { userId: 2, value: 2.34 },
  ]);
  assert.deepEqual(
    shares.map((s) => s.shareCents),
    [1000, 234],
  );
});

test('exact split rejects values that do not add up', () => {
  assert.throws(
    () =>
      computeShares(1000, 'exact', [
        { userId: 1, value: 5 },
        { userId: 2, value: 4 },
      ]),
    /somma degli importi/,
  );
});

test('percent split validates the sum and distributes cents', () => {
  const shares = computeShares(999, 'percent', [
    { userId: 1, value: 50 },
    { userId: 2, value: 50 },
  ]);
  assert.deepEqual(
    shares.map((s) => s.shareCents),
    [500, 499],
  );
  assert.throws(
    () =>
      computeShares(1000, 'percent', [
        { userId: 1, value: 60 },
        { userId: 2, value: 30 },
      ]),
    /100/,
  );
});

test('shares split weights participants', () => {
  const shares = computeShares(900, 'shares', [
    { userId: 1, value: 2 },
    { userId: 2, value: 1 },
  ]);
  assert.deepEqual(
    shares.map((s) => s.shareCents),
    [600, 300],
  );
});

test('rejects duplicate participants and non-positive amounts', () => {
  assert.throws(() => computeShares(100, 'equal', [{ userId: 1 }, { userId: 1 }]), /duplicato/);
  assert.throws(() => computeShares(0, 'equal', [{ userId: 1 }]), /maggiore di zero/);
});

test('rejects non-finite, negative and fractional inputs', () => {
  assert.throws(() => allocate(100, [Infinity, 1]), /pesi/);
  assert.throws(() => allocate(100, [Number.NaN, 1]), /pesi/);
  assert.throws(() => allocate(100, [-1, 2]), /pesi/);
  assert.throws(() => allocate(100.5, [1, 1]), /Importo/);
  assert.throws(
    () => computeShares(100, 'shares', [{ userId: 1, value: Infinity }, { userId: 2, value: 1 }]),
    /quote/,
  );
});

test('generative: 2..20 people always produce exact safe shares', () => {
  for (let n = 2; n <= 20; n++) {
    const ids = Array.from({ length: n }, (_, index) => index + 1);
    for (const total of [1, 2, 3, 7, 99, 100, 101, 999, 1000, 1001, 123456]) {
      const equal = computeShares(
        total,
        'equal',
        ids.map((userId) => ({ userId })),
      );
      assert.equal(
        equal.reduce((sum, share) => sum + share.shareCents, 0),
        total,
      );

      const weighted = computeShares(
        total,
        'shares',
        ids.map((userId, index) => ({ userId, value: index + 1 })),
      );
      assert.equal(
        weighted.reduce((sum, share) => sum + share.shareCents, 0),
        total,
      );

      for (const share of [...equal, ...weighted]) {
        assert.ok(Number.isSafeInteger(share.shareCents));
        assert.ok(share.shareCents >= 0);
      }
    }
  }
});
