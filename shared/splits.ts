/**
 * Algoritmo di divisione delle spese, condiviso tra server e web.
 *
 * Il server lo usa per validare e calcolare le quote prima di scriverle nel
 * database; il web lo usa per l'anteprima dal vivo del form. Prima esistevano
 * due implementazioni quasi identiche (`server/src/lib/splits.ts` e
 * `web/src/lib/split.ts`): qui vive l'unica fonte di verità.
 *
 * Il modulo è puro e non lancia eccezioni: ogni errore è un codice in
 * `SplitResult`, così ciascun lato può tradurlo nel proprio messaggio.
 */

export type SplitType = 'equal' | 'exact' | 'percent' | 'shares';

export interface ParticipantInput {
  userId: number;
  /** Major units for `exact`, percentage for `percent`, weight for `shares`. */
  value?: number;
}

export interface ComputedShare {
  userId: number;
  shareCents: number;
  weight: number;
}

/**
 * Distributes `totalCents` proportionally to `weights`, guaranteeing that the
 * resulting integer cents always add up exactly to the total. Leftover cents go
 * to the entries with the largest fractional remainder (ties broken by order).
 *
 * Pure helper: callers must ensure `totalCents > 0`, that every weight is a
 * finite non-negative number and that the weights sum to a positive value.
 */
export function distribute(totalCents: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  const raw = weights.map((weight) => (totalCents * weight) / sum);
  const out = raw.map((value) => Math.floor(value));
  const rest = totalCents - out.reduce((acc, value) => acc + value, 0);

  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let k = 0; k < rest; k++) out[order[k % order.length].index] += 1;
  return out;
}

export type SplitErrorCode =
  | 'no-participants'
  | 'duplicate-participant'
  | 'invalid-amount'
  | 'non-positive-amount'
  | 'invalid-participant'
  | 'invalid-share'
  | 'share-sum'
  | 'invalid-exact'
  | 'exact-decimals'
  | 'exact-sum'
  | 'invalid-percent'
  | 'percent-sum'
  | 'invalid-shares';

export type SplitResult =
  | { ok: true; shares: ComputedShare[] }
  | { ok: false; code: SplitErrorCode; detail?: number };

/**
 * Final safety net before any write: every share must be a non-negative safe
 * integer, users must be distinct and the shares must add up exactly to the
 * expense total. This catches non-finite inputs that slipped through earlier
 * validation and guarantees no partial or null movement is persisted.
 */
function assertValidShares(amountCents: number, shares: ComputedShare[]): SplitErrorCode | null {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return 'invalid-amount';
  const seen = new Set<number>();
  let sum = 0;
  for (const share of shares) {
    if (!Number.isSafeInteger(share.userId) || share.userId <= 0) return 'invalid-participant';
    if (seen.has(share.userId)) return 'duplicate-participant';
    seen.add(share.userId);
    if (!Number.isSafeInteger(share.shareCents) || share.shareCents < 0) return 'invalid-share';
    sum += share.shareCents;
  }
  if (sum !== amountCents) return 'share-sum';
  return null;
}

export function computeShares(
  amountCents: number,
  splitType: SplitType,
  participants: ParticipantInput[],
): SplitResult {
  if (participants.length === 0) return { ok: false, code: 'no-participants' };
  if (!Number.isSafeInteger(amountCents)) return { ok: false, code: 'invalid-amount' };
  if (amountCents <= 0) return { ok: false, code: 'non-positive-amount' };

  const seen = new Set<number>();
  for (const participant of participants) {
    if (seen.has(participant.userId)) return { ok: false, code: 'duplicate-participant' };
    seen.add(participant.userId);
  }

  let shares: ComputedShare[];

  if (splitType === 'equal') {
    const cents = distribute(amountCents, participants.map(() => 1));
    shares = participants.map((participant, index) => ({
      userId: participant.userId,
      shareCents: cents[index],
      weight: 1,
    }));
  } else if (splitType === 'exact') {
    const cents: number[] = [];
    for (const participant of participants) {
      if (
        participant.value === undefined ||
        !Number.isFinite(participant.value) ||
        participant.value < 0
      ) {
        return { ok: false, code: 'invalid-exact' };
      }
      const value = Math.round(participant.value * 100);
      if (Math.abs(participant.value * 100 - value) > 1e-6) {
        return { ok: false, code: 'exact-decimals' };
      }
      cents.push(value);
    }
    const sum = cents.reduce((acc, value) => acc + value, 0);
    if (sum !== amountCents) return { ok: false, code: 'exact-sum', detail: amountCents - sum };
    shares = participants.map((participant, index) => ({
      userId: participant.userId,
      shareCents: cents[index],
      weight: cents[index],
    }));
  } else if (splitType === 'percent') {
    const percentages: number[] = [];
    for (const participant of participants) {
      if (
        participant.value === undefined ||
        !Number.isFinite(participant.value) ||
        participant.value < 0
      ) {
        return { ok: false, code: 'invalid-percent' };
      }
      percentages.push(participant.value);
    }
    const sum = percentages.reduce((acc, value) => acc + value, 0);
    if (Math.abs(sum - 100) > 0.01) return { ok: false, code: 'percent-sum', detail: sum };
    const cents = distribute(amountCents, percentages);
    shares = participants.map((participant, index) => ({
      userId: participant.userId,
      shareCents: cents[index],
      weight: percentages[index],
    }));
  } else {
    const weights: number[] = [];
    for (const participant of participants) {
      if (
        participant.value === undefined ||
        !Number.isFinite(participant.value) ||
        participant.value <= 0
      ) {
        return { ok: false, code: 'invalid-shares' };
      }
      weights.push(participant.value);
    }
    const cents = distribute(amountCents, weights);
    shares = participants.map((participant, index) => ({
      userId: participant.userId,
      shareCents: cents[index],
      weight: weights[index],
    }));
  }

  const invalid = assertValidShares(amountCents, shares);
  if (invalid) return { ok: false, code: invalid };
  return { ok: true, shares };
}
