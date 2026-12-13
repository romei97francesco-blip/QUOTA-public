import { db } from '../db.js';

interface ExpenseForSettlement {
  id: number;
  paid_by: number;
  spent_on: string;
  created_at: string;
}

interface ShareForSettlement {
  expense_id: number;
  user_id: number;
  share_cents: number;
}

interface SettlementForAllocation {
  from_user: number;
  to_user: number;
  amount_cents: number;
  settled_on: string;
  created_at: string;
}

interface Debt {
  debtor: number;
  creditor: number;
  remaining: number;
}

/**
 * Determines which expenses are fully settled by the recorded settlements.
 *
 * Settlements are group-level, so a payment is allocated to the oldest
 * outstanding debts between the two people (FIFO). An expense is settled when
 * every non-payer share has been covered: this matches the intuitive rule
 * "the payment pays off the oldest expense first".
 */
export function settledExpenseIds(groupId: number): Set<number> {
  const expenses = db
    .prepare(
      `SELECT id, paid_by, spent_on, created_at
       FROM expenses
       WHERE group_id = ? AND deleted_at IS NULL
       ORDER BY spent_on ASC, created_at ASC, id ASC`,
    )
    .all(groupId) as ExpenseForSettlement[];

  if (expenses.length === 0) return new Set();

  const shares = db
    .prepare(
      `SELECT s.expense_id, s.user_id, s.share_cents
       FROM expense_shares s
       JOIN expenses e ON e.id = s.expense_id
       WHERE e.group_id = ? AND e.deleted_at IS NULL`,
    )
    .all(groupId) as ShareForSettlement[];

  const expenseById = new Map(expenses.map((expense) => [expense.id, expense]));
  const debtsByExpense = new Map<number, Debt[]>();
  for (const expense of expenses) debtsByExpense.set(expense.id, []);

  // Indice per coppia debitore→creditore: un rimborso tocca solo i debiti di
  // quella coppia, non tutte le spese del gruppo. L'ordine resta quello delle
  // spese (data, creazione, id), quindi la semantica FIFO è invariata.
  const debtsByPair = new Map<string, { debt: Debt; spentOn: string }[]>();
  const pairKey = (debtor: number, creditor: number) => `${debtor}:${creditor}`;

  for (const share of shares) {
    const expense = expenseById.get(share.expense_id);
    if (!expense || share.user_id === expense.paid_by) continue;
    const debt: Debt = {
      debtor: share.user_id,
      creditor: expense.paid_by,
      remaining: share.share_cents,
    };
    debtsByExpense.get(expense.id)!.push(debt);
    const key = pairKey(debt.debtor, debt.creditor);
    let list = debtsByPair.get(key);
    if (!list) {
      list = [];
      debtsByPair.set(key, list);
    }
    list.push({ debt, spentOn: expense.spent_on });
  }

  const settlements = db
    .prepare(
      `SELECT from_user, to_user, amount_cents, settled_on, created_at
       FROM settlements
       WHERE group_id = ? AND deleted_at IS NULL
       ORDER BY settled_on ASC, created_at ASC, id ASC`,
    )
    .all(groupId) as SettlementForAllocation[];

  for (const settlement of settlements) {
    let remaining = settlement.amount_cents;
    const debts = debtsByPair.get(pairKey(settlement.from_user, settlement.to_user));
    if (!debts) continue;
    for (const entry of debts) {
      if (remaining <= 0) break;
      // A payment cannot settle an expense dated after it.
      if (entry.spentOn > settlement.settled_on) continue;
      if (entry.debt.remaining <= 0) continue;
      const applied = Math.min(entry.debt.remaining, remaining);
      entry.debt.remaining -= applied;
      remaining -= applied;
    }
  }

  const settled = new Set<number>();
  for (const [expenseId, debts] of debtsByExpense) {
    if (debts.length > 0 && debts.every((debt) => debt.remaining === 0)) {
      settled.add(expenseId);
    }
  }
  return settled;
}
