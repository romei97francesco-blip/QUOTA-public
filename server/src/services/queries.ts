import { db } from '../db.js';
import type { SplitType } from '../lib/splits.js';
import type {
  CommentRow,
  ExpenseRow,
  GroupRow,
  PublicUser,
  ShareRow,
} from '../types.js';
import { toPublicUser } from '../types.js';
import { getSpace } from './access.js';
import { groupBalances, type CurrencyBalance } from './balances.js';
import { settledExpenseIds } from './settled.js';

export interface ExpenseDto {
  id: number;
  groupId: number;
  group: { id: number; name: string; emoji: string };
  description: string;
  amountCents: number;
  currency: string;
  category: string;
  paidBy: number;
  payer: PublicUser;
  spentOn: string;
  notes: string | null;
  splitType: SplitType;
  createdAt: string;
  updatedAt: string;
  shares: { userId: number; shareCents: number; weight: number }[];
  commentCount: number;
  settled: boolean;
}

export interface GroupSummary {
  id: number;
  name: string;
  emoji: string;
  currency: string;
  archived: boolean;
  memberCount: number;
  expenseCount: number;
  lastExpenseOn: string | null;
  balances: CurrencyBalance;
  myNetCents: number;
}

export interface ActivityDto {
  id: number;
  type: string;
  createdAt: string;
  actor: PublicUser | null;
  group: { id: number; name: string; emoji: string } | null;
  payload: Record<string, unknown>;
  /** Present only for expense events: whether the expense is fully settled. */
  settled?: boolean;
  /** Present only for expense events: the expense was deleted after the event. */
  expenseDeleted?: boolean;
}

export interface SettlementDto {
  id: number;
  groupId: number;
  group: { id: number; name: string; emoji: string };
  fromUser: PublicUser;
  toUser: PublicUser;
  amountCents: number;
  currency: string;
  settledOn: string;
  note: string | null;
  createdAt: string;
}

export interface CommentDto {
  id: number;
  body: string;
  createdAt: string;
  user: PublicUser;
}

export interface GroupStats {
  currency: string;
  monthly: { month: string; totalCents: number }[];
  categories: { category: string; totalCents: number }[];
  members: { userId: number; paidCents: number; shareCents: number }[];
}

export function listMembers(): PublicUser[] {
  const rows = db
    .prepare('SELECT id, name, username, color FROM users ORDER BY id')
    .all() as PublicUser[];
  return rows.map(toPublicUser);
}

export function groupMembers(groupId: number): PublicUser[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.username, u.color
       FROM group_members gm JOIN users u ON u.id = gm.user_id
       WHERE gm.group_id = ? ORDER BY u.id`,
    )
    .all(groupId) as PublicUser[];
  return rows.map(toPublicUser);
}

export function groupSummary(groupId: number, userId: number): GroupSummary {
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId) as GroupRow;
  const memberCount = (
    db.prepare('SELECT COUNT(*) AS c FROM group_members WHERE group_id = ?').get(groupId) as {
      c: number;
    }
  ).c;
  const stats = db
    .prepare(
      'SELECT COUNT(*) AS c, MAX(spent_on) AS last FROM expenses WHERE group_id = ? AND deleted_at IS NULL',
    )
    .get(groupId) as { c: number; last: string | null };
  const balances = groupBalances(groupId);
  const myNetCents = balances.nets.find((n) => n.userId === userId)?.netCents ?? 0;

  return {
    id: group.id,
    name: group.name,
    emoji: group.emoji,
    currency: group.currency,
    archived: group.archived === 1,
    memberCount,
    expenseCount: stats.c,
    lastExpenseOn: stats.last,
    balances,
    myNetCents,
  };
}

function expenseSelect(): string {
  return `SELECT e.*,
    u.name AS payer_name, u.username AS payer_username, u.color AS payer_color,
    g.name AS group_name, g.emoji AS group_emoji,
    (SELECT COUNT(*) FROM comments c WHERE c.expense_id = e.id) AS comment_count
  FROM expenses e
  JOIN users u ON u.id = e.paid_by
  JOIN groups g ON g.id = e.group_id`;
}

function mapExpense(row: ExpenseRow, shares: ShareRow[], settled: boolean): ExpenseDto {
  return {
    id: row.id,
    groupId: row.group_id,
    group: { id: row.group_id, name: row.group_name, emoji: row.group_emoji },
    description: row.description,
    amountCents: row.amount_cents,
    currency: row.currency,
    category: row.category,
    paidBy: row.paid_by,
    payer: {
      id: row.paid_by,
      name: row.payer_name,
      username: row.payer_username,
      color: row.payer_color,
    },
    spentOn: row.spent_on,
    notes: row.notes,
    splitType: row.split_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    shares: shares.map((s) => ({
      userId: s.user_id,
      shareCents: s.share_cents,
      weight: s.weight,
    })),
    commentCount: row.comment_count,
    settled,
  };
}

function sharesForExpenses(ids: number[]): Map<number, ShareRow[]> {
  const map = new Map<number, ShareRow[]>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT * FROM expense_shares WHERE expense_id IN (${placeholders}) ORDER BY expense_id, user_id`,
    )
    .all(...ids) as ShareRow[];
  for (const row of rows) {
    const list = map.get(row.expense_id) ?? [];
    list.push(row);
    map.set(row.expense_id, list);
  }
  return map;
}

export function getExpenseById(id: number): ExpenseDto | null {
  const row = db
    .prepare(`${expenseSelect()} WHERE e.id = ? AND e.deleted_at IS NULL`)
    .get(id) as ExpenseRow | undefined;
  if (!row) return null;
  const shares = db
    .prepare('SELECT * FROM expense_shares WHERE expense_id = ? ORDER BY user_id')
    .all(id) as ShareRow[];
  return mapExpense(row, shares, settledExpenseIds(row.group_id).has(row.id));
}

export interface ExpenseFilters {
  groupId?: number;
  q?: string;
  category?: string;
  from?: string;
  to?: string;
  paidBy?: number;
  limit?: number;
  offset?: number;
}

export function listExpenses(
  _userId: number,
  filters: ExpenseFilters,
): { expenses: ExpenseDto[]; total: number } {
  // Un unico spazio condiviso: il filtro `groupId` è accettato per
  // compatibilità ma non ha più effetto.
  const where: string[] = ['e.deleted_at IS NULL', 'e.group_id = ?'];
  const params: unknown[] = [getSpace().id];
  if (filters.q) {
    where.push('instr(lower(e.description), lower(?)) > 0');
    params.push(filters.q);
  }
  if (filters.category) {
    where.push('e.category = ?');
    params.push(filters.category);
  }
  if (filters.from) {
    where.push('e.spent_on >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('e.spent_on <= ?');
    params.push(filters.to);
  }
  if (filters.paidBy !== undefined && Number.isInteger(filters.paidBy) && filters.paidBy > 0) {
    where.push('e.paid_by = ?');
    params.push(filters.paidBy);
  }

  const whereSql = where.join(' AND ');
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM expenses e WHERE ${whereSql}`)
      .get(...params) as { c: number }
  ).c;

  const limitInput = filters.limit ?? 50;
  const offsetInput = filters.offset ?? 0;
  const limit = Number.isFinite(limitInput)
    ? Math.min(Math.max(Math.trunc(limitInput), 1), 500)
    : 50;
  const offset = Number.isFinite(offsetInput) ? Math.max(Math.trunc(offsetInput), 0) : 0;

  const rows = db
    .prepare(
      `${expenseSelect()} WHERE ${whereSql}
       ORDER BY e.spent_on DESC, e.created_at DESC, e.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as ExpenseRow[];

  const shares = sharesForExpenses(rows.map((r) => r.id));
  const settledByGroup = new Map<number, Set<number>>();
  for (const row of rows) {
    if (!settledByGroup.has(row.group_id)) {
      settledByGroup.set(row.group_id, settledExpenseIds(row.group_id));
    }
  }
  return {
    expenses: rows.map((row) =>
      mapExpense(row, shares.get(row.id) ?? [], settledByGroup.get(row.group_id)!.has(row.id)),
    ),
    total,
  };
}

interface ActivityRow {
  id: number;
  type: string;
  payload: string;
  created_at: string;
  group_id: number | null;
  user_id: number | null;
  actor_name: string | null;
  actor_username: string | null;
  actor_color: string | null;
  group_name: string | null;
  group_emoji: string | null;
}

export function listActivity(
  _userId: number,
  limit = 30,
  _groupId?: number,
  offset = 0,
): ActivityDto[] {
  const params: unknown[] = [getSpace().id];
  params.push(Math.min(Math.max(limit, 1), 200));
  params.push(Math.max(offset, 0));

  const rows = db
    .prepare(
      `SELECT a.id, a.type, a.payload, a.created_at, a.group_id, a.user_id,
         u.name AS actor_name, u.username AS actor_username, u.color AS actor_color,
         g.name AS group_name, g.emoji AS group_emoji
       FROM activity a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN groups g ON g.id = a.group_id
       WHERE (a.group_id IS NULL OR a.group_id = ?)
       ORDER BY a.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params) as ActivityRow[];

  const settledByGroup = new Map<number, Set<number>>();
  const settledFor = (groupId: number): Set<number> => {
    let set = settledByGroup.get(groupId);
    if (!set) {
      set = settledExpenseIds(groupId);
      settledByGroup.set(groupId, set);
    }
    return set;
  };

  // Una spesa eliminata lascia eventi storici che la citano: li segnaliamo
  // senza cancellare nulla, così la UI può rimandare al gruppo invece di
  // proporre un link morto.
  const referencedExpenseIds = new Set<number>();
  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload) as { expenseId?: unknown };
      if (typeof payload.expenseId === 'number') referencedExpenseIds.add(payload.expenseId);
    } catch {
      // payload non valido: ignorato
    }
  }
  const deletedExpenseIds = new Set<number>();
  if (referencedExpenseIds.size > 0) {
    const ids = [...referencedExpenseIds];
    const placeholders = ids.map(() => '?').join(',');
    const deleted = db
      .prepare(`SELECT id FROM expenses WHERE id IN (${placeholders}) AND deleted_at IS NOT NULL`)
      .all(...ids) as { id: number }[];
    for (const entry of deleted) deletedExpenseIds.add(entry.id);
  }

  return rows.map((row) => {
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.payload) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    const expenseId = typeof payload.expenseId === 'number' ? payload.expenseId : null;
    const settled =
      expenseId !== null && row.group_id !== null
        ? settledFor(row.group_id).has(expenseId)
        : undefined;
    const expenseDeleted = expenseId !== null ? deletedExpenseIds.has(expenseId) : undefined;
    return {
      id: row.id,
      type: row.type,
      createdAt: row.created_at,
      actor:
        row.user_id && row.actor_name
          ? {
              id: row.user_id,
              name: row.actor_name,
              username: row.actor_username ?? '',
              color: row.actor_color ?? '#0f766e',
            }
          : null,
      group:
        row.group_id && row.group_name
          ? { id: row.group_id, name: row.group_name, emoji: row.group_emoji ?? '🏠' }
          : null,
      payload,
      settled,
      expenseDeleted,
    };
  });
}

interface SettlementJoinRow {
  id: number;
  group_id: number;
  from_user: number;
  to_user: number;
  amount_cents: number;
  currency: string;
  settled_on: string;
  note: string | null;
  created_at: string;
  group_name: string;
  group_emoji: string;
  from_name: string;
  from_username: string;
  from_color: string;
  to_name: string;
  to_username: string;
  to_color: string;
}

export function listSettlements(_userId: number, _groupId?: number): SettlementDto[] {
  const rows = db
    .prepare(
      `SELECT s.*, g.name AS group_name, g.emoji AS group_emoji,
         fu.name AS from_name, fu.username AS from_username, fu.color AS from_color,
         tu.name AS to_name, tu.username AS to_username, tu.color AS to_color
       FROM settlements s
       JOIN groups g ON g.id = s.group_id
       JOIN users fu ON fu.id = s.from_user
       JOIN users tu ON tu.id = s.to_user
       WHERE s.deleted_at IS NULL AND s.group_id = ?
       ORDER BY s.settled_on DESC, s.id DESC`,
    )
    .all(getSpace().id) as SettlementJoinRow[];

  return rows.map((row) => ({
    id: row.id,
    groupId: row.group_id,
    group: { id: row.group_id, name: row.group_name, emoji: row.group_emoji },
    fromUser: {
      id: row.from_user,
      name: row.from_name,
      username: row.from_username,
      color: row.from_color,
    },
    toUser: {
      id: row.to_user,
      name: row.to_name,
      username: row.to_username,
      color: row.to_color,
    },
    amountCents: row.amount_cents,
    currency: row.currency,
    settledOn: row.settled_on,
    note: row.note,
    createdAt: row.created_at,
  }));
}

interface CommentJoinRow extends CommentRow {
  user_name: string;
  user_color: string;
  user_username: string;
}

export function listComments(expenseId: number): CommentDto[] {
  const rows = db
    .prepare(
      `SELECT c.*, u.name AS user_name, u.color AS user_color, u.username AS user_username
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.expense_id = ? ORDER BY c.id ASC`,
    )
    .all(expenseId) as CommentJoinRow[];

  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    user: {
      id: row.user_id,
      name: row.user_name,
      username: row.user_username,
      color: row.user_color,
    },
  }));
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function groupStats(groupId: number): GroupStats {
  const group = db.prepare('SELECT currency FROM groups WHERE id = ?').get(groupId) as
    | { currency: string }
    | undefined;
  const currency = group?.currency ?? 'EUR';

  const now = new Date();
  const months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  }
  const currentMonth = months[months.length - 1];

  const monthlyRows = db
    .prepare(
      `SELECT substr(spent_on, 1, 7) AS m, SUM(amount_cents) AS total
       FROM expenses
       WHERE group_id = ? AND deleted_at IS NULL AND substr(spent_on, 1, 7) >= ?
       GROUP BY m`,
    )
    .all(groupId, months[0]) as { m: string; total: number }[];
  const monthly = months.map((month) => ({
    month,
    totalCents: monthlyRows.find((row) => row.m === month)?.total ?? 0,
  }));

  const categoryRows = db
    .prepare(
      `SELECT category, SUM(amount_cents) AS total
       FROM expenses
       WHERE group_id = ? AND deleted_at IS NULL AND substr(spent_on, 1, 7) = ?
       GROUP BY category ORDER BY total DESC`,
    )
    .all(groupId, currentMonth) as { category: string; total: number }[];

  const paidRows = db
    .prepare(
      `SELECT paid_by AS userId, SUM(amount_cents) AS total
       FROM expenses
       WHERE group_id = ? AND deleted_at IS NULL AND substr(spent_on, 1, 7) = ?
       GROUP BY paid_by`,
    )
    .all(groupId, currentMonth) as { userId: number; total: number }[];

  const shareRows = db
    .prepare(
      `SELECT s.user_id AS userId, SUM(s.share_cents) AS total
       FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
       WHERE e.group_id = ? AND e.deleted_at IS NULL AND substr(e.spent_on, 1, 7) = ?
       GROUP BY s.user_id`,
    )
    .all(groupId, currentMonth) as { userId: number; total: number }[];

  const members = groupMembers(groupId).map((member) => ({
    userId: member.id,
    paidCents: paidRows.find((row) => row.userId === member.id)?.total ?? 0,
    shareCents: shareRows.find((row) => row.userId === member.id)?.total ?? 0,
  }));

  return {
    currency,
    monthly,
    categories: categoryRows.map((row) => ({
      category: row.category,
      totalCents: row.total,
    })),
    members,
  };
}

export function monthTotals(
  _userId: number,
  month: string,
): { currency: string; totalCents: number }[] {
  return db
    .prepare(
      `SELECT e.currency AS currency, SUM(e.amount_cents) AS totalCents
       FROM expenses e
       WHERE e.deleted_at IS NULL AND e.group_id = ? AND substr(e.spent_on, 1, 7) = ?
       GROUP BY e.currency`,
    )
    .all(getSpace().id, month) as { currency: string; totalCents: number }[];
}

export function currentMonthKey(): string {
  return monthKey(new Date());
}

export function previousMonthKey(): string {
  const now = new Date();
  return monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}
