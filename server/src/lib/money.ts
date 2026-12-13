import { HttpError } from './errors.js';

/** Converts a major-unit amount (e.g. 12.5) to integer cents, rejecting sub-cent precision. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) throw new HttpError(400, 'Importo non valido');
  const cents = Math.round(amount * 100);
  if (Math.abs(amount * 100 - cents) > 1e-6) {
    throw new HttpError(400, 'L\u2019importo pu\u00f2 avere al massimo due decimali');
  }
  if (cents <= 0) throw new HttpError(400, 'L\u2019importo deve essere maggiore di zero');
  if (cents > 100_000_000) throw new HttpError(400, 'Importo troppo grande');
  return cents;
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}
