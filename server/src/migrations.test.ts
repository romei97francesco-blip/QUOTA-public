import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import Database from 'better-sqlite3';

// B2 — le migrazioni sono versionate, transazionali e idempotenti. Questo test
// crea un database con lo schema vecchio (senza `needed`) prima di importare
// `db.ts`, poi simula un secondo avvio per verificare che il backfill non
// riattivi l'intero catalogo.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-mig-'));
process.env.DATA_DIR = dataDir;
process.env.WEB_DIST = path.join(dataDir, 'web-dist-assente');
process.env.NODE_ENV = 'test';

const dbPath = path.join(dataDir, 'quota.db');
const legacy = new Database(dbPath);
legacy.exec(`
  CREATE TABLE shopping_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'other',
    checked INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    checked_at TEXT
  );
`);
legacy
  .prepare(
    `INSERT INTO shopping_items (group_id, name, checked, created_at, updated_at)
     VALUES (1, 'Latte', 0, '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
            (1, 'Pane', 1, '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z')`,
  )
  .run();
legacy.close();

const { db, runMigrations } = await import('./db.js');

test('B2: i prodotti del vecchio schema restano in lista o nel carrello', () => {
  const rows = db
    .prepare('SELECT name, needed, checked, name_key FROM shopping_items ORDER BY name')
    .all() as { name: string; needed: number; checked: number; name_key: string }[];
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.needed, 1, `${row.name} deve restare visibile`);
  }
  assert.equal(rows.find((row) => row.name === 'Pane')?.checked, 1);
  assert.equal(rows.find((row) => row.name === 'Latte')?.name_key, 'latte');
});

test('B2: le migrazioni sono registrate e non si ripetono al secondo avvio', () => {
  const versions = db
    .prepare('SELECT version FROM schema_migrations ORDER BY version')
    .all() as { version: string }[];
  assert.deepEqual(
    versions.map((row) => row.version),
    [
      '001_shopping_assigned_to',
      '002_shopping_needed',
      '003_shopping_name_key',
      '004_single_space',
    ],
  );

  // Simula un prodotto tornato nel catalogo dopo la migrazione.
  db.prepare("UPDATE shopping_items SET needed = 0 WHERE name = 'Pane'").run();
  runMigrations();
  const pane = db
    .prepare("SELECT needed FROM shopping_items WHERE name = 'Pane'")
    .get() as { needed: number };
  assert.equal(pane.needed, 0, 'un secondo avvio non deve riattivare il catalogo');
});

test('B2: un database nuovo parte già con lo schema completo', () => {
  const columns = db.prepare('PRAGMA table_info(shopping_items)').all() as { name: string }[];
  const names = columns.map((column) => column.name);
  for (const required of ['needed', 'name_key', 'assigned_to']) {
    assert.ok(names.includes(required), `manca la colonna ${required}`);
  }
});

test.after(() => {
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
