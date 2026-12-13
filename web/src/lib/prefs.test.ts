import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPref, removePref, userPrefKey, writePref } from './prefs';

class MemoryStorage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

test('userPrefKey separa le preferenze per utente', () => {
  assert.equal(userPrefKey('shopping.group', 7), 'shopping.group:u7');
  assert.equal(userPrefKey('shopping.group', undefined), 'shopping.group');
  assert.notEqual(userPrefKey('k', 1), userPrefKey('k', 2));
});

test('readPref e writePref usano localStorage quando disponibile', () => {
  const storage = new MemoryStorage();
  (globalThis as { localStorage?: Storage }).localStorage = storage as unknown as Storage;

  writePref('k', 'v');
  assert.equal(readPref('k'), 'v');
  removePref('k');
  assert.equal(readPref('k'), null);
});
