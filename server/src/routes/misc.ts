import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { formatCents } from '../lib/money.js';
import { requireSpaceMember } from '../services/access.js';
import { listActivity } from '../services/queries.js';

export const miscRouter = Router();
miscRouter.use(requireAuth);

miscRouter.get('/activity', (req, res) => {
  // `limit` deve essere un intero: un valore frazionario finirebbe in SQLite come
  // numero non intero (LIMIT 1.5) causando un 500 invece di un 400.
  let limit = 50;
  if (req.query.limit !== undefined) {
    const raw = typeof req.query.limit === 'string' ? req.query.limit.trim() : '';
    const parsed = Number(raw);
    if (raw === '' || !Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
      throw new HttpError(400, 'Parametro limit non valido');
    }
    limit = parsed;
  }
  requireSpaceMember(req.user!.id);
  // `offset` deve essere un intero non negativo: un valore frazionario o
  // negativo finirebbe in SQLite come OFFSET non valido.
  let offset = 0;
  if (req.query.offset !== undefined) {
    const raw = typeof req.query.offset === 'string' ? req.query.offset.trim() : '';
    const parsed = Number(raw);
    if (raw === '' || !Number.isInteger(parsed) || parsed < 0) {
      throw new HttpError(400, 'Parametro offset non valido');
    }
    offset = parsed;
  }
  res.json({
    activity: listActivity(req.user!.id, limit, undefined, offset),
  });
});

const CATEGORY_LABELS: Record<string, string> = {
  general: 'Generale',
  food: 'Cibo e spesa',
  home: 'Casa',
  transport: 'Trasporti',
  utilities: 'Bollette',
  leisure: 'Tempo libero',
  health: 'Salute',
  travel: 'Viaggi',
  gifts: 'Regali',
  other: 'Altro',
};

function csvCell(value: string): string {
  if (/[";\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

interface ExportRow {
  id: number;
  spent_on: string;
  description: string;
  category: string;
  amount_cents: number;
  currency: string;
  payer_name: string;
}

miscRouter.get('/export.csv', (req, res) => {
  const space = requireSpaceMember(req.user!.id);

  const rows = db
    .prepare(
      `SELECT e.id, e.spent_on, e.description, e.category,
              e.amount_cents, e.currency, u.name AS payer_name
       FROM expenses e
       JOIN users u ON u.id = e.paid_by
       WHERE e.deleted_at IS NULL AND e.group_id = ?
       ORDER BY e.spent_on DESC, e.id DESC`,
    )
    .all(space.id) as ExportRow[];

  // Una sola query per tutte le quote: evitiamo una query per ogni riga CSV.
  const sharesByExpense = new Map<number, { name: string; share_cents: number }[]>();
  if (rows.length > 0) {
    const ids = rows.map((row) => row.id);
    const placeholders = ids.map(() => '?').join(',');
    const shareRows = db
      .prepare(
        `SELECT s.expense_id, u.name AS name, s.share_cents AS share_cents
         FROM expense_shares s JOIN users u ON u.id = s.user_id
         WHERE s.expense_id IN (${placeholders})
         ORDER BY s.expense_id, u.name`,
      )
      .all(...ids) as { expense_id: number; name: string; share_cents: number }[];
    for (const share of shareRows) {
      const list = sharesByExpense.get(share.expense_id) ?? [];
      list.push({ name: share.name, share_cents: share.share_cents });
      sharesByExpense.set(share.expense_id, list);
    }
  }

  const lines: string[] = [];
  lines.push(
    ['Data', 'Descrizione', 'Categoria', 'Importo', 'Valuta', 'Pagato da', 'Diviso tra']
      .map(csvCell)
      .join(';'),
  );

  for (const row of rows) {
    const shares = sharesByExpense.get(row.id) ?? [];
    const split = shares.map((s) => `${s.name}: ${formatCents(s.share_cents)}`).join(' | ');
    lines.push(
      [
        row.spent_on,
        row.description,
        CATEGORY_LABELS[row.category] ?? row.category,
        formatCents(row.amount_cents),
        row.currency,
        row.payer_name,
        split,
      ]
        .map(csvCell)
        .join(';'),
    );
  }

  const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
  const filename = `quota-export-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});
