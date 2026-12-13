import { db } from '../db.js';
import { nowIso } from '../lib/money.js';
import type { GroupRow } from '../types.js';

// L'app è pensata per un unico spazio condiviso (una coppia o una famiglia).
// Il modello dati storico usa ancora la tabella `groups` e le colonne
// `group_id`: qui le trattiamo come dettagli interni di quell'unico spazio, così
// le spese, i saldi, la lista e l'attività restano invariati senza migrazioni
// distruttive.
const SPACE_NAME = 'Quota';
const SPACE_EMOJI = '🏠';
const DEFAULT_CURRENCY = 'EUR';

/**
 * Restituisce lo spazio condiviso. Se il database non ne contiene ancora uno
 * (installazione nuova o dati molto vecchi) lo crea con i valori predefiniti.
 */
export function getSpace(): GroupRow {
  const existing = db.prepare('SELECT * FROM groups ORDER BY id LIMIT 1').get() as
    | GroupRow
    | undefined;
  if (existing) return existing;

  const info = db
    .prepare(
      'INSERT INTO groups (name, emoji, currency, created_by, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(SPACE_NAME, SPACE_EMOJI, DEFAULT_CURRENCY, null, nowIso());
  return db.prepare('SELECT * FROM groups WHERE id = ?').get(Number(info.lastInsertRowid)) as GroupRow;
}

/**
 * Garantisce che l'utente faccia parte dello spazio. Tutti gli account
 * dell'installazione condividono lo stesso spazio, quindi l'iscrizione viene
 * creata al bisogno (utile anche per dati creati prima di questa semplificazione).
 */
export function requireSpaceMember(userId: number): GroupRow {
  const space = getSpace();
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(
    space.id,
    userId,
  );
  return space;
}

export function spaceMemberIds(): Set<number> {
  const space = getSpace();
  const rows = db
    .prepare('SELECT user_id FROM group_members WHERE group_id = ?')
    .all(space.id) as { user_id: number }[];
  return new Set(rows.map((row) => row.user_id));
}
