/**
 * Benchmark locale di `settledExpenseIds` (D4).
 *
 * Confronta l'algoritmo precedente — che per ogni rimborso ripercorreva tutte le
 * spese del gruppo — con quello attuale, che indicizza i debiti per coppia
 * debitore→creditore. Usa un database SQLite sintetico in una directory
 * temporanea nuova: non tocca mai dati reali.
 *
 * Uso:
 *   npm run benchmark:settled -w server
 *   npm run benchmark:settled -w server -- 100 1000 3000
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-bench-'));
process.env.DATA_DIR = dataDir;
process.env.WEB_DIST = path.join(dataDir, 'web-dist');
process.env.NODE_ENV = 'test';

const { db } = await import('../db.js');
const { settledExpenseIds } = await import('../services/settled.js');

interface ExpenseRow {
  id: number;
  paid_by: number;
  spent_on: string;
  created_at: string;
}

interface ShareRow {
  expense_id: number;
  user_id: number;
  share_cents: number;
}

interface SettlementRow {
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
 * Riproduzione fedele dell'algoritmo precedente: per ogni rimborso scorre tutte
 * le spese del gruppo e applica l'importo ai debiti della coppia corrispondente.
 */
function settledExpenseIdsOld(groupId: number): Set<number> {
  const expenses = db
    .prepare(
      `SELECT id, paid_by, spent_on, created_at
       FROM expenses
       WHERE group_id = ? AND deleted_at IS NULL
       ORDER BY spent_on ASC, created_at ASC, id ASC`,
    )
    .all(groupId) as ExpenseRow[];
  if (expenses.length === 0) return new Set();

  const shares = db
    .prepare(
      `SELECT s.expense_id, s.user_id, s.share_cents
       FROM expense_shares s
       JOIN expenses e ON e.id = s.expense_id
       WHERE e.group_id = ? AND e.deleted_at IS NULL`,
    )
    .all(groupId) as ShareRow[];

  const expenseById = new Map(expenses.map((expense) => [expense.id, expense]));
  const debtsByExpense = new Map<number, Debt[]>();
  for (const expense of expenses) debtsByExpense.set(expense.id, []);

  for (const share of shares) {
    const expense = expenseById.get(share.expense_id);
    if (!expense || share.user_id === expense.paid_by) continue;
    debtsByExpense.get(expense.id)!.push({
      debtor: share.user_id,
      creditor: expense.paid_by,
      remaining: share.share_cents,
    });
  }

  const settlements = db
    .prepare(
      `SELECT from_user, to_user, amount_cents, settled_on, created_at
       FROM settlements
       WHERE group_id = ? AND deleted_at IS NULL
       ORDER BY settled_on ASC, created_at ASC, id ASC`,
    )
    .all(groupId) as SettlementRow[];

  for (const settlement of settlements) {
    let remaining = settlement.amount_cents;
    for (const expense of expenses) {
      if (remaining <= 0) break;
      if (expense.spent_on > settlement.settled_on) continue;
      for (const debt of debtsByExpense.get(expense.id)!) {
        if (remaining <= 0) break;
        if (debt.debtor !== settlement.from_user || debt.creditor !== settlement.to_user) continue;
        if (debt.remaining <= 0) continue;
        const applied = Math.min(debt.remaining, remaining);
        debt.remaining -= applied;
        remaining -= applied;
      }
    }
  }

  const settled = new Set<number>();
  for (const [expenseId, debts] of debtsByExpense) {
    if (debts.length > 0 && debts.every((debt) => debt.remaining === 0)) settled.add(expenseId);
  }
  return settled;
}

const MEMBERS = 8;
const RUNS = 7;
const GROUP_ID = 1;

function resetData(): void {
  db.exec(`
    DELETE FROM settlements;
    DELETE FROM expense_shares;
    DELETE FROM expenses;
  `);
}

function seedBase(): void {
  const insertUser = db.prepare(
    'INSERT INTO users (name, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
  );
  for (let i = 1; i <= MEMBERS; i += 1) {
    insertUser.run(`U${i}`, `u${i}`, 'x', '2026-01-01T00:00:00Z');
  }

  db.prepare(
    'INSERT INTO groups (id, name, emoji, currency, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(GROUP_ID, 'Bench', '🏠', 'EUR', 1, '2026-01-01T00:00:00Z');

  const insertMember = db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)');
  for (let i = 1; i <= MEMBERS; i += 1) insertMember.run(GROUP_ID, i);
}

function seedData(count: number): void {
  const insertExpense = db.prepare(
    `INSERT INTO expenses
       (group_id, description, amount_cents, currency, category, paid_by, spent_on, split_type, created_by, created_at, updated_at)
     VALUES (?, ?, ?, 'EUR', 'general', ?, '2026-01-01', 'equal', ?, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
  );
  const insertShare = db.prepare(
    'INSERT INTO expense_shares (expense_id, user_id, share_cents, weight) VALUES (?, ?, ?, 1)',
  );
  const insertSettlement = db.prepare(
    `INSERT INTO settlements
       (group_id, from_user, to_user, amount_cents, currency, settled_on, created_by, created_at)
     VALUES (?, ?, ?, ?, 'EUR', '2026-02-01', ?, '2026-02-01T00:00:00Z')`,
  );

  const amount = 1000;
  const base = Math.floor(amount / MEMBERS);
  const remainder = amount - base * MEMBERS;

  db.transaction(() => {
    for (let k = 0; k < count; k += 1) {
      const paidBy = (k % MEMBERS) + 1;
      const info = insertExpense.run(GROUP_ID, `Spesa ${k}`, amount, paidBy, paidBy);
      const expenseId = Number(info.lastInsertRowid);
      for (let i = 0; i < MEMBERS; i += 1) {
        insertShare.run(expenseId, i + 1, base + (i < remainder ? 1 : 0));
      }
    }
    for (let k = 0; k < count; k += 1) {
      const from = (k % MEMBERS) + 1;
      const to = ((k + 1) % MEMBERS) + 1;
      insertSettlement.run(GROUP_ID, from, to, 500, from);
    }
  })();
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function measure(fn: () => Set<number>): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

function sameSet(a: Set<number>, b: Set<number>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

function assertCoherent(label: string): void {
  const oldSet = settledExpenseIdsOld(GROUP_ID);
  const newSet = settledExpenseIds(GROUP_ID);
  assert.ok(sameSet(oldSet, newSet), `${label}: risultati diversi tra vecchio e nuovo`);
}

const sizes = process.argv.slice(2).map(Number).filter((value) => Number.isFinite(value) && value > 0);
const counts = sizes.length > 0 ? sizes : [100, 1000, 3000];

console.log(`Benchmark settledExpenseIds — ${MEMBERS} membri, ${RUNS} esecuzioni, mediana\n`);

seedBase();

for (const count of counts) {
  resetData();
  seedData(count);

  // Warm-up: evita di misurare la prima preparazione delle query.
  settledExpenseIdsOld(GROUP_ID);
  settledExpenseIds(GROUP_ID);

  const oldTimes: number[] = [];
  const newTimes: number[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    if (run % 2 === 0) {
      oldTimes.push(measure(() => settledExpenseIdsOld(GROUP_ID)));
      newTimes.push(measure(() => settledExpenseIds(GROUP_ID)));
    } else {
      newTimes.push(measure(() => settledExpenseIds(GROUP_ID)));
      oldTimes.push(measure(() => settledExpenseIdsOld(GROUP_ID)));
    }
  }

  assertCoherent(`N=${count} prima delle modifiche`);

  // Coerenza dopo una modifica dell'importo.
  db.prepare('UPDATE expenses SET amount_cents = amount_cents + 1 WHERE id = (SELECT MIN(id) FROM expenses)').run();
  assertCoherent(`N=${count} dopo modifica`);

  // Coerenza dopo un'eliminazione logica.
  db.prepare("UPDATE expenses SET deleted_at = '2026-03-01T00:00:00Z' WHERE id = (SELECT MAX(id) FROM expenses)").run();
  assertCoherent(`N=${count} dopo eliminazione`);

  const oldMedian = median(oldTimes);
  const newMedian = median(newTimes);
  const speedup = newMedian > 0 ? oldMedian / newMedian : Infinity;
  console.log(
    `N=${String(count).padStart(4)}  vecchio=${oldMedian.toFixed(2)}ms  nuovo=${newMedian.toFixed(2)}ms  ` +
      `guadagno=${speedup.toFixed(1)}x  insiemi=coerenti`,
  );
}

db.close();
fs.rmSync(dataDir, { recursive: true, force: true });
