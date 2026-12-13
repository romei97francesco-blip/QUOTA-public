import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { isValidDate, nowIso } from '../lib/money.js';
import type { SplitType } from '../lib/splits.js';
import { parseBody } from '../lib/validate.js';
import { requireSpaceMember } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { createExpense, sharesUnchanged, validateExpenseInput } from '../services/expenses.js';
import { parseIdempotencyKey } from '../services/idempotency.js';
import { notifyOthers } from '../services/push.js';
import {
  getExpenseById,
  listComments,
  listExpenses,
} from '../services/queries.js';

export const expensesRouter = Router();
expensesRouter.use(requireAuth);

// `limit`/`offset` devono essere interi: un valore frazionario finirebbe in SQLite
// come numero non intero, causando un errore SQLITE_MISMATCH (500).
function integerQueryParam(value: unknown, name: string): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new HttpError(400, `Parametro ${name} non valido`);
  return parsed;
}

function positiveIntQueryParam(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

const participantSchema = z.object({
  userId: z.number().int().positive(),
  value: z.number().optional(),
});

const expenseSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  description: z.string().trim().min(1, 'Aggiungi una descrizione').max(200),
  amount: z.number().gt(0, 'L\u2019importo deve essere maggiore di zero'),
  category: z.string().trim().min(1).max(40).default('general'),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data non valida'),
  paidBy: z.number().int().positive(),
  splitType: z.enum(['equal', 'exact', 'percent', 'shares']).default('equal'),
  participants: z
    .array(participantSchema)
    .min(1, 'Seleziona almeno una persona')
    .max(50, 'Troppi partecipanti'),
  notes: z.string().trim().max(2000).optional().nullable(),
  // Concorrenza ottimistica: il client invia l'`updatedAt` che ha caricato. Se
  // nel frattempo un altro editor ha salvato, la modifica viene rifiutata con
  // 409 invece di sovrascrivere silenziosamente il lavoro altrui. I client che
  // non lo inviano mantengono il comportamento precedente.
  expectedUpdatedAt: z.string().optional(),
});

expensesRouter.get('/', (req, res) => {
  requireSpaceMember(req.user!.id);

  const rawLimit = integerQueryParam(req.query.limit, 'limit');
  const rawOffset = integerQueryParam(req.query.offset, 'offset');
  const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : undefined;
  if (from && !isValidDate(from)) throw new HttpError(400, 'Data iniziale non valida');
  if (to && !isValidDate(to)) throw new HttpError(400, 'Data finale non valida');

  res.json(
    listExpenses(req.user!.id, {
      q: typeof req.query.q === 'string' ? req.query.q.trim() : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      from,
      to,
      paidBy: positiveIntQueryParam(req.query.paidBy),
      limit: rawLimit,
      offset: rawOffset,
    }),
  );
});

expensesRouter.get('/:id', (req, res) => {
  const expense = getExpenseById(Number(req.params.id));
  if (!expense) throw new HttpError(404, 'Spesa non trovata');
  requireSpaceMember(req.user!.id);
  res.json({ expense: { ...expense, comments: listComments(expense.id) } });
});

expensesRouter.post('/', (req, res) => {
  const data = parseBody(expenseSchema, req.body);
  const idempotencyKey = parseIdempotencyKey(req.get('Idempotency-Key') ?? undefined);
  const { id } = createExpense(req.user!, data, idempotencyKey);
  res.status(201).json({ expense: getExpenseById(id) });
});

expensesRouter.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL')
    .get(id) as
    | {
        id: number;
        group_id: number;
        currency: string;
        amount_cents: number;
        split_type: string;
        paid_by: number;
        updated_at: string;
      }
    | undefined;
  if (!existing) throw new HttpError(404, 'Spesa non trovata');
  requireSpaceMember(req.user!.id);

  const data = parseBody(expenseSchema, req.body);
  if (data.expectedUpdatedAt && data.expectedUpdatedAt !== existing.updated_at) {
    throw new HttpError(
      409,
      'La spesa è stata modificata nel frattempo. Ricarica i dati e riprova.',
    );
  }
  const { amountCents, shares } = validateExpenseInput(data);
  const existingShares = db
    .prepare('SELECT user_id, share_cents, weight FROM expense_shares WHERE expense_id = ?')
    .all(id) as { user_id: number; share_cents: number; weight: number }[];
  // Se cambiano solo descrizione o note, le quote esistenti (e i centesimi di
  // resto) restano intatte: non vengono ricalcolate né riscritte.
  const keepShares = sharesUnchanged(existing, existingShares, data, amountCents);

  db.transaction(() => {
    db.prepare(
      `UPDATE expenses
       SET description = ?, amount_cents = ?, category = ?, paid_by = ?, spent_on = ?,
           notes = ?, split_type = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      data.description,
      amountCents,
      data.category,
      data.paidBy,
      data.spentOn,
      data.notes ?? null,
      data.splitType,
      nowIso(),
      id,
    );
    if (!keepShares) {
      db.prepare('DELETE FROM expense_shares WHERE expense_id = ?').run(id);
      const insertShare = db.prepare(
        'INSERT INTO expense_shares (expense_id, user_id, share_cents, weight) VALUES (?, ?, ?, ?)',
      );
      for (const share of shares) {
        insertShare.run(id, share.userId, share.shareCents, share.weight);
      }
    }
    logActivity({
      groupId: existing.group_id,
      userId: req.user!.id,
      type: 'expense_updated',
      payload: {
        expenseId: id,
        description: data.description,
        amountCents,
        currency: existing.currency,
        category: data.category,
      },
    });
  })();

  res.json({ expense: getExpenseById(id) });
});

expensesRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL')
    .get(id) as
    | {
        id: number;
        group_id: number;
        description: string;
        amount_cents: number;
        currency: string;
        updated_at: string;
      }
    | undefined;
  if (!existing) throw new HttpError(404, 'Spesa non trovata');
  requireSpaceMember(req.user!.id);

  const expected = typeof req.query.expectedUpdatedAt === 'string' ? req.query.expectedUpdatedAt : undefined;
  if (expected && expected !== existing.updated_at) {
    throw new HttpError(
      409,
      'La spesa è stata modificata nel frattempo. Ricarica i dati e riprova.',
    );
  }

  db.transaction(() => {
    db.prepare('UPDATE expenses SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
      nowIso(),
      nowIso(),
      id,
    );
    logActivity({
      groupId: existing.group_id,
      userId: req.user!.id,
      type: 'expense_deleted',
      payload: {
        expenseId: id,
        description: existing.description,
        amountCents: existing.amount_cents,
        currency: existing.currency,
      },
    });
  })();

  res.json({ ok: true });
});

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Scrivi un commento').max(1000, 'Commento troppo lungo'),
});

expensesRouter.post('/:id/comments', (req, res) => {
  const expense = getExpenseById(Number(req.params.id));
  if (!expense) throw new HttpError(404, 'Spesa non trovata');
  requireSpaceMember(req.user!.id);
  const data = parseBody(commentSchema, req.body);
  const createdAt = nowIso();

  const info = db
    .prepare('INSERT INTO comments (expense_id, user_id, body, created_at) VALUES (?, ?, ?, ?)')
    .run(expense.id, req.user!.id, data.body, createdAt);

  logActivity({
    groupId: expense.groupId,
    userId: req.user!.id,
    type: 'comment_added',
    payload: {
      expenseId: expense.id,
      commentId: Number(info.lastInsertRowid),
    },
  });

  notifyOthers(req.user!.id, {
    title: 'Nuovo commento',
    body: `${req.user!.name} su “${expense.description}”: ${data.body.slice(0, 100)}`,
    url: `/spese/${expense.id}`,
    tag: `expense-${expense.id}`,
  });

  const comment = listComments(expense.id).find(
    (item) => item.id === Number(info.lastInsertRowid),
  );
  res.status(201).json({ comment });
});

expensesRouter.delete('/:id/comments/:commentId', (req, res) => {
  const comment = db
    .prepare(
      `SELECT c.id, c.user_id, e.group_id
       FROM comments c JOIN expenses e ON e.id = c.expense_id
       WHERE c.id = ? AND c.expense_id = ?`,
    )
    .get(Number(req.params.commentId), Number(req.params.id)) as
    | { id: number; user_id: number; group_id: number }
    | undefined;
  if (!comment) throw new HttpError(404, 'Commento non trovato');
  requireSpaceMember(req.user!.id);
  if (comment.user_id !== req.user!.id) {
    throw new HttpError(403, 'Puoi eliminare solo i tuoi commenti');
  }
  db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
  res.json({ ok: true });
});

export type { SplitType };
