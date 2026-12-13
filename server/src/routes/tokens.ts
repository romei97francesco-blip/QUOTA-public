import { Router } from 'express';
import { z } from 'zod';
import { hashToken, newToken, requireAuth } from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { nowIso } from '../lib/money.js';
import { parseBody } from '../lib/validate.js';

export const tokensRouter = Router();
tokensRouter.use(requireAuth);

const MAX_TOKENS_PER_USER = 20;

interface TokenRow {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

function listTokens(userId: number): TokenRow[] {
  return db
    .prepare(
      `SELECT id, name, created_at, last_used_at, expires_at
       FROM api_tokens WHERE user_id = ? ORDER BY id DESC`,
    )
    .all(userId) as TokenRow[];
}

tokensRouter.get('/', (req, res) => {
  res.json({
    tokens: listTokens(req.user!.id).map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
      expiresAt: row.expires_at,
    })),
  });
});

const createTokenSchema = z.object({
  name: z.string().trim().min(1, 'Dai un nome al token').max(60),
  expiresInDays: z.number().int().min(1).max(3650).optional().nullable(),
});

tokensRouter.post('/', (req, res) => {
  const data = parseBody(createTokenSchema, req.body);
  // Il limite di 20 vale solo per i token attivi: quelli scaduti restano nello
  // storico e non impediscono di crearne di nuovi.
  const now = nowIso();
  const count = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM api_tokens
         WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?)`,
      )
      .get(req.user!.id, now) as { c: number }
  ).c;
  if (count >= MAX_TOKENS_PER_USER) {
    throw new HttpError(409, 'Hai raggiunto il numero massimo di token attivi');
  }

  // Prefisso riconoscibile: aiuta a capire che si tratta di un token Quota.
  const token = `qta_${newToken()}`;
  const createdAt = nowIso();
  const expiresAt = data.expiresInDays
    ? new Date(Date.now() + data.expiresInDays * 86_400_000).toISOString()
    : null;

  const info = db
    .prepare(
      `INSERT INTO api_tokens (user_id, name, token_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(req.user!.id, data.name, hashToken(token), createdAt, expiresAt);

  // Il valore in chiaro è restituito solo qui: in DB resta solo l'hash.
  res.status(201).json({
    token: {
      id: Number(info.lastInsertRowid),
      name: data.name,
      token,
      createdAt,
      lastUsedAt: null,
      expiresAt,
    },
  });
});

tokensRouter.delete('/:id', (req, res) => {
  const info = db
    .prepare('DELETE FROM api_tokens WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.user!.id);
  if (info.changes === 0) throw new HttpError(404, 'Token non trovato');
  res.json({ ok: true });
});
