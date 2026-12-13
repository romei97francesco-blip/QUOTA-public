import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysInMonth, todayInZone, zonedParts } from './time.js';

test('todayInZone conserva la data civile del fuso scelto', () => {
  // 2026-01-31 23:30 UTC = 2026-02-01 00:30 a Roma.
  const instant = new Date('2026-01-31T23:30:00Z');
  assert.equal(todayInZone(instant, 'Europe/Rome'), '2026-02-01');
  assert.equal(todayInZone(instant, 'UTC'), '2026-01-31');
});

test('todayInZone non tratta ieri come esattamente 24 ore fa', () => {
  // Mezzanotte civile a Roma durante l'ora legale (UTC+2).
  const instant = new Date('2026-07-14T22:00:00Z');
  assert.equal(todayInZone(instant, 'Europe/Rome'), '2026-07-15');
  assert.equal(todayInZone(instant, 'UTC'), '2026-07-14');
});

test('zonedParts normalizza la mezzanotte e restituisce i componenti', () => {
  const parts = zonedParts(new Date('2026-03-01T00:00:00Z'), 'UTC');
  assert.deepEqual(parts, { year: 2026, month: 3, day: 1, hour: 0 });
});

test('daysInMonth gestisce febbraio bisestile e non', () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(daysInMonth(2026, 1), 31);
  assert.equal(daysInMonth(2026, 4), 30);
});
