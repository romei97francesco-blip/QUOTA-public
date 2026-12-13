import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocate, previewShares, seedValues } from './split';

test('allocate conserva il totale e distribuisce i resti', () => {
  assert.deepEqual(allocate(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(allocate(101, [1, 1]), [51, 50]);
  assert.equal(
    allocate(1000, [1, 1, 1]).reduce((acc, value) => acc + value, 0),
    1000,
  );
});

test('previewShares equal non perde centesimi su 0,01 € e 10,01 €', () => {
  const one = previewShares({
    amountCents: 1,
    splitType: 'equal',
    participantIds: [1, 2],
    values: {},
    currency: 'EUR',
  });
  assert.equal(one.error, null);
  assert.equal((one.shares.get(1) ?? 0) + (one.shares.get(2) ?? 0), 1);

  const big = previewShares({
    amountCents: 1001,
    splitType: 'equal',
    participantIds: [1, 2],
    values: {},
    currency: 'EUR',
  });
  assert.equal(big.error, null);
  assert.equal((big.shares.get(1) ?? 0) + (big.shares.get(2) ?? 0), 1001);
});

test('previewShares percent gestisce 33,34/33,33/33,33 su 0,03 €', () => {
  const preview = previewShares({
    amountCents: 3,
    splitType: 'percent',
    participantIds: [1, 2, 3],
    values: { 1: '33.34', 2: '33.33', 3: '33.33' },
    currency: 'EUR',
  });
  assert.equal(preview.error, null);
  assert.equal(
    [1, 2, 3].reduce((acc, id) => acc + (preview.shares.get(id) ?? 0), 0),
    3,
  );
});

test('previewShares exact rifiuta una somma diversa dal totale', () => {
  const preview = previewShares({
    amountCents: 1000,
    splitType: 'exact',
    participantIds: [1, 2],
    values: { 1: '5', 2: '4' },
    currency: 'EUR',
  });
  assert.ok(preview.error);
});

test('previewShares shares richiede pesi positivi', () => {
  const preview = previewShares({
    amountCents: 1000,
    splitType: 'shares',
    participantIds: [1, 2],
    values: { 1: '1', 2: '0' },
    currency: 'EUR',
  });
  assert.ok(preview.error);
});

test('seedValues percent somma sempre a 100', () => {
  for (const count of [2, 3, 7]) {
    const ids = Array.from({ length: count }, (_, index) => index + 1);
    const seeded = seedValues('percent', ids, 1000, {});
    const sum = ids.reduce((acc, id) => acc + Number(seeded[id]), 0);
    assert.ok(Math.abs(sum - 100) <= 0.01, `somma ${sum} per ${count} persone`);
  }
});
