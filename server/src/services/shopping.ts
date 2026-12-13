import { db } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { nowIso } from '../lib/money.js';
import { normalizeNameKey } from '../lib/names.js';
import { spaceMemberIds } from './access.js';
import { logActivity } from './activity.js';
import { notifyOthers } from './push.js';
import type { ShoppingItemRow } from '../types.js';

export interface ShoppingItem {
  id: number;
  groupId: number;
  name: string;
  quantity: string;
  category: string;
  checked: boolean;
  needed: boolean;
  assignedTo: number | null;
  createdAt: string;
  updatedAt: string;
  checkedAt: string | null;
}

export interface ShoppingSuggestion {
  name: string;
  category: string | null;
  count: number;
  lastAddedAt: string;
}

export interface ShoppingUser {
  id: number;
  name: string;
}

export interface ShoppingSpace {
  id: number;
}

export interface AddItemInput {
  name: string;
  quantity: string;
  category: string;
  assignedTo?: number | null;
  checked?: boolean;
  needed?: boolean;
}

export interface UpdateItemInput {
  name?: string;
  quantity?: string;
  category?: string;
  checked?: boolean;
  needed?: boolean;
  assignedTo?: number | null;
}

export interface BulkUpdateInput {
  ids: number[];
  assignedTo?: number | null;
  checked?: boolean;
  needed?: boolean;
}

export function toItem(row: ShoppingItemRow): ShoppingItem {
  return {
    id: row.id,
    groupId: row.group_id,
    name: row.name,
    quantity: row.quantity,
    category: row.category,
    checked: row.checked === 1,
    needed: row.needed === 1,
    assignedTo: row.assigned_to,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    checkedAt: row.checked_at,
  };
}

export function getItem(id: number): ShoppingItemRow {
  const row = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(id) as
    | ShoppingItemRow
    | undefined;
  if (!row) throw new HttpError(404, 'Prodotto non trovato');
  return row;
}

/** Rejects an assignee that is not a member of the shared space. */
export function assertAssignee(assignedTo: number | null | undefined): void {
  if (assignedTo === undefined || assignedTo === null) return;
  if (!spaceMemberIds().has(assignedTo)) {
    throw new HttpError(400, 'La persona assegnata non fa parte dello spazio');
  }
}

/**
 * Resolves the (needed, checked) pair so the three states stay consistent:
 * catalog (0,0), list (1,0) and cart (1,1). A product that is not needed can
 * never be in the cart, and a product in the cart is always needed.
 *
 * On `upsert` (adding a product) omitted flags default to "needed, not yet
 * checked", so re-adding a bought product puts it back on the list. On `patch`
 * omitted flags keep the current state.
 */
function resolveState(
  input: { needed?: boolean; checked?: boolean },
  existing: { needed: number; checked: number } | undefined,
  mode: 'upsert' | 'patch',
): { needed: number; checked: number } {
  const fallbackNeeded = mode === 'upsert' ? true : existing ? existing.needed === 1 : true;
  const fallbackChecked = mode === 'upsert' ? false : existing ? existing.checked === 1 : false;
  let needed = input.needed === undefined ? fallbackNeeded : input.needed;
  let checked = input.checked === undefined ? fallbackChecked : input.checked;
  if (!needed) checked = false;
  if (checked) needed = true;
  return { needed: needed ? 1 : 0, checked: checked ? 1 : 0 };
}

/**
 * Adds a product to a group's list. If a product with the same normalized name
 * already exists, it is reactivated instead of duplicated, so two people adding
 * "Latte" at the same time end up with one row.
 */
function upsertItem(
  groupId: number,
  userId: number,
  input: AddItemInput,
): { id: number; reactivated: boolean } {
  const nameKey = normalizeNameKey(input.name);
  const existing = db
    .prepare(
      'SELECT id, checked, needed, checked_at FROM shopping_items WHERE group_id = ? AND name_key = ?',
    )
    .get(groupId, nameKey) as
    | { id: number; checked: number; needed: number; checked_at: string | null }
    | undefined;

  const now = nowIso();
  const state = resolveState(input, existing, 'upsert');

  if (existing) {
    db.prepare(
      `UPDATE shopping_items
       SET checked = ?,
           checked_at = CASE WHEN ? = 1 THEN COALESCE(checked_at, ?) ELSE NULL END,
           needed = ?,
           name_key = ?,
           quantity = CASE WHEN ? <> '' THEN ? ELSE quantity END,
           category = ?,
           assigned_to = COALESCE(?, assigned_to),
           updated_at = ?
       WHERE id = ?`,
    ).run(
      state.checked,
      state.checked,
      now,
      state.needed,
      nameKey,
      input.quantity,
      input.quantity,
      input.category,
      input.assignedTo ?? null,
      now,
      existing.id,
    );
    return { id: existing.id, reactivated: existing.checked === 1 };
  }

  const info = db
    .prepare(
      `INSERT INTO shopping_items
        (group_id, name, name_key, quantity, category, checked, checked_at, needed, created_by, assigned_to, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      groupId,
      input.name,
      nameKey,
      input.quantity,
      input.category,
      state.checked,
      state.checked ? now : null,
      state.needed,
      userId,
      input.assignedTo ?? null,
      now,
      now,
    );

  return { id: Number(info.lastInsertRowid), reactivated: false };
}

export function listItems(groupId: number): ShoppingItem[] {
  const rows = db
    .prepare(
      `SELECT * FROM shopping_items
       WHERE group_id = ?
       ORDER BY checked ASC, category ASC, name COLLATE NOCASE ASC`,
    )
    .all(groupId) as ShoppingItemRow[];
  return rows.map(toItem);
}

interface SuggestionEventRow {
  name: string | null;
  category: string | null;
  created_at: string;
}

/**
 * “I soliti” del gruppo, ricavati dalla cronologia delle aggiunte.
 *
 * La lista corrente viene svuotata spesso, quindi l'unica traccia che
 * sopravvive è il log attività: qui contiamo quante volte ogni prodotto è
 * stato aggiunto e restituiamo i più frequenti. La categoria viene presa
 * dall'evento più recente che la contiene (gli eventi vecchi non l'avevano).
 */
export function suggestions(groupId: number): ShoppingSuggestion[] {
  const rows = db
    .prepare(
      `SELECT json_extract(payload, '$.itemName') AS name,
              json_extract(payload, '$.category') AS category,
              created_at
       FROM activity
       WHERE group_id = ? AND type = 'shopping_added' AND json_valid(payload)
       ORDER BY id DESC
       LIMIT 500`,
    )
    .all(groupId) as SuggestionEventRow[];

  const byName = new Map<
    string,
    { name: string; category: string | null; count: number; lastAddedAt: string }
  >();

  for (const row of rows) {
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name) continue;
    // Le importazioni in blocco registrano un riepilogo tipo "3 prodotti".
    if (/^\d+\s+prodott/i.test(name)) continue;

    const key = name.toLowerCase();
    const existing = byName.get(key);
    if (existing) {
      existing.count += 1;
      // Le righe sono dalla più recente: la prima categoria vista è l'ultima.
      if (!existing.category && row.category) existing.category = row.category;
    } else {
      byName.set(key, {
        name,
        category: row.category,
        count: 1,
        lastAddedAt: row.created_at,
      });
    }
  }

  return [...byName.values()]
    .sort((a, b) => b.count - a.count || b.lastAddedAt.localeCompare(a.lastAddedAt))
    .slice(0, 40);
}

export function addItem(
  space: ShoppingSpace,
  user: ShoppingUser,
  input: AddItemInput,
): { item: ShoppingItem; reactivated: boolean } {
  assertAssignee(input.assignedTo);

  const result = db.transaction(() => {
    const { id, reactivated } = upsertItem(space.id, user.id, input);
    if (!reactivated) {
      logActivity({
        groupId: space.id,
        userId: user.id,
        type: 'shopping_added',
        payload: { itemName: input.name, category: input.category },
      });
    }
    return { id, reactivated };
  })();

  if (!result.reactivated) {
    notifyOthers(user.id, {
      title: 'Lista della spesa',
      body: `${user.name} ha aggiunto “${input.name}”`,
      url: '/lista',
      tag: 'shopping',
    });
  }

  return { item: toItem(getItem(result.id)), reactivated: result.reactivated };
}

export function bulkAdd(
  space: ShoppingSpace,
  user: ShoppingUser,
  items: AddItemInput[],
  silent: boolean,
): number {
  const memberIds = spaceMemberIds();
  for (const item of items) {
    if (item.assignedTo != null && !memberIds.has(item.assignedTo)) {
      throw new HttpError(400, 'La persona assegnata non fa parte dello spazio');
    }
  }

  const added = db.transaction(() => {
    let count = 0;
    for (const item of items) {
      const result = upsertItem(space.id, user.id, item);
      if (!result.reactivated) count += 1;
    }
    if (count > 0 && !silent) {
      logActivity({
        groupId: space.id,
        userId: user.id,
        type: 'shopping_added',
        payload: { itemName: `${count} prodotti` },
      });
    }
    return count;
  })();

  if (added > 0 && !silent) {
    notifyOthers(user.id, {
      title: 'Lista della spesa',
      body: `${user.name} ha aggiunto ${added} ${added === 1 ? 'prodotto' : 'prodotti'}`,
      url: '/lista',
      tag: 'shopping',
    });
  }

  return added;
}

/** Aggiorna in blocco assegnazione, spunta e/o selezione di più prodotti. */
export function bulkUpdate(
  space: ShoppingSpace,
  user: ShoppingUser,
  input: BulkUpdateInput,
): void {
  assertAssignee(input.assignedTo);

  const ids = [...new Set(input.ids)];
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id FROM shopping_items WHERE group_id = ? AND id IN (${placeholders})`)
    .all(space.id, ...ids) as { id: number }[];
  if (rows.length !== ids.length) {
    throw new HttpError(404, 'Prodotto non trovato');
  }

  const now = nowIso();
  db.transaction(() => {
    if (input.assignedTo !== undefined) {
      db.prepare(
        `UPDATE shopping_items SET assigned_to = ?, updated_at = ?
         WHERE group_id = ? AND id IN (${placeholders})`,
      ).run(input.assignedTo, now, space.id, ...ids);
    }
    if (input.needed === false) {
      // Tornare nel catalogo implica uscire dal carrello: stato (0,0).
      db.prepare(
        `UPDATE shopping_items
         SET needed = 0, checked = 0, checked_at = NULL, updated_at = ?
         WHERE group_id = ? AND id IN (${placeholders})`,
      ).run(now, space.id, ...ids);
    } else {
      if (input.needed === true) {
        db.prepare(
          `UPDATE shopping_items SET needed = 1, updated_at = ?
           WHERE group_id = ? AND id IN (${placeholders})`,
        ).run(now, space.id, ...ids);
      }
      if (input.checked !== undefined) {
        // Nel carrello implica "da comprare": stato (1,1).
        db.prepare(
          `UPDATE shopping_items
           SET checked = ?,
               needed = CASE WHEN ? = 1 THEN 1 ELSE needed END,
               checked_at = ?,
               updated_at = ?
           WHERE group_id = ? AND id IN (${placeholders})`,
        ).run(
          input.checked ? 1 : 0,
          input.checked ? 1 : 0,
          input.checked ? now : null,
          now,
          space.id,
          ...ids,
        );
        logActivity({
          groupId: space.id,
          userId: user.id,
          type: 'shopping_checked',
          payload: { itemName: `${ids.length} prodotti`, checked: input.checked },
        });
      }
    }
  })();
}

/** Rimuove in blocco più prodotti e registra un solo evento. */
export function bulkDelete(space: ShoppingSpace, user: ShoppingUser, ids: number[]): number {
  const unique = [...new Set(ids)];
  const placeholders = unique.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id, name FROM shopping_items WHERE group_id = ? AND id IN (${placeholders})`)
    .all(space.id, ...unique) as { id: number; name: string }[];
  if (rows.length === 0) return 0;

  db.transaction(() => {
    db.prepare(`DELETE FROM shopping_items WHERE group_id = ? AND id IN (${placeholders})`).run(
      space.id,
      ...unique,
    );
    logActivity({
      groupId: space.id,
      userId: user.id,
      type: 'shopping_removed',
      payload: { itemName: rows.length === 1 ? rows[0].name : `${rows.length} prodotti` },
    });
  })();

  return rows.length;
}

export function clearChecked(
  space: ShoppingSpace,
  user: ShoppingUser,
): { deleted: number; items: ShoppingItem[] } {
  // I prodotti comprati non vengono eliminati: tornano nel catalogo, così la
  // lista dei prodotti resta persistente tra una spesa e l'altra. Le righe
  // vengono lette prima per offrire comunque un "annulla".
  return db.transaction(() => {
    const rows = db
      .prepare('SELECT * FROM shopping_items WHERE group_id = ? AND checked = 1')
      .all(space.id) as ShoppingItemRow[];
    if (rows.length === 0) return { deleted: 0, items: [] as ShoppingItem[] };

    db.prepare(
      `UPDATE shopping_items
       SET checked = 0, checked_at = NULL, needed = 0, updated_at = ?
       WHERE group_id = ? AND checked = 1`,
    ).run(nowIso(), space.id);
    logActivity({
      groupId: space.id,
      userId: user.id,
      type: 'shopping_cleared',
      payload: { count: rows.length },
    });
    return { deleted: rows.length, items: rows.map(toItem) };
  })();
}

export function updateItem(
  existing: ShoppingItemRow,
  user: ShoppingUser,
  input: UpdateItemInput,
): ShoppingItem {
  assertAssignee(input.assignedTo);

  // Rinomina: normalizza e rifiuta un conflitto invece di fondere due righe,
  // così quantità, categoria e assegnazione non vengono perse.
  let nameKey: string | null = null;
  if (input.name !== undefined) {
    nameKey = normalizeNameKey(input.name);
    const conflict = db
      .prepare('SELECT id FROM shopping_items WHERE group_id = ? AND name_key = ? AND id <> ?')
      .get(existing.group_id, nameKey, existing.id) as { id: number } | undefined;
    if (conflict) {
      throw new HttpError(409, 'Esiste già un prodotto con questo nome');
    }
  }

  const now = nowIso();
  const state = resolveState(input, existing, 'patch');
  const checkedAt = state.checked ? (existing.checked_at ?? now) : null;
  const assignedTo = input.assignedTo === undefined ? existing.assigned_to : input.assignedTo;

  db.transaction(() => {
    db.prepare(
      `UPDATE shopping_items
       SET name = COALESCE(?, name),
           name_key = COALESCE(?, name_key),
           quantity = COALESCE(?, quantity),
           category = COALESCE(?, category),
           checked = ?,
           checked_at = ?,
           needed = ?,
           assigned_to = ?,
           updated_at = ?
       WHERE id = ?`,
    ).run(
      input.name ?? null,
      nameKey,
      input.quantity ?? null,
      input.category ?? null,
      state.checked,
      checkedAt,
      state.needed,
      assignedTo,
      now,
      existing.id,
    );

    // Record who took an item (or put it back) so the feed reflects it.
    if (input.checked !== undefined && state.checked !== existing.checked) {
      logActivity({
        groupId: existing.group_id,
        userId: user.id,
        type: 'shopping_checked',
        payload: { itemName: input.name ?? existing.name, checked: state.checked === 1 },
      });
    }
  })();

  return toItem(getItem(existing.id));
}

export function deleteItem(existing: ShoppingItemRow, user: ShoppingUser): void {
  db.transaction(() => {
    db.prepare('DELETE FROM shopping_items WHERE id = ?').run(existing.id);
    logActivity({
      groupId: existing.group_id,
      userId: user.id,
      type: 'shopping_removed',
      payload: { itemName: existing.name },
    });
  })();
}
