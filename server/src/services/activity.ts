import { db } from '../db.js';
import { nowIso } from '../lib/money.js';

export function logActivity(input: {
  groupId: number | null;
  userId: number | null;
  type: string;
  payload?: Record<string, unknown>;
}): void {
  db.prepare(
    'INSERT INTO activity (group_id, user_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(
    input.groupId,
    input.userId,
    input.type,
    JSON.stringify(input.payload ?? {}),
    nowIso(),
  );
}
