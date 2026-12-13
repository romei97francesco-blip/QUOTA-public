import { db } from '../db.js';
import { config } from '../config.js';
import { buildReminderMessages, monthlyReminderMonth } from '../lib/reminders.js';
import { openTransfers } from './balances.js';
import { notifyUsersAndWait } from './push.js';

const SETTING_KEY = 'monthly_reminder_sent';
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

function lastSentMonth(): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(SETTING_KEY) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

function markSent(month: string): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(SETTING_KEY, month);
}

/**
 * Invia il promemoria di fine mese con i debiti ancora aperti. Ritorna true se
 * almeno una notifica è stata consegnata. La chiave in `settings` evita invii
 * duplicati anche dopo un riavvio del server; il mese non viene segnato quando
 * non ci sono iscritti o tutti gli invii falliscono, così il controllo orario
 * può riprovare i fallimenti temporanei.
 */
export async function runMonthlyReminder(now = new Date()): Promise<boolean> {
  const month = monthlyReminderMonth(now, config.timeZone);
  if (!month || lastSentMonth() === month) return false;

  const byCurrency = openTransfers();
  if (byCurrency.length === 0) return false;

  const users = db.prepare('SELECT id, name FROM users').all() as { id: number; name: string }[];
  const messages = buildReminderMessages(byCurrency, users);
  if (messages.size === 0) return false;

  let delivered = 0;
  for (const [userId, payload] of messages) {
    const summary = await notifyUsersAndWait([userId], payload);
    delivered += summary.delivered;
  }

  if (delivered === 0) return false;
  markSent(month);
  return true;
}

/** Avvia il controllo orario; ritorna una funzione per fermarlo. */
export function startMonthlyReminder(): () => void {
  void runMonthlyReminder().catch((err) => console.warn('Promemoria mensile:', err));
  const timer = setInterval(() => {
    void runMonthlyReminder().catch((err) => console.warn('Promemoria mensile:', err));
  }, CHECK_INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * Invia subito il promemoria con i debiti attuali, senza attendere la fine del
 * mese e senza segnare il mese come inviato. Usato dal comando di prova.
 */
export async function sendMonthlyReminderNow(): Promise<
  { userId: number; body: string }[]
> {
  const byCurrency = openTransfers();
  const users = db.prepare('SELECT id, name FROM users').all() as { id: number; name: string }[];
  const messages = buildReminderMessages(byCurrency, users);
  const sent: { userId: number; body: string }[] = [];
  for (const [userId, payload] of messages) {
    await notifyUsersAndWait([userId], payload);
    sent.push({ userId, body: payload.body });
  }
  return sent;
}
