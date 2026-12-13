import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { config } from '../config.js';
import { formatCents } from '../lib/money.js';
import { todayInZone } from '../lib/time.js';
import { parseBody } from '../lib/validate.js';
import { spaceMemberIds } from '../services/access.js';
import { createExpense, resolveQuickGroup } from '../services/expenses.js';
import { parseIdempotencyKey } from '../services/idempotency.js';
import { notifyUsers } from '../services/push.js';
import { getExpenseById } from '../services/queries.js';
import type { PublicUser } from '../types.js';

/**
 * Endpoint minimale pensato per i client esterni (Comandi rapidi iOS, widget,
 * script): bastano descrizione e importo. Chi paga è l'utente autenticato, la
 * spesa è divisa in parti uguali tra i membri dello spazio e la data è oggi.
 *
 * Autenticazione: `Authorization: Bearer <token>`.
 */
export const quickExpenseRouter = Router();

const quickExpenseSchema = z.object({
  description: z.string().trim().min(1, 'Aggiungi una descrizione').max(200),
  // Accetta numeri e stringhe numeriche (i Comandi rapidi possono inviare
  // l'importo come testo). Il formato decimale ammesso è documentato: cifre con
  // al massimo un separatore (virgola o punto) e al massimo due decimali.
  // Input ambigui come "1.234,56" o "1,234.56" vengono rifiutati.
  amount: z
    .union([z.number(), z.string()])
    .transform((value) => {
      if (typeof value === 'number') return value;
      const text = value.trim();
      if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return Number.NaN;
      return Number(text.replace(',', '.'));
    })
    .refine(
      (value) => Number.isFinite(value) && value > 0,
      'L\u2019importo deve essere maggiore di zero',
    ),
  // `z.coerce.number()` trasformerebbe `true` in 1: un booleano non è un id.
  groupId: z.preprocess(
    (value) => (typeof value === 'boolean' ? Number.NaN : value),
    z.coerce.number().int().positive().optional(),
  ),
  category: z.string().trim().min(1).max(40).default('general'),
});

interface QuickExpenseData {
  description: string;
  amount: number;
  groupId?: number;
  category: string;
}

function addQuickExpense(user: PublicUser, data: QuickExpenseData, idempotencyKey?: string) {
  const group = resolveQuickGroup(user.id, data.groupId);
  const participants = [...spaceMemberIds()].map((userId) => ({ userId }));

  const { id, replayed } = createExpense(
    user,
    {
      groupId: group.id,
      description: data.description,
      amount: data.amount,
      category: data.category,
      spentOn: todayInZone(new Date(), config.timeZone),
      paidBy: user.id,
      splitType: 'equal',
      participants,
      notes: null,
    },
    idempotencyKey,
  );

  const expense = getExpenseById(id);

  // Conferma all'utente stesso: gli altri membri ricevono già la notifica
  // «Nuova spesa» da `createExpense`, qui vogliamo il riscontro su chi ha
  // appena salvato dalla pagina rapida. Un ritentativo idempotente non
  // reinvia la conferma.
  if (expense && !replayed) {
    notifyUsers([user.id], {
      title: 'Spesa salvata',
      body: `${expense.description} · ${formatCents(expense.amountCents)} ${expense.currency}`,
      url: '/quick',
      tag: 'quick-expense',
    });
  }

  return expense;
}

quickExpenseRouter.post('/', requireAuth, (req, res) => {
  const data = parseBody(quickExpenseSchema, req.body);
  const idempotencyKey = parseIdempotencyKey(req.get('Idempotency-Key') ?? undefined);
  res.status(201).json({ expense: addQuickExpense(req.user!, data, idempotencyKey) });
});
