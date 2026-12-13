/**
 * Tipi condivisi tra server e web.
 *
 * Questo modulo è la fonte unica per i DTO che attraversano l'API: prima erano
 * duplicati in `server/src/types.ts`, `server/src/lib/debts.ts`,
 * `server/src/services/balances.ts` e `web/src/lib/types.ts`.
 */

export interface PublicUser {
  id: number;
  name: string;
  username: string;
  color: string;
}

export interface NetBalance {
  userId: number;
  netCents: number;
}

export interface Transfer {
  fromUserId: number;
  toUserId: number;
  amountCents: number;
}

export interface CurrencyBalance {
  currency: string;
  nets: NetBalance[];
  transfers: Transfer[];
}
