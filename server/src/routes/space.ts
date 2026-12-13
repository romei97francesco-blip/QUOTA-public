import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { parseBody } from '../lib/validate.js';
import { requireSpaceMember } from '../services/access.js';
import { groupBalances } from '../services/balances.js';
import { groupMembers, groupStats, groupSummary } from '../services/queries.js';

export const spaceRouter = Router();
spaceRouter.use(requireAuth);

spaceRouter.get('/', (req, res) => {
  const space = requireSpaceMember(req.user!.id);
  res.json({
    space: groupSummary(space.id, req.user!.id),
    members: groupMembers(space.id),
    balances: groupBalances(space.id),
    stats: groupStats(space.id),
  });
});

const updateSpaceSchema = z.object({
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'Valuta non valida')
    .transform((value) => value.toUpperCase())
    .optional(),
});

spaceRouter.patch('/', (req, res) => {
  const space = requireSpaceMember(req.user!.id);
  const data = parseBody(updateSpaceSchema, req.body);
  if (data.currency === undefined) {
    throw new HttpError(400, 'Nessuna modifica da salvare');
  }

  if (data.currency !== space.currency) {
    const transactions = (
      db
        .prepare(
          `SELECT (SELECT COUNT(*) FROM expenses WHERE group_id = ?)
                + (SELECT COUNT(*) FROM settlements WHERE group_id = ?) AS c`,
        )
        .get(space.id, space.id) as { c: number }
    ).c;
    if (transactions > 0) {
      throw new HttpError(409, 'Non puoi cambiare valuta dopo aver registrato movimenti');
    }
  }

  db.prepare('UPDATE groups SET currency = ? WHERE id = ?').run(data.currency, space.id);
  res.json({ space: groupSummary(space.id, req.user!.id) });
});
