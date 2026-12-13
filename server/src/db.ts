import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { normalizeNameKey } from './lib/names.js';
import { nowIso } from './lib/money.js';
import { SCHEMA } from './schema.js';

fs.mkdirSync(config.dataDir, { recursive: true });

export const db = new Database(path.join(config.dataDir, 'quota.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.exec(SCHEMA);

/**
 * The app has no external migration runner: schema changes are applied at boot
 * as versioned, transactional and idempotent migrations. Each version is
 * recorded in `schema_migrations` and skipped on subsequent boots, so a restart
 * never re-runs a data backfill (for example, it never reactivates the whole
 * shopping catalog).
 */
function hasColumn(table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return columns.some((entry) => entry.name === column);
}

function isApplied(version: string): boolean {
  return Boolean(
    db.prepare('SELECT 1 FROM schema_migrations WHERE version = ?').get(version),
  );
}

function applyMigration(version: string, run: () => void): void {
  if (isApplied(version)) return;
  db.transaction(() => {
    run();
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      version,
      nowIso(),
    );
  })();
}

/**
 * Applies every pending migration. Exported so tests can simulate a second boot
 * and prove that data backfills are not re-run.
 */
export function runMigrations(): void {
  applyMigration('001_shopping_assigned_to', () => {
    if (!hasColumn('shopping_items', 'assigned_to')) {
      db.exec(
        'ALTER TABLE shopping_items ADD COLUMN assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL',
      );
    }
  });

  // Older schemas had only `checked`: every existing row was either on the list
  // (checked = 0) or in the cart (checked = 1). When adding `needed` we must keep
  // those rows visible, so they become needed = 1 instead of falling back into the
  // catalog. Fresh databases already have the column and skip this branch.
  applyMigration('002_shopping_needed', () => {
    if (!hasColumn('shopping_items', 'needed')) {
      db.exec('ALTER TABLE shopping_items ADD COLUMN needed INTEGER NOT NULL DEFAULT 0');
      db.exec('UPDATE shopping_items SET needed = 1');
    }
  });

  applyMigration('003_shopping_name_key', () => {
    if (!hasColumn('shopping_items', 'name_key')) {
      db.exec('ALTER TABLE shopping_items ADD COLUMN name_key TEXT');
    }
    // The normalization runs in JS (SQLite's lower() is ASCII-only), so it cannot
    // be a plain SQL UPDATE. Only rows without a key are touched.
    const missingKeys = db
      .prepare('SELECT id, name FROM shopping_items WHERE name_key IS NULL')
      .all() as { id: number; name: string }[];
    if (missingKeys.length > 0) {
      const update = db.prepare('UPDATE shopping_items SET name_key = ? WHERE id = ?');
      for (const row of missingKeys) update.run(normalizeNameKey(row.name), row.id);
    }
  });

  // L'app non gestisce più più gruppi: tutti i dati confluiscono in un unico
  // spazio condiviso. La tabella `groups` resta come dettaglio interno (una sola
  // riga), così spese, saldi, lista e attività continuano a funzionare senza
  // riscrivere lo schema. La migrazione è idempotente e unisce eventuali gruppi
  // preesistenti nello spazio con l'id più basso.
  applyMigration('004_single_space', () => {
    const groups = db.prepare('SELECT id FROM groups ORDER BY id').all() as { id: number }[];

    if (groups.length === 0) {
      const users = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
      if (users === 0) return;
      const info = db
        .prepare(
          'INSERT INTO groups (name, emoji, currency, created_by, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run('Quota', '🏠', 'EUR', null, nowIso());
      const spaceId = Number(info.lastInsertRowid);
      db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) SELECT ?, id FROM users').run(
        spaceId,
      );
      return;
    }

    const spaceId = groups[0].id;

    // Sposta ogni dato nello spazio unico prima di eliminare gli altri gruppi.
    db.prepare('UPDATE expenses SET group_id = ? WHERE group_id <> ?').run(spaceId, spaceId);
    db.prepare('UPDATE settlements SET group_id = ? WHERE group_id <> ?').run(spaceId, spaceId);
    db.prepare('UPDATE activity SET group_id = ? WHERE group_id IS NOT NULL AND group_id <> ?').run(
      spaceId,
      spaceId,
    );
    db.prepare('UPDATE shopping_items SET group_id = ? WHERE group_id <> ?').run(spaceId, spaceId);
    db.prepare(
      'INSERT OR IGNORE INTO group_members (group_id, user_id) SELECT ?, user_id FROM group_members WHERE group_id <> ?',
    ).run(spaceId, spaceId);

    // Dopo l'unione possono esistere prodotti omonimi: teniamo la riga più
    // utile (in lista, poi nel carrello, poi nel catalogo) ed eliminiamo i
    // duplicati, così la lista non mostra lo stesso prodotto due volte.
    const items = db
      .prepare(
        `SELECT id, name_key FROM shopping_items
          WHERE group_id = ?
          ORDER BY name_key,
            CASE WHEN needed = 1 AND checked = 0 THEN 0
                 WHEN needed = 1 THEN 1
                 ELSE 2 END,
            id`,
      )
      .all(spaceId) as { id: number; name_key: string | null }[];
    const seen = new Set<string>();
    const remove = db.prepare('DELETE FROM shopping_items WHERE id = ?');
    for (const item of items) {
      const key = item.name_key ?? `__id_${item.id}`;
      if (seen.has(key)) remove.run(item.id);
      else seen.add(key);
    }

    db.prepare('DELETE FROM groups WHERE id <> ?').run(spaceId);
    db.prepare('UPDATE groups SET archived = 0 WHERE id = ?').run(spaceId);
    db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) SELECT ?, id FROM users').run(
      spaceId,
    );
  });

  db.exec('CREATE INDEX IF NOT EXISTS idx_shopping_name_key ON shopping_items(group_id, name_key)');
}

runMigrations();
