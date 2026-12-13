import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { isValidDate, formatCents, nowIso, toCents } from '../lib/money.js';
import { parseBody } from '../lib/validate.js';
import { requireSpaceMember, spaceMemberIds } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { findIdempotent, parseIdempotencyKey, rememberIdempotent } from '../services/idempotency.js';
import { notifyUsers } from '../services/push.js';
import { listSettlements } from '../services/queries.js';

export const settlementsRouter = Router();
settlementsRouter.use(requireAuth);

settlementsRouter.get('/', (req, res) => {
  requireSpaceMember(req.user!.id);
  res.json({ settlements: listSettlements(req.user!.id) });
});

const settlementSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  fromUser: z.number().int().positive(),
  toUser: z.number().int().positive(),
  amount: z.number().gt(0, 'L\u2019importo deve essere maggiore di zero'),
  settledOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data non valida'),
  note: z.string().trim().max(500).optional().nullable(),
});

settlementsRouter.post('/', (req, res) => {
  const data = parseBody(settlementSchema, req.body);
  const idempotencyKey = parseIdempotencyKey(req.get('Idempotency-Key') ?? undefined);

  // Un ritentativo con la stessa chiave restituisce la saldatura già creata
  // senza scrivere di nuovo né reinviare notifiche.
  if (idempotencyKey) {
    const existingId = findIdempotent(req.user!.id, 'settlement_create', idempotencyKey);
    if (existingId !== null) {
      const settlement = listSettlements(req.user!.id).find((item) => item.id === existingId);
      res.status(201).json({ settlement });
      return;
    }
  }

  const group = requireSpaceMember(req.user!.id);

  if (data.fromUser === data.toUser) {
    throw new HttpError(400, 'Chi paga e chi riceve devono essere persone diverse');
  }
  if (!isValidDate(data.settledOn)) throw new HttpError(400, 'Data non valida');

  const memberIds = spaceMemberIds();
  if (!memberIds.has(data.fromUser) || !memberIds.has(data.toUser)) {
    throw new HttpError(400, 'Entrambe le persone devono far parte dello spazio');
  }

  const amountCents = toCents(data.amount);
  const from = db
    .prepare('SELECT id, name FROM users WHERE id = ?')
    .get(data.fromUser) as { id: number; name: string };
  const to = db
    .prepare('SELECT id, name FROM users WHERE id = ?')
    .get(data.toUser) as { id: number; name: string };
  const createdAt = nowIso();

  const id = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO settlements
          (group_id, from_user, to_user, amount_cents, currency, settled_on, note, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        group.id,
        data.fromUser,
        data.toUser,
        amountCents,
        group.currency,
        data.settledOn,
        data.note ?? null,
        req.user!.id,
        createdAt,
      );
    const settlementId = Number(info.lastInsertRowid);

    logActivity({
      groupId: group.id,
      userId: req.user!.id,
      type: 'settlement_created',
      payload: {
        settlementId,
        fromName: from.name,
        toName: to.name,
        amountCents,
        currency: group.currency,
      },
    });
    if (idempotencyKey) {
      rememberIdempotent(req.user!.id, 'settlement_create', idempotencyKey, settlementId);
    }
    return settlementId;
  })();

  notifyUsers(
    [data.fromUser, data.toUser].filter((userId) => userId !== req.user!.id),
    {
      title: 'Saldatura',
      body: `${from.name} → ${to.name} · ${formatCents(amountCents)} ${group.currency}`,
      url: '/',
      tag: `settlement-${id}`,
    },
  );

  const settlement = listSettlements(req.user!.id).find((item) => item.id === id);
  res.status(201).json({ settlement });
});

settlementsRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM settlements WHERE id = ? AND deleted_at IS NULL')
    .get(id) as
    | {
        id: number;
        group_id: number;
        from_user: number;
        to_user: number;
        amount_cents: number;
        currency: string;
      }
    | undefined;
  if (!existing) throw new HttpError(404, 'Saldatura non trovata');
  requireSpaceMember(req.user!.id);

  const from = db
    .prepare('SELECT name FROM users WHERE id = ?')
    .get(existing.from_user) as { name: string };
  const to = db
    .prepare('SELECT name FROM users WHERE id = ?')
    .get(existing.to_user) as { name: string };

  db.transaction(() => {
    db.prepare('UPDATE settlements SET deleted_at = ? WHERE id = ?').run(nowIso(), id);
    logActivity({
      groupId: existing.group_id,
      userId: req.user!.id,
      type: 'settlement_deleted',
      payload: {
        settlementId: id,
        fromName: from.name,
        toName: to.name,
        amountCents: existing.amount_cents,
        currency: existing.currency,
      },
    });
  })();

  res.json({ ok: true });
});
