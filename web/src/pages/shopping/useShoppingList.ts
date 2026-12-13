import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/Toast';
import { ApiError, api } from '../../lib/api';
import { celebrate } from '../../lib/celebrate';
import { relativeTime } from '../../lib/format';
import { useActivity, useShoppingItems, useSpace } from '../../lib/queries';
import { useSession } from '../../lib/session';
import { useTabActive } from '../../lib/tabVisibility';
import { guessCategory } from '../../lib/shopping';
import type { ShoppingItem } from '../../lib/types';
import { EMPTY_ITEMS, EMPTY_MEMBERS, haptic } from './helpers';

/**
 * Data layer for the shopping list: queries, derived collections and the
 * mutations that talk to the API. UI state (panels, selection, dialogs) stays
 * in the page so this hook can be reused and tested in isolation.
 */
export function useShoppingList() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const session = useSession();
  const meId = session.user?.id;
  const tabActive = useTabActive();

  const spaceQuery = useSpace();
  const itemsQuery = useShoppingItems();
  const activityQuery = useActivity(20, 15_000);

  const items = itemsQuery.data ?? EMPTY_ITEMS;
  const members = spaceQuery.data?.members ?? EMPTY_MEMBERS;

  const [adding, setAdding] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const prevDone = useRef<number | null>(null);
  const seenIds = useRef<Set<number> | null>(null);
  const localAdds = useRef<Set<number>>(new Set());
  const suppressUntil = useRef(0);

  // Il catalogo contiene tutti i prodotti non ancora presi; "Da comprare" solo quelli scelti.
  const needed = useMemo(() => items.filter((item) => item.needed && !item.checked), [items]);
  const done = useMemo(() => items.filter((item) => item.checked), [items]);
  const catalog = useMemo(() => items.filter((item) => !item.checked), [items]);
  const total = needed.length + done.length;
  const doneCount = done.length;

  const shoppingActivity = useMemo(
    () => (activityQuery.data ?? []).filter((entry) => entry.type.startsWith('shopping_')),
    [activityQuery.data],
  );

  const updatedLabel = itemsQuery.dataUpdatedAt
    ? relativeTime(new Date(itemsQuery.dataUpdatedAt).toISOString())
    : null;
  const lastChangeLabel = shoppingActivity[0] ? relativeTime(shoppingActivity[0].createdAt) : null;

  // A little burst when the last item lands in the cart.
  useEffect(() => {
    if (!itemsQuery.data) return;
    if (prevDone.current === null) {
      prevDone.current = doneCount;
      return;
    }
    if (tabActive && total > 0 && doneCount === total && prevDone.current < total) {
      celebrate('small');
    }
    prevDone.current = doneCount;
  }, [doneCount, total, itemsQuery.data, tabActive]);

  // Al ritorno sull'app (scheda del browser o PWA) riallineiamo subito lista
  // e attività, senza aspettare il prossimo polling.
  useEffect(() => {
    if (!tabActive) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void queryClient.invalidateQueries({ queryKey: ['shopping'] });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [tabActive, queryClient]);

  // Warn when the partner adds something this device did not add itself.
  useEffect(() => {
    const data = itemsQuery.data;
    if (!data) return;
    if (seenIds.current === null) {
      seenIds.current = new Set(data.map((item) => item.id));
      return;
    }
    const suppressed = Date.now() < suppressUntil.current;
    const fresh = data.filter(
      (item) => !seenIds.current!.has(item.id) && !localAdds.current.has(item.id),
    );
    for (const item of data) seenIds.current.add(item.id);
    // `localAdds` serve solo a sopprimere il toast finché l'elemento non entra in
    // `seenIds`: una volta visto, la voce non è più necessaria (evita una crescita
    // illimitata del Set durante la sessione).
    for (const id of localAdds.current) {
      if (seenIds.current.has(id)) localAdds.current.delete(id);
    }
    if (fresh.length === 0 || suppressed) return;
    const first = fresh[0];
    const target = first.name.trim().toLowerCase();
    const actor = activityQuery.data?.find((entry) => {
      if (entry.type !== 'shopping_added' || entry.actor?.id === meId) return false;
      const itemName = entry.payload.itemName;
      return typeof itemName === 'string' && itemName.trim().toLowerCase() === target;
    })?.actor?.name;
    toast(
      fresh.length === 1
        ? actor
          ? `${actor} ha aggiunto «${first.name}»`
          : `Nuovo in lista: «${first.name}»`
        : `${fresh.length} nuovi prodotti in lista`,
      'info',
    );
  }, [itemsQuery.data, activityQuery.data, meId, toast]);

  function setItems(updater: (current: ShoppingItem[]) => ShoppingItem[]) {
    queryClient.setQueryData<ShoppingItem[]>(['shopping'], (current) => updater(current ?? []));
  }

  // Le schede restano tutte montate: dopo una modifica alla lista facciamo
  // rileggere l'attività così la scheda Attività è già aggiornata quando la si
  // apre, senza aspettare il polling.
  function refreshActivity() {
    void queryClient.invalidateQueries({ queryKey: ['activity'] });
  }

  async function addItem(
    rawName: string,
    rawQuantity: string,
    categoryOverride?: string,
    neededFlag = true,
  ): Promise<boolean> {
    const trimmed = rawName.trim();
    if (!trimmed) return false;
    const category = categoryOverride ?? guessCategory(trimmed);
    const cleanQuantity = rawQuantity.trim();
    setAdding(true);
    try {
      const result = await api.post<{ item: ShoppingItem; reactivated: boolean }>('/shopping', {
        name: trimmed,
        quantity: cleanQuantity,
        category,
        needed: neededFlag,
      });
      setItems((current) => [...current.filter((item) => item.id !== result.item.id), result.item]);
      localAdds.current.add(result.item.id);
      toast(
        neededFlag
          ? result.reactivated
            ? `«${trimmed}» rimesso in lista`
            : `«${trimmed}» aggiunto`
          : `«${trimmed}» aggiunto al catalogo`,
      );
      haptic();
      refreshActivity();
      return true;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      return false;
    } finally {
      setAdding(false);
    }
  }

  async function toggle(item: ShoppingItem) {
    const next = !item.checked;
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id
          ? { ...entry, checked: next, checkedAt: next ? new Date().toISOString() : null }
          : entry,
      ),
    );
    haptic();
    try {
      await api.patch(`/shopping/${item.id}`, { checked: next });
      refreshActivity();
    } catch (err) {
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, checked: item.checked, checkedAt: item.checkedAt }
            : entry,
        ),
      );
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  /** Sposta un prodotto tra catalogo e "Da comprare". */
  async function toggleNeeded(item: ShoppingItem) {
    const next = !item.needed;
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              needed: next,
              checked: next ? entry.checked : false,
              checkedAt: next ? entry.checkedAt : null,
            }
          : entry,
      ),
    );
    haptic();
    try {
      await api.patch(`/shopping/${item.id}`, { needed: next });
      refreshActivity();
    } catch (err) {
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, needed: item.needed, checked: item.checked, checkedAt: item.checkedAt }
            : entry,
        ),
      );
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  async function restoreItems(list: ShoppingItem[]) {
    if (list.length === 0) return;
    suppressUntil.current = Date.now() + 6000;
    try {
      await api.post('/shopping/bulk', {
        silent: true,
        items: list.map(({ name, quantity, category, assignedTo, checked, needed }) => ({
          name,
          quantity,
          category,
          assignedTo,
          checked,
          needed,
        })),
      });
      await itemsQuery.refetch();
      refreshActivity();
      toast(
        list.length === 1 ? `«${list[0].name}» ripristinato` : `${list.length} prodotti ripristinati`,
      );
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  async function remove(item: ShoppingItem) {
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    try {
      await api.del(`/shopping/${item.id}`);
      refreshActivity();
      toast(`«${item.name}» rimosso`, 'info', {
        label: 'Annulla',
        onClick: () => void restoreItems([item]),
      });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      void itemsQuery.refetch();
    }
  }

  async function clearChecked() {
    if (doneCount === 0) return;
    const snapshot = items;
    const ids = done.map((item) => item.id);
    setClearing(true);
    // I prodotti comprati tornano nel catalogo: non vengono eliminati.
    setItems((current) =>
      current.map((entry) =>
        ids.includes(entry.id)
          ? { ...entry, checked: false, checkedAt: null, needed: false }
          : entry,
      ),
    );
    try {
      const result = await api.post<{ deleted: number; items: ShoppingItem[] }>(
        '/shopping/clear-checked',
        {},
      );
      if (result.items.length > 0) {
        toast('Spesa conclusa', 'info', {
          label: 'Annulla',
          onClick: () => void restoreChecked(result.items),
        });
      } else {
        toast('Spesa conclusa');
      }
      refreshActivity();
    } catch (err) {
      queryClient.setQueryData(['shopping'], snapshot);
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setClearing(false);
    }
  }

  async function restoreChecked(list: ShoppingItem[]) {
    if (list.length === 0) return;
    try {
      await api.post('/shopping/bulk-update', {
        ids: list.map((item) => item.id),
        needed: true,
        checked: true,
      });
      await itemsQuery.refetch();
      refreshActivity();
      toast(
        list.length === 1
          ? `«${list[0].name}» rimesso in lista`
          : `${list.length} prodotti rimessi in lista`,
      );
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  async function assignTo(item: ShoppingItem, memberId: number | null) {
    setItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, assignedTo: memberId } : entry)),
    );
    try {
      const result = await api.patch<{ item: ShoppingItem }>(`/shopping/${item.id}`, {
        assignedTo: memberId,
      });
      setItems((current) =>
        current.map((entry) => (entry.id === result.item.id ? result.item : entry)),
      );
      const member = memberId != null ? members.find((entry) => entry.id === memberId) : undefined;
      toast(member ? `Assegnato a ${member.name}` : 'Assegnazione rimossa');
      refreshActivity();
    } catch (err) {
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, assignedTo: item.assignedTo } : entry,
        ),
      );
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  async function saveEdit(
    item: ShoppingItem,
    input: { name: string; quantity: string; category: string },
  ): Promise<boolean> {
    try {
      const result = await api.patch<{ item: ShoppingItem }>(`/shopping/${item.id}`, input);
      setItems((current) =>
        current.map((entry) => (entry.id === result.item.id ? result.item : entry)),
      );
      toast('Prodotto aggiornato');
      refreshActivity();
      return true;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      return false;
    }
  }

  async function bulkAssign(ids: number[], memberId: number | null): Promise<boolean> {
    if (ids.length === 0) return false;
    setBulkBusy(true);
    const snapshot = items;
    setItems((current) =>
      current.map((entry) => (ids.includes(entry.id) ? { ...entry, assignedTo: memberId } : entry)),
    );
    try {
      await api.post('/shopping/bulk-update', { ids, assignedTo: memberId });
      const member = memberId != null ? members.find((entry) => entry.id === memberId) : undefined;
      toast(member ? `Assegnati a ${member.name}` : 'Assegnazione rimossa');
      refreshActivity();
      return true;
    } catch (err) {
      queryClient.setQueryData(['shopping'], snapshot);
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      return false;
    } finally {
      setBulkBusy(false);
    }
  }

  async function bulkRemove(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false;
    const snapshot = items.filter((item) => ids.includes(item.id));
    setBulkBusy(true);
    setItems((current) => current.filter((entry) => !ids.includes(entry.id)));
    try {
      await api.post('/shopping/bulk-delete', { ids });
      toast(
        snapshot.length === 1 ? `«${snapshot[0].name}» rimosso` : `${snapshot.length} prodotti rimossi`,
        'info',
        {
          label: 'Annulla',
          onClick: () => void restoreItems(snapshot),
        },
      );
      refreshActivity();
      return true;
    } catch (err) {
      void itemsQuery.refetch();
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      return false;
    } finally {
      setBulkBusy(false);
    }
  }

  return {
    items,
    members,
    needed,
    done,
    catalog,
    total,
    doneCount,
    shoppingActivity,
    updatedLabel,
    lastChangeLabel,
    itemsQuery,
    spaceQuery,
    adding,
    clearing,
    bulkBusy,
    meId,
    tabActive,
    addItem,
    toggle,
    toggleNeeded,
    remove,
    clearChecked,
    assignTo,
    saveEdit,
    bulkAssign,
    bulkRemove,
  };
}
