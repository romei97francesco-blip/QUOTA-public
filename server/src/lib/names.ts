/**
 * Canonical key for product names inside a group.
 *
 * NFKC folds Unicode-equivalent forms (e.g. a decomposed `e` + combining accent
 * and the precomposed `é`), `toLowerCase` handles accented capitals such as
 * `CAFFÈ` → `caffè`, and whitespace is collapsed. The result is used only for
 * comparison: the original name is always preserved for display.
 */
export function normalizeNameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
