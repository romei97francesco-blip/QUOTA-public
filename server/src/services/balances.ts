import { db } from '../db.js';
import { simplifyDebts, type Transfer } from '../lib/debts.js';
import type { CurrencyBalance } from '../../../shared/types.js';
import { getSpace } from './access.js';

export type { CurrencyBalance };

export interface CurrencyTransfers {
  currency: string;
  transfers: Transfer[];
}

export function groupBalances(groupId: number): CurrencyBalance {
  const group = db.prepare('SELECT currency FROM groups WHERE id = ?').get(groupId) as
    | { currency: string }
    | undefined;
  if (!group) return { currency: 'EUR', nets: [], transfers: [] };

  const net = new Map<number, number>();
  const members = db
    .prepare('SELECT user_id FROM group_members WHERE group_id = ?')
    .all(groupId) as { user_id: number }[];
  for (const member of members) net.set(member.user_id, 0);

  const add = (userId: number, cents: number) => {
    net.set(userId, (net.get(userId) ?? 0) + cents);
  };

  const expenses = db
    .prepare(
      'SELECT paid_by, amount_cents FROM expenses WHERE group_id = ? AND deleted_at IS NULL',
    )
    .all(groupId) as { paid_by: number; amount_cents: number }[];
  for (const expense of expenses) add(expense.paid_by, expense.amount_cents);

  const shares = db
    .prepare(
      `SELECT s.user_id, s.share_cents
       FROM expense_shares s
       JOIN expenses e ON e.id = s.expense_id
       WHERE e.group_id = ? AND e.deleted_at IS NULL`,
    )
    .all(groupId) as { user_id: number; share_cents: number }[];
  for (const share of shares) add(share.user_id, -share.share_cents);

  const settlements = db
    .prepare(
      'SELECT from_user, to_user, amount_cents FROM settlements WHERE group_id = ? AND deleted_at IS NULL',
    )
    .all(groupId) as { from_user: number; to_user: number; amount_cents: number }[];
  for (const settlement of settlements) {
    add(settlement.from_user, settlement.amount_cents);
    add(settlement.to_user, -settlement.amount_cents);
  }

  const nets = [...net.entries()]
    .map(([userId, netCents]) => ({ userId, netCents }))
    .sort((a, b) => a.userId - b.userId);

  return { currency: group.currency, nets, transfers: simplifyDebts(nets) };
}

/**
 * Debiti aperti tra coppie di utenti, netti per valuta. Usato dal promemoria di
 * fine mese.
 */
export function openTransfers(): CurrencyTransfers[] {
  const balances = groupBalances(getSpace().id);
  return balances.transfers.length > 0
    ? [{ currency: balances.currency, transfers: balances.transfers }]
    : [];
}

/** Saldi dell'unico spazio condiviso, divisi per valuta. */
export function overallBalances(_userId: number): CurrencyBalance[] {
  return [groupBalances(getSpace().id)];
}
