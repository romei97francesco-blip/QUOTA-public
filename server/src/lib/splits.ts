import { HttpError } from './errors.js';
import {
  computeShares as computeSharesCore,
  distribute,
  type ComputedShare,
  type ParticipantInput,
  type SplitErrorCode,
  type SplitType,
} from '../../../shared/splits.js';

export type { ComputedShare, ParticipantInput, SplitType };

const MESSAGES: Record<SplitErrorCode, string> = {
  'no-participants': 'Seleziona almeno una persona',
  'duplicate-participant': 'Partecipante duplicato',
  'invalid-amount': 'Importo non valido',
  'non-positive-amount': 'L\u2019importo deve essere maggiore di zero',
  'invalid-participant': 'Partecipante non valido',
  'invalid-share': 'Quota non valida',
  'share-sum': 'La somma delle quote non corrisponde al totale',
  'invalid-exact': 'Inserisci un importo valido per ogni persona',
  'exact-decimals': 'Gli importi possono avere al massimo due decimali',
  'exact-sum': 'La somma degli importi deve essere uguale al totale della spesa',
  'invalid-percent': 'Inserisci una percentuale valida per ogni persona',
  'percent-sum': 'Le percentuali devono sommare a 100',
  'invalid-shares': 'Inserisci un numero di quote maggiore di zero per ogni persona',
};

/**
 * Validating wrapper around the shared `distribute` helper: the server rejects
 * invalid input with an `HttpError`, while the web preview degrades gracefully.
 */
export function allocate(totalCents: number, weights: number[]): number[] {
  if (weights.length === 0) throw new HttpError(400, 'Seleziona almeno una persona');
  if (!Number.isSafeInteger(totalCents)) {
    throw new HttpError(400, 'Importo non valido');
  }
  if (totalCents <= 0) {
    throw new HttpError(400, 'L\u2019importo deve essere maggiore di zero');
  }
  for (const weight of weights) {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new HttpError(400, 'I pesi della divisione non sono validi');
    }
  }
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  if (!(sum > 0) || !Number.isFinite(sum)) {
    throw new HttpError(400, 'I pesi della divisione devono essere maggiori di zero');
  }
  return distribute(totalCents, weights);
}

/**
 * Validating wrapper around the shared `computeShares`: maps the shared error
 * codes to the Italian messages the API has always returned.
 */
export function computeShares(
  amountCents: number,
  splitType: SplitType,
  participants: ParticipantInput[],
): ComputedShare[] {
  const result = computeSharesCore(amountCents, splitType, participants);
  if (!result.ok) throw new HttpError(400, MESSAGES[result.code]);
  return result.shares;
}
