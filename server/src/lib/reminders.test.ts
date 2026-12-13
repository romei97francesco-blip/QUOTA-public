import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReminderMessages, monthlyReminderMonth } from './reminders.js';

test('il promemoria parte l\u2019ultimo giorno del mese dalle 18:00', () => {
  assert.equal(monthlyReminderMonth(new Date(2026, 0, 31, 18, 0)), '2026-01');
  assert.equal(monthlyReminderMonth(new Date(2026, 0, 31, 23, 59)), '2026-01');
  assert.equal(monthlyReminderMonth(new Date(2026, 0, 31, 17, 59)), null);
});

test('il promemoria non parte a metà mese', () => {
  assert.equal(monthlyReminderMonth(new Date(2026, 0, 15, 20, 0)), null);
});

test('il promemoria recupera il mese precedente la mattina del primo giorno', () => {
  assert.equal(monthlyReminderMonth(new Date(2026, 1, 1, 9, 0)), '2026-01');
  assert.equal(monthlyReminderMonth(new Date(2026, 1, 1, 12, 0)), null);
});

test('il promemoria gestisce febbraio e il cambio d\u2019anno', () => {
  assert.equal(monthlyReminderMonth(new Date(2024, 1, 29, 18, 0)), '2024-02');
  assert.equal(monthlyReminderMonth(new Date(2026, 0, 1, 9, 0)), '2025-12');
});

test('costruisce una notifica per debitore e creditore', () => {
  const messages = buildReminderMessages(
    [
      {
        currency: 'EUR',
        transfers: [{ fromUserId: 1, toUserId: 2, amountCents: 1250 }],
      },
    ],
    [
      { id: 1, name: 'Luca' },
      { id: 2, name: 'Mario' },
    ],
  );

  assert.equal(messages.size, 2);
  assert.equal(messages.get(1)?.body, 'Devi 12,50 EUR a Mario.');
  assert.equal(messages.get(2)?.body, 'Luca ti deve 12,50 EUR.');
  assert.equal(messages.get(1)?.tag, 'monthly-reminder');
});

test('aggrega più debiti e valute nella stessa notifica', () => {
  const messages = buildReminderMessages(
    [
      {
        currency: 'EUR',
        transfers: [
          { fromUserId: 1, toUserId: 2, amountCents: 1000 },
          { fromUserId: 1, toUserId: 3, amountCents: 500 },
        ],
      },
      {
        currency: 'USD',
        transfers: [{ fromUserId: 3, toUserId: 1, amountCents: 200 }],
      },
    ],
    [
      { id: 1, name: 'Luca' },
      { id: 2, name: 'Mario' },
      { id: 3, name: 'Anna' },
    ],
  );

  assert.equal(messages.get(1)?.body, 'Devi 10,00 EUR a Mario. Devi 5,00 EUR a Anna. Anna ti deve 2,00 USD.');
  assert.equal(messages.get(2)?.body, 'Luca ti deve 10,00 EUR.');
  assert.equal(messages.get(3)?.body, 'Luca ti deve 5,00 EUR. Devi 2,00 USD a Luca.');
});

test('senza debiti non produce notifiche', () => {
  assert.equal(buildReminderMessages([], [{ id: 1, name: 'Luca' }]).size, 0);
});

// C11 — il promemoria usa la data civile del fuso configurato, non quella del
// processo. Gli istanti sono espressi in UTC per rendere il test indipendente
// dal fuso della macchina che esegue i test.
test('C11: il promemoria rispetta il fuso Europe/Rome a fine mese', () => {
  // 2026-01-31 17:30 UTC = 18:30 a Roma (CET): parte in Italia, non in UTC.
  const instant = new Date('2026-01-31T17:30:00Z');
  assert.equal(monthlyReminderMonth(instant, 'Europe/Rome'), '2026-01');
  assert.equal(monthlyReminderMonth(instant, 'UTC'), null);
});

test('C11: il promemoria recupera il mese precedente a mezzanotte civile', () => {
  // 2026-02-28 23:30 UTC = 2026-03-01 00:30 a Roma: è il primo giorno.
  const instant = new Date('2026-02-28T23:30:00Z');
  assert.equal(monthlyReminderMonth(instant, 'Europe/Rome'), '2026-02');
  assert.equal(monthlyReminderMonth(instant, 'UTC'), '2026-02');
});

test('C11: il promemoria gestisce il 29 febbraio bisestile nel fuso', () => {
  // 2024-02-29 18:00 UTC = 19:00 a Roma (CET).
  assert.equal(monthlyReminderMonth(new Date('2024-02-29T18:00:00Z'), 'Europe/Rome'), '2024-02');
});

test('C11: il cambio d’ora non sposta il confine di mese', () => {
  // 2026-10-24 22:30 UTC = 2026-10-25 00:30 a Roma (CEST, UTC+2).
  const instant = new Date('2026-10-24T22:30:00Z');
  assert.equal(monthlyReminderMonth(instant, 'Europe/Rome'), null);
  assert.equal(monthlyReminderMonth(instant, 'UTC'), null);
});
