import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { formatCents, isValidDate, nowIso, toCents } from '../lib/money.js';
import { computeShares, type ComputedShare, type ParticipantInput, type SplitType } from '../lib/splits.js';
import type { GroupRow, PublicUser } from '../types.js';
import { requireSpaceMember, spaceMemberIds } from './access.js';
import { logActivity } from './activity.js';
import { findIdempotent, rememberIdempotent } from './idempotency.js';
import { notifyOthers } from './push.js';

export interface ExpenseInput {
  /** Ignorato: l'app ha un unico spazio condiviso. Resta per compatibilità. */
  groupId?: number;
  description: string;
  amount: number;
  category: string;
  spentOn: string;
  paidBy: number;
  splitType: SplitType;
  participants: ParticipantInput[];
  notes?: string | null;
}

export function validateExpenseInput(data: ExpenseInput): {
  amountCents: number;
  shares: ComputedShare[];
} {
  if (!isValidDate(data.spentOn)) throw new HttpError(400, 'Data non valida');
  const amountCents = toCents(data.amount);
  const shares = computeShares(amountCents, data.splitType, data.participants);
  const memberIds = spaceMemberIds();
  if (!memberIds.has(data.paidBy)) {
    throw new HttpError(400, 'Chi ha pagato non fa parte dello spazio');
  }
  for (const share of shares) {
    if (!memberIds.has(share.userId)) {
      throw new HttpError(400, 'Un partecipante non fa parte dello spazio');
    }
  }
  return { amountCents, shares };
}

/**
 * Creates an expense, its shares, the activity entry and the push notification.
 * Shared by the full form (`POST /api/expenses`) and the quick-add endpoint used
 * by external clients such as the iOS Shortcut.
 */
export function createExpense(
  user: PublicUser,
  data: ExpenseInput,
  idempotencyKey?: string,
): { id: number; group: GroupRow; replayed: boolean } {
  // A retry with the same key returns the resource created by the first attempt
  // without writing again (no duplicate expense, activity or push).
  const group = requireSpaceMember(user.id);

  if (idempotencyKey) {
    const existingId = findIdempotent(user.id, 'expense_create', idempotencyKey);
    if (existingId !== null) {
      return { id: existingId, group, replayed: true };
    }
  }

  const { amountCents, shares } = validateExpenseInput(data);
  const createdAt = nowIso();

  const id = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO expenses
          (group_id, description, amount_cents, currency, category, paid_by, spent_on, notes, split_type, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        group.id,
        data.description,
        amountCents,
        group.currency,
        data.category,
        data.paidBy,
        data.spentOn,
        data.notes ?? null,
        data.splitType,
        user.id,
        createdAt,
        createdAt,
      );
    const expenseId = Number(info.lastInsertRowid);

    const insertShare = db.prepare(
      'INSERT INTO expense_shares (expense_id, user_id, share_cents, weight) VALUES (?, ?, ?, ?)',
    );
    for (const share of shares) {
      insertShare.run(expenseId, share.userId, share.shareCents, share.weight);
    }

    logActivity({
      groupId: group.id,
      userId: user.id,
      type: 'expense_created',
      payload: {
        expenseId,
        description: data.description,
        amountCents,
        currency: group.currency,
        category: data.category,
      },
    });
    if (idempotencyKey) {
      rememberIdempotent(user.id, 'expense_create', idempotencyKey, expenseId);
    }
    return expenseId;
  })();

  notifyOthers(user.id, {
    title: 'Nuova spesa',
    body: `${user.name} ha aggiunto “${data.description}” · ${formatCents(amountCents)} ${group.currency}`,
    url: `/spese/${id}`,
    tag: `expense-${id}`,
  });

  return { id, group, replayed: false };
}

interface ExistingShareRow {
  user_id: number;
  share_cents: number;
  weight: number;
}

/**
 * True when an edit does not change the financial structure of an expense, so
 * the stored shares (and their leftover-cent assignment) must be preserved
 * instead of being recomputed. This keeps "order and remainders" stable when
 * only the description or notes change, including for external clients that
 * send rounded percentages or exact amounts.
 */
export function sharesUnchanged(
  existing: { amount_cents: number; split_type: string; paid_by: number },
  existingShares: ExistingShareRow[],
  data: ExpenseInput,
  amountCents: number,
): boolean {
  if (amountCents !== existing.amount_cents) return false;
  if (data.splitType !== existing.split_type) return false;
  if (data.paidBy !== existing.paid_by) return false;
  if (data.participants.length !== existingShares.length) return false;
  const byUser = new Map(existingShares.map((share) => [share.user_id, share]));
  for (const participant of data.participants) {
    const stored = byUser.get(participant.userId);
    if (!stored) return false;
    if (data.splitType === 'equal') continue;
    if (participant.value === undefined || !Number.isFinite(participant.value)) return false;
    if (data.splitType === 'exact') {
      if (Math.round(participant.value * 100) !== stored.share_cents) return false;
    } else if (Math.abs(participant.value - stored.weight) > 1e-9) {
      return false;
    }
  }
  return true;
}

/**
 * Resolves the shared space for a quick add. The `groupId` argument is accepted
 * for backward compatibility with existing Shortcuts but is no longer needed.
 */
export function resolveQuickGroup(userId: number, _groupId?: number): GroupRow {
  return requireSpaceMember(userId);
}
