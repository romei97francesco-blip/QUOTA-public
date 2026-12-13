import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config, SESSION_COOKIE } from './config.js';
import { db } from './db.js';
import { HttpError } from './lib/errors.js';
import type { PublicUser } from './types.js';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function newToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function createSession(userId: number): string {
  const token = newToken();
  const created = new Date();
  const expires = new Date(created.getTime() + config.sessionDays * 86_400_000);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(created.toISOString());
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(hashToken(token), userId, created.toISOString(), expires.toISOString());
  return token;
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionDays * 86_400_000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function destroySession(req: Request): void {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
}

function bearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || undefined;
}

interface ApiTokenAuthRow extends PublicUser {
  expires_at: string | null;
  last_used_at: string | null;
}

/**
 * Risolve l'utente da un token API in chiaro (header `Authorization: Bearer`),
 * aggiornando `last_used_at` al massimo una volta al minuto.
 */
export function userForApiToken(token: string): PublicUser | undefined {
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.username, u.color, t.expires_at, t.last_used_at
       FROM api_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?`,
    )
    .get(tokenHash) as ApiTokenAuthRow | undefined;

  if (!row) return undefined;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    // Un token scaduto non autentica più, ma resta nello storico: non lo
    // cancelliamo arbitrariamente (l'utente può vederlo come scaduto e
    // revocarlo). Il limite di 20 token si applica solo a quelli attivi.
    return undefined;
  }
  // Aggiorna `last_used_at` al massimo una volta al minuto: il widget può
  // chiamare l'API spesso e non serve una scrittura per ogni richiesta.
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 60_000) {
    db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE token_hash = ?').run(
      new Date().toISOString(),
      tokenHash,
    );
  }
  return { id: row.id, name: row.name, username: row.username, color: row.color };
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  // I token API hanno la precedenza: un client esterno (es. Comandi rapidi iOS)
  // non ha cookie di sessione e si autentica con `Authorization: Bearer …`.
  // Se l'header è presente ma il token non è valido, non ricadiamo sul cookie:
  // un token errato deve fallire, non essere mascherato da una sessione browser.
  const bearer = bearerToken(req);
  if (bearer) {
    const user = userForApiToken(bearer);
    if (user) req.user = user;
    next();
    return;
  }

  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (token) {
    const row = db
      .prepare(
        `SELECT u.id, u.name, u.username, u.color, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(hashToken(token)) as (PublicUser & { expires_at: string }) | undefined;
    if (row && new Date(row.expires_at).getTime() > Date.now()) {
      req.user = {
        id: row.id,
        name: row.name,
        username: row.username,
        color: row.color,
      };
    } else if (row) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new HttpError(401, 'Devi accedere per continuare');
  next();
}

const ATTEMPT_WINDOW_MS = 10 * 60_000;
const MAX_ATTEMPT_ENTRIES = 10_000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function pruneExpiredAttempts(now = Date.now()): void {
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(key);
  }
}

// Le chiavi includono lo username, quindi input arbitrario non deve poter far
// crescere la mappa senza limite: potatura periodica delle voci scadute.
const attemptsSweeper = setInterval(() => pruneExpiredAttempts(), 60_000);
attemptsSweeper.unref?.();

export function checkLoginRate(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt <= now) {
    attempts.delete(key);
    return;
  }
  if (entry && entry.count >= 8) {
    throw new HttpError(429, 'Troppi tentativi di accesso. Riprova tra qualche minuto.');
  }
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  if (!attempts.has(key) && attempts.size >= MAX_ATTEMPT_ENTRIES) {
    pruneExpiredAttempts(now);
    if (attempts.size >= MAX_ATTEMPT_ENTRIES) {
      const oldestKey = attempts.keys().next().value;
      if (oldestKey !== undefined) attempts.delete(oldestKey);
    }
  }
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
