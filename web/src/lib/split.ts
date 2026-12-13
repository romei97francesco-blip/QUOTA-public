import { formatMoney, parseAmount } from './format';
import {
  computeShares as computeSharesCore,
  distribute,
  type SplitErrorCode,
  type SplitType,
} from '../../../shared/splits';

export type { SplitType };

/** Distributes integer cents proportionally, keeping the total exact. */
export function allocate(totalCents: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  if (!(sum > 0) || totalCents <= 0) return weights.map(() => 0);
  return distribute(totalCents, weights);
}

export interface SplitPreview {
  shares: Map<number, number>;
  error: string | null;
  helper: string | null;
}

function previewError(code: SplitErrorCode, detail: number | undefined, currency: string): string {
  switch (code) {
    case 'exact-sum': {
      const diff = detail ?? 0;
      return diff > 0
        ? `Mancano ${formatMoney(diff, currency)} per raggiungere il totale`
        : `Superi il totale di ${formatMoney(-diff, currency)}`;
    }
    case 'percent-sum':
      return `Le percentuali sommano a ${Number((detail ?? 0).toFixed(2))}% invece di 100%`;
    case 'invalid-exact':
      return 'Inserisci un importo valido per ogni persona';
    case 'invalid-percent':
      return 'Inserisci una percentuale valida per ogni persona';
    case 'invalid-shares':
      return 'Inserisci un numero di quote maggiore di zero';
    case 'no-participants':
      return 'Seleziona almeno una persona';
    case 'exact-decimals':
      return 'Gli importi possono avere al massimo due decimali';
    default:
      return 'Errore nel calcolo della divisione';
  }
}

export function previewShares(options: {
  amountCents: number;
  splitType: SplitType;
  participantIds: number[];
  values: Record<number, string>;
  currency: string;
}): SplitPreview {
  const { amountCents, splitType, participantIds, values, currency } = options;
  const shares = new Map<number, number>();

  if (participantIds.length === 0) {
    return { shares, error: 'Seleziona almeno una persona', helper: null };
  }
  if (!(amountCents > 0)) {
    // An empty amount is an incomplete state, not an error: the form validates
    // it on submit, so here we only nudge the user with a neutral hint.
    return { shares, error: null, helper: 'Inserisci l’importo per vedere la divisione' };
  }

  if (splitType === 'equal') {
    const result = computeSharesCore(
      amountCents,
      'equal',
      participantIds.map((userId) => ({ userId })),
    );
    if (!result.ok) {
      return { shares, error: previewError(result.code, result.detail, currency), helper: null };
    }
    for (const share of result.shares) shares.set(share.userId, share.shareCents);
    return { shares, error: null, helper: 'Divisa in parti uguali' };
  }

  // Parse the raw inputs once; an invalid string keeps its dedicated message.
  const parsed: number[] = [];
  for (const id of participantIds) {
    const value = parseAmount(values[id] ?? '');
    if (value === null) {
      const error =
        splitType === 'exact'
          ? 'Inserisci un importo valido per ogni persona'
          : splitType === 'percent'
            ? 'Inserisci una percentuale valida per ogni persona'
            : 'Inserisci un numero di quote maggiore di zero';
      return { shares, error, helper: null };
    }
    parsed.push(value);
  }

  const result = computeSharesCore(
    amountCents,
    splitType,
    participantIds.map((userId, index) => ({ userId, value: parsed[index] })),
  );
  if (!result.ok) {
    return { shares, error: previewError(result.code, result.detail, currency), helper: null };
  }
  for (const share of result.shares) shares.set(share.userId, share.shareCents);

  const helper =
    splitType === 'exact'
      ? 'La somma corrisponde al totale'
      : splitType === 'percent'
        ? 'Le percentuali sommano a 100%'
        : `${parsed.reduce((acc, weight) => acc + weight, 0)} quote in totale`;
  return { shares, error: null, helper };
}

/** Produces sensible default values when switching split type or participants. */
export function seedValues(
  type: SplitType,
  ids: number[],
  amountCents: number,
  current: Record<number, string>,
): Record<number, string> {
  if (type === 'equal') return current;

  if (type === 'shares') {
    const next: Record<number, string> = {};
    ids.forEach((id) => {
      next[id] = current[id] ?? '1';
    });
    return next;
  }

  if (type === 'percent') {
    if (ids.length === 0) return {};
    const base = Math.floor((100 / ids.length) * 100) / 100;
    let assigned = 0;
    const next: Record<number, string> = {};
    ids.forEach((id, index) => {
      const value = index === ids.length - 1 ? Math.round((100 - assigned) * 100) / 100 : base;
      assigned += value;
      next[id] = String(value);
    });
    return next;
  }

  // exact
  const next: Record<number, string> = {};
  if (amountCents <= 0 || ids.length === 0) {
    ids.forEach((id) => {
      next[id] = current[id] ?? '';
    });
    return next;
  }
  const cents = allocate(amountCents, ids.map(() => 1));
  ids.forEach((id, index) => {
    next[id] = (cents[index] / 100).toFixed(2).replace('.', ',');
  });
  return next;
}
