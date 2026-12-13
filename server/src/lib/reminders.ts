import { formatCents } from './money.js';
import { daysInMonth, monthKeyOf, zonedParts } from './time.js';

export interface ReminderTransfer {
  fromUserId: number;
  toUserId: number;
  amountCents: number;
}

export interface ReminderCurrencyTransfers {
  currency: string;
  transfers: ReminderTransfer[];
}

export interface ReminderUser {
  id: number;
  name: string;
}

export interface ReminderPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Ora locale a partire dalla quale parte il promemoria di fine mese. */
export const REMINDER_HOUR = 18;

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Restituisce la chiave del mese per cui inviare il promemoria, oppure null.
 * Il promemoria parte l'ultimo giorno del mese dalle 18:00; se il server era
 * spento, viene recuperato la mattina del primo giorno del mese successivo.
 *
 * Quando `timeZone` è indicato, i confini di mese sono calcolati nella data
 * civile di quel fuso (es. Europe/Rome) invece che nel fuso del processo: così
 * "ieri" non diventa "24 ore fa" e il cambio d'ora non sposta il promemoria.
 */
export function monthlyReminderMonth(now: Date, timeZone?: string): string | null {
  if (!timeZone) {
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    if (now.getDate() === lastDay && now.getHours() >= REMINDER_HOUR) {
      return monthKey(now);
    }
    if (now.getDate() === 1 && now.getHours() < 12) {
      return monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    }
    return null;
  }

  const { year, month, day, hour } = zonedParts(now, timeZone);
  const lastDay = daysInMonth(year, month);
  if (day === lastDay && hour >= REMINDER_HOUR) {
    return monthKeyOf(year, month);
  }
  if (day === 1 && hour < 12) {
    const previous = new Date(Date.UTC(year, month - 2, 1));
    return monthKeyOf(previous.getUTCFullYear(), previous.getUTCMonth() + 1);
  }
  return null;
}

/**
 * Costruisce una notifica per ogni utente coinvolto in un debito aperto.
 * Il debitore legge quanto deve e a chi, il creditore chi gli deve quanto.
 */
export function buildReminderMessages(
  byCurrency: ReminderCurrencyTransfers[],
  users: ReminderUser[],
): Map<number, ReminderPayload> {
  const names = new Map(users.map((user) => [user.id, user.name]));
  const lines = new Map<number, string[]>();

  const add = (userId: number, line: string) => {
    const list = lines.get(userId);
    if (list) list.push(line);
    else lines.set(userId, [line]);
  };

  for (const { currency, transfers } of byCurrency) {
    for (const transfer of transfers) {
      const from = names.get(transfer.fromUserId) ?? 'un membro';
      const to = names.get(transfer.toUserId) ?? 'un membro';
      const amount = `${formatCents(transfer.amountCents)} ${currency}`;
      add(transfer.fromUserId, `Devi ${amount} a ${to}`);
      add(transfer.toUserId, `${from} ti deve ${amount}`);
    }
  }

  const messages = new Map<number, ReminderPayload>();
  for (const [userId, parts] of lines) {
    messages.set(userId, {
      title: 'Promemoria di fine mese',
      body: `${parts.join('. ')}.`,
      url: '/',
      tag: 'monthly-reminder',
    });
  }
  return messages;
}
