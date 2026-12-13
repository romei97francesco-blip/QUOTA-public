import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { nowIso } from '../lib/money.js';

/**
 * Idempotency keys let a client retry a write after a lost response without
 * creating a duplicate. The key is scoped to the user and the operation, so two
 * different users (or two different operations) can reuse the same string.
 *
 * Only the created resource id is stored: the response is rebuilt from the
 * current state, so a retry returns the same resource even if it was edited in
 * the meantime. Clients that do not send a key keep the legacy behaviour.
 */
export function findIdempotent(userId: number, operation: string, key: string): number | null {
  const row = db
    .prepare(
      'SELECT resource_id FROM idempotency_keys WHERE user_id = ? AND operation = ? AND key = ?',
    )
    .get(userId, operation, key) as { resource_id: number } | undefined;
  return row ? row.resource_id : null;
}

/** Must be called inside the same transaction that writes the resource. */
export function rememberIdempotent(
  userId: number,
  operation: string,
  key: string,
  resourceId: number,
): void {
  db.prepare(
    `INSERT OR IGNORE INTO idempotency_keys (user_id, operation, key, resource_id, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(userId, operation, key, resourceId, nowIso());
}

/** Validates an `Idempotency-Key` header value, returning undefined when absent. */
export function parseIdempotencyKey(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const key = raw.trim();
  if (key === '') return undefined;
  if (key.length > 200) throw new HttpError(400, 'Chiave di idempotenza troppo lunga');
  return key;
}
