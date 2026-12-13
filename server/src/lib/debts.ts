import type { NetBalance, Transfer } from '../../../shared/types.js';

export type { NetBalance, Transfer };

/**
 * Turns net balances (positive = should receive, negative = should pay) into a
 * short list of transfers that settle everyone. Greedy largest-debtor /
 * largest-creditor matching, which is optimal enough for small groups.
 */
export function simplifyDebts(nets: NetBalance[]): Transfer[] {
  const debtors = nets
    .filter((n) => n.netCents < 0)
    .map((n) => ({ userId: n.userId, amount: -n.netCents }))
    .sort((a, b) => b.amount - a.amount || a.userId - b.userId);

  const creditors = nets
    .filter((n) => n.netCents > 0)
    .map((n) => ({ userId: n.userId, amount: n.netCents }))
    .sort((a, b) => b.amount - a.amount || a.userId - b.userId);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    if (amount > 0) {
      transfers.push({
        fromUserId: debtors[i].userId,
        toUserId: creditors[j].userId,
        amountCents: amount,
      });
    }
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }

  return transfers;
}
