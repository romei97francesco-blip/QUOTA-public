import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import {
  checkLoginRate,
  clearLoginFailures,
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  hashToken,
  newToken,
  recordLoginFailure,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { nowIso } from '../lib/money.js';
import { parseBody } from '../lib/validate.js';
import { getSpace, requireSpaceMember } from '../services/access.js';
import { listMembers } from '../services/queries.js';
import { logActivity } from '../services/activity.js';
import { notifyUsers } from '../services/push.js';
import type { PublicUser, UserRow } from '../types.js';
import { toPublicUser } from '../types.js';

export const authRouter = Router();

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Il nome utente deve avere almeno 3 caratteri')
  .max(32, 'Il nome utente \u00e8 troppo lungo')
  .regex(
    /^[a-zA-Z0-9._-]+$/,
    'Il nome utente pu\u00f2 contenere solo lettere, numeri, punto, trattino e underscore',
  );

const passwordSchema = z
  .string()
  .min(8, 'La password deve avere almeno 8 caratteri')
  .max(200, 'La password \u00e8 troppo lunga');

const setupSchema = z.object({
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'Valuta non valida')
    .transform((value) => value.toUpperCase())
    .default('EUR'),
  name: z.string().trim().min(1, 'Inserisci il tuo nome').max(60),
  username: usernameSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Inserisci il nome utente'),
  password: z.string().min(1, 'Inserisci la password'),
});

function userCount(): number {
  return (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
}

authRouter.get('/status', (_req, res) => {
  const count = userCount();
  res.json({ configured: count > 0, memberCount: count });
});

authRouter.post('/setup', (req, res) => {
  const data = parseBody(setupSchema, req.body);
  const createdAt = nowIso();
  const passwordHash = hashPassword(data.password);

  const outcome = db.transaction(() => {
    // Il controllo va dentro la transazione: due richieste concorrenti non devono
    // poter creare due utenti iniziali (il DB serializza le transazioni).
    if (userCount() > 0) throw new HttpError(409, 'Configurazione gi\u00e0 completata');

    const userInfo = db
      .prepare(
        'INSERT INTO users (name, username, password_hash, color, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(data.name, data.username, passwordHash, '#0f766e', createdAt);
    const userId = Number(userInfo.lastInsertRowid);

    // Un unico spazio condiviso: la valuta scelta alla configurazione resta
    // modificabile dal profilo finché non ci sono movimenti.
    const space = getSpace();
    db.prepare('UPDATE groups SET currency = ? WHERE id = ?').run(data.currency, space.id);
    db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(
      space.id,
      userId,
    );

    const token = createSession(userId);
    const user = db
      .prepare('SELECT id, name, username, color FROM users WHERE id = ?')
      .get(userId) as PublicUser;
    return { token, user };
  })();

  setSessionCookie(res, outcome.token);
  res.status(201).json({ user: outcome.user, members: listMembers() });
});

authRouter.post('/login', (req, res) => {
  const data = parseBody(loginSchema, req.body);
  const rateKey = `${req.ip ?? 'unknown'}|${data.username.toLowerCase()}`;
  checkLoginRate(rateKey);

  const user = db
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(data.username) as UserRow | undefined;
  if (!user || !verifyPassword(data.password, user.password_hash)) {
    recordLoginFailure(rateKey);
    throw new HttpError(401, 'Nome utente o password non corretti');
  }

  clearLoginFailures(rateKey);
  const token = createSession(user.id);
  setSessionCookie(res, token);
  res.json({ user: toPublicUser(user), members: listMembers() });
});

authRouter.post('/logout', (req, res) => {
  destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user, members: listMembers() });
});

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Il nome non pu\u00f2 essere vuoto').max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colore non valido').optional(),
});

authRouter.patch('/me', requireAuth, (req, res) => {
  const data = parseBody(profileSchema, req.body);
  if (data.name === undefined && data.color === undefined) {
    throw new HttpError(400, 'Nessuna modifica da salvare');
  }
  db.prepare(
    'UPDATE users SET name = COALESCE(?, name), color = COALESCE(?, color) WHERE id = ?',
  ).run(data.name ?? null, data.color ?? null, req.user!.id);
  const user = db
    .prepare('SELECT id, name, username, color FROM users WHERE id = ?')
    .get(req.user!.id) as PublicUser;
  res.json({ user });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Inserisci la password attuale'),
  newPassword: passwordSchema,
});

authRouter.post('/me/password', requireAuth, (req, res) => {
  const data = parseBody(changePasswordSchema, req.body);
  const row = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(data.currentPassword, row.password_hash)) {
    throw new HttpError(400, 'La password attuale non \u00e8 corretta');
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(data.newPassword),
    req.user!.id,
  );
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user!.id);
  const token = createSession(req.user!.id);
  setSessionCookie(res, token);
  res.json({ ok: true });
});

authRouter.post('/invites', requireAuth, (req, res) => {
  if (userCount() >= config.maxMembers) {
    throw new HttpError(409, 'Hai raggiunto il numero massimo di membri');
  }
  const token = newToken();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 7 * 86_400_000);
  db.transaction(() => {
    db.prepare('DELETE FROM invites WHERE created_by = ? AND used_by IS NULL').run(req.user!.id);
    db.prepare(
      'INSERT INTO invites (token_hash, created_by, created_at, expires_at) VALUES (?, ?, ?, ?)',
    ).run(hashToken(token), req.user!.id, createdAt.toISOString(), expiresAt.toISOString());
  })();
  res.status(201).json({ token, expiresAt: expiresAt.toISOString() });
});

interface InviteInfo {
  created_by: number;
  expires_at: string;
  inviter_name: string;
}

function findInvite(token: string): InviteInfo | undefined {
  return db
    .prepare(
      `SELECT i.created_by, i.expires_at, u.name AS inviter_name
       FROM invites i JOIN users u ON u.id = i.created_by
       WHERE i.token_hash = ? AND i.used_by IS NULL AND i.expires_at > ?`,
    )
    .get(hashToken(token), new Date().toISOString()) as InviteInfo | undefined;
}

authRouter.get('/invites/:token', (req, res) => {
  const invite = findInvite(req.params.token);
  if (!invite) throw new HttpError(404, 'Invito non valido o scaduto');
  res.json({ valid: true, inviterName: invite.inviter_name });
});

const acceptInviteSchema = z.object({
  name: z.string().trim().min(1, 'Inserisci il tuo nome').max(60),
  username: usernameSchema,
  password: passwordSchema,
});

authRouter.post('/invites/:token/accept', (req, res) => {
  const data = parseBody(acceptInviteSchema, req.body);
  const invite = findInvite(req.params.token);
  if (!invite) throw new HttpError(404, 'Invito non valido o scaduto');
  if (userCount() >= config.maxMembers) {
    throw new HttpError(409, 'Numero massimo di membri raggiunto');
  }
  const existing = db.prepare('SELECT 1 FROM users WHERE username = ?').get(data.username);
  if (existing) throw new HttpError(409, 'Nome utente gi\u00e0 in uso');

  const createdAt = nowIso();
  const outcome = db.transaction(() => {
    const info = db
      .prepare(
        'INSERT INTO users (name, username, password_hash, color, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(data.name, data.username, hashPassword(data.password), '#b45309', createdAt);
    const userId = Number(info.lastInsertRowid);

    // Il nuovo membro entra nell'unico spazio condiviso.
    const space = requireSpaceMember(userId);
    logActivity({
      groupId: space.id,
      userId,
      type: 'member_joined',
      payload: { memberName: data.name },
    });

    db.prepare('UPDATE invites SET used_by = ? WHERE token_hash = ?').run(
      userId,
      hashToken(req.params.token),
    );
    const token = createSession(userId);
    const user = db
      .prepare('SELECT id, name, username, color FROM users WHERE id = ?')
      .get(userId) as PublicUser;
    return { token, user };
  })();

  setSessionCookie(res, outcome.token);

  const others = db.prepare('SELECT id FROM users WHERE id <> ?').all(outcome.user.id) as {
    id: number;
  }[];
  notifyUsers(
    others.map((row) => row.id),
    {
      title: 'Nuovo membro in Quota',
      body: `${outcome.user.name} è entrato in Quota`,
      url: '/profilo',
      tag: 'member',
    },
  );

  res.status(201).json({ user: outcome.user, members: listMembers() });
});
