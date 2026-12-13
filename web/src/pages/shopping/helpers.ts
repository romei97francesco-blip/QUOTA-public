import { useEffect, useRef, type RefObject } from 'react';
import { ArrowDownAZ } from 'lucide-react';
import { readPref, userPrefKey } from '../../lib/prefs';
import {
  categoriesFor,
  shoppingCategoryOf,
  type ShoppingCategory,
} from '../../lib/shopping';
import type { PublicUser, ShoppingItem } from '../../lib/types';

export const SORT_KEY = 'quota:shopping:sort';
export const NEW_CATEGORY = '__new__';
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Posizioni dei pulsanti flottanti e dei pannelli ancorati (stessa colonna della Home).
export const FAB_RIGHT = 'right-4 md:right-[max(1.5rem,calc((100vw-56rem)/2+1.5rem))]';
export const FAB_BOTTOM = 'bottom-[calc(env(safe-area-inset-bottom)_+_5.75rem)] md:bottom-6';
export const FAB_BOTTOM_ABOVE =
  'bottom-[calc(env(safe-area-inset-bottom)_+_10rem)] md:bottom-[5.75rem]';
export const PANEL_BOTTOM = 'bottom-[calc(env(safe-area-inset-bottom)_+_10rem)] md:bottom-24';
export const PANEL_BOTTOM_ABOVE =
  'bottom-[calc(env(safe-area-inset-bottom)_+_14.25rem)] md:bottom-[10rem]';

/** Escape e focus trap per i pannelli flottanti ancorati ai pulsanti. */
export function usePanelKeys(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, panelRef]);
}

export const EMPTY_ITEMS: ShoppingItem[] = [];
export const EMPTY_MEMBERS: PublicUser[] = [];

export type SortMode = 'category' | 'alpha';

// Synthetic section header used when the list is sorted as a flat list.
export const FLAT_CATEGORIES: Record<'alpha', ShoppingCategory> = {
  alpha: {
    id: '__alpha__',
    label: 'A–Z',
    icon: ArrowDownAZ,
    color: '#9aa3b2',
    soft: 'rgba(154,163,178,0.14)',
  },
};

/** Raggruppa una lista per categoria (o in un'unica sezione A–Z). */
export function groupByCategory(list: ShoppingItem[], sort: SortMode) {
  if (sort === 'alpha') {
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'it'));
    return sorted.length > 0 ? [{ category: FLAT_CATEGORIES.alpha, items: sorted }] : [];
  }
  return categoriesFor(list)
    .map((category) => ({
      category,
      items: list
        .filter((item) => shoppingCategoryOf(item.category).id === category.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'it')),
    }))
    .filter((group) => group.items.length > 0);
}

export function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function loadSort(userId: number | undefined): SortMode {
  const value = readPref(userPrefKey(SORT_KEY, userId));
  if (value === 'alpha' || value === 'category') return value;
  return 'category';
}

export function haptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(8);
    } catch {
      /* ignore */
    }
  }
}

export type ItemAction = (item: ShoppingItem) => void;
export type ItemMode = 'catalog' | 'needed' | 'done';
