/**
 * Personal preferences stored in `localStorage`.
 *
 * Keys are namespaced by user id so two accounts sharing the same browser do
 * not inherit each other's choices (selected shopping group, ordering,
 * onboarding dismissal). When the user is unknown the base key is used.
 */
export function userPrefKey(base: string, userId: number | undefined | null): string {
  return userId ? `${base}:u${userId}` : base;
}

export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage non disponibile: la preferenza vale solo per questa sessione */
  }
}

export function removePref(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
