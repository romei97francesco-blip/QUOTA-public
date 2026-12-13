import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownAZ,
  Clock,
  History,
  LayoutGrid,
  ListChecks,
  Plus,
  Search,
  ShoppingBasket,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { ShoppingMode } from '../components/ShoppingMode';
import { Button, EmptyState, ErrorState, LoadingBlock, Skeleton } from '../components/ui';
import { cx } from '../lib/cx';
import { categoriesFor, productIcon, shoppingCategoryOf } from '../lib/shopping';
import type { ShoppingItem } from '../lib/types';
import { userPrefKey, writePref } from '../lib/prefs';
import {
  FAB_BOTTOM,
  FAB_BOTTOM_ABOVE,
  FAB_RIGHT,
  NEW_CATEGORY,
  SORT_KEY,
  groupByCategory,
  loadSort,
  normalizeName,
  usePanelKeys,
  type SortMode,
} from './shopping/helpers';
import { CategorySection } from './shopping/CategorySection';
import { DoneSection } from './shopping/DoneSection';
import {
  AssignDialog,
  BulkAssignDialog,
  CatalogAddPanel,
  EditItemDialog,
  ItemMenuDialog,
  SearchPanel,
} from './shopping/panels';
import { useShoppingList } from './shopping/useShoppingList';

export default function ShoppingList() {
  const {
    items,
    members,
    needed,
    done,
    catalog,
    total,
    doneCount,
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
  } = useShoppingList();

  const [catalogAddOpen, setCatalogAddOpen] = useState(false);
  const [catalogName, setCatalogName] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<string | null>(null);
  const [catalogNeeded, setCatalogNeeded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editQuantity, setEditQuantity] = useState('');
  const [editCategory, setEditCategory] = useState('other');
  const [editNewCategory, setEditNewCategory] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [sort, setSort] = useState<SortMode>(() => loadSort(meId));
  const [assigning, setAssigning] = useState<ShoppingItem | null>(null);
  const [menuItem, setMenuItem] = useState<ShoppingItem | null>(null);
  const [shoppingMode, setShoppingMode] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const catalogFabRef = useRef<HTMLButtonElement>(null);
  const catalogPanelRef = useRef<HTMLDivElement>(null);
  const searchFabRef = useRef<HTMLButtonElement>(null);
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);

  const categories = categoriesFor(items);

  const groupedNeeded = useMemo(() => groupByCategory(needed, sort), [needed, sort]);
  const groupedCatalog = useMemo(() => groupByCategory(catalog, sort), [catalog, sort]);
  // Stesso ordine della lista, così i chip in alto restano coerenti con l'ordinamento.
  const neededOrdered = useMemo(
    () => groupedNeeded.flatMap((group) => group.items),
    [groupedNeeded],
  );

  // Ricerca nel catalogo e nella lista: filtro per nome, senza accenti/maiuscole.
  const searchResults = useMemo(() => {
    const q = normalizeName(searchQuery);
    const list = q ? items.filter((item) => normalizeName(item.name).includes(q)) : items;
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'it')).slice(0, 30);
  }, [items, searchQuery]);

  const closeShoppingMode = useCallback(() => setShoppingMode(false), []);

  // Remember the chosen ordering between visits (per user).
  useEffect(() => {
    writePref(userPrefKey(SORT_KEY, meId), sort);
  }, [sort, meId]);

  // Re-render periodically so the “updated …” label stays fresh.
  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Se un prodotto selezionato sparisce (rimosso, svuotato o cambiato spazio),
  // togliamo l'id dalla selezione.
  useEffect(() => {
    setSelectedIds((current) => {
      if (current.size === 0) return current;
      const ids = new Set(items.map((item) => item.id));
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [items]);

  useEffect(() => {
    if (selectMode && needed.length === 0) {
      setSelectMode(false);
      setSelectedIds(new Set());
    }
  }, [selectMode, needed.length]);

  // I pannelli vivono nella scheda: cambiando scheda li chiudiamo, così non
  // riappaiono aperti al ritorno sulla lista.
  useEffect(() => {
    if (!tabActive) {
      setCatalogAddOpen(false);
      setSearchOpen(false);
    }
  }, [tabActive]);

  usePanelKeys(catalogAddOpen, catalogPanelRef, closeCatalogAdd);
  usePanelKeys(searchOpen, searchPanelRef, closeSearch);

  function openCatalogAdd() {
    setSearchOpen(false);
    setCatalogName('');
    setCatalogCategory(null);
    setCatalogNeeded(false);
    setCatalogAddOpen(true);
  }

  function closeCatalogAdd() {
    setCatalogAddOpen(false);
    catalogFabRef.current?.focus();
  }

  async function submitCatalogAdd(event: FormEvent) {
    event.preventDefault();
    const ok = await addItem(catalogName, '', catalogCategory ?? undefined, catalogNeeded);
    if (!ok) return;
    setCatalogAddOpen(false);
    setCatalogName('');
    setCatalogCategory(null);
    setCatalogNeeded(false);
    catalogFabRef.current?.focus();
  }

  function openSearch() {
    setCatalogAddOpen(false);
    setSearchQuery('');
    setSearchOpen(true);
  }

  function closeSearch() {
    setSearchOpen(false);
    searchFabRef.current?.focus();
  }

  /** Chiude la ricerca, apre il carrello se serve e porta il prodotto in vista. */
  function selectSearchResult(item: ShoppingItem) {
    setSearchOpen(false);
    searchFabRef.current?.focus();
    if (item.checked) setDoneOpen(true);
    setHighlightId(item.id);
    window.setTimeout(() => {
      document
        .getElementById(`shopping-item-${item.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => {
      setHighlightId((current) => (current === item.id ? null : current));
    }, 2200);
  }

  function openMenu(item: ShoppingItem) {
    setMenuItem(item);
  }

  function openAssign(item: ShoppingItem) {
    setAssigning(item);
  }

  function openEdit(item: ShoppingItem) {
    setEditing(item);
    setEditName(item.name);
    setEditQuantity(item.quantity);
    setEditCategory(shoppingCategoryOf(item.category).id);
    setEditNewCategory('');
  }

  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    const category = editCategory === NEW_CATEGORY ? editNewCategory.trim() : editCategory;
    if (!category) return;
    setSavingEdit(true);
    const ok = await saveEdit(editing, {
      name: trimmed,
      quantity: editQuantity.trim(),
      category,
    });
    setSavingEdit(false);
    if (ok) setEditing(null);
  }

  function toggleSort() {
    setSort((value) => (value === 'category' ? 'alpha' : 'category'));
  }

  function toggleSelectMode() {
    if (selectMode) {
      setSelectMode(false);
      setSelectedIds(new Set());
    } else {
      setSelectMode(true);
    }
  }

  function toggleSelected(item: ShoppingItem) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  function selectAll() {
    setSelectedIds(new Set(needed.map((item) => item.id)));
  }

  function handleAssign(memberId: number | null) {
    const item = assigning;
    setAssigning(null);
    if (item) void assignTo(item, memberId);
  }

  function handleBulkAssign(memberId: number | null) {
    const ids = [...selectedIds];
    setBulkAssignOpen(false);
    void bulkAssign(ids, memberId).then((ok) => {
      if (ok) {
        setSelectedIds(new Set());
        setSelectMode(false);
      }
    });
  }

  function handleBulkRemove() {
    const ids = [...selectedIds];
    void bulkRemove(ids).then((ok) => {
      if (ok) {
        setSelectedIds(new Set());
        setSelectMode(false);
      }
    });
  }

  if (spaceQuery.isLoading) return <LoadingBlock label="Preparo la lista…" />;
  // Errore solo se non c'è alcun dato: un refetch in background fallito non
  // deve svuotare la scheda, che resta con gli ultimi dati buoni.
  if (!spaceQuery.data) return <ErrorState onRetry={() => void spaceQuery.refetch()} />;

  return (
    <Reveal className="space-y-5" y={0}>
      {/* ── Sticky header: riepilogo di ciò che resta da comprare ── */}
      <div className="sticky top-0 z-20 -mx-4 -mt-6 border-b border-line bg-canvas px-4 pb-3 pt-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="label truncate">Lista della spesa</p>
            <div className="mt-1 flex items-center gap-2">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary-soft text-primary"
                aria-hidden
              >
                <ShoppingCart className="h-4 w-4" />
              </span>
              <h2 className="min-w-0 font-display text-2xl leading-tight text-ink">
                {total === 0
                  ? 'Nessun prodotto da comprare'
                  : needed.length === 0
                    ? 'Tutto preso'
                    : 'Da comprare'}
              </h2>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {needed.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedIds(new Set());
                  setShoppingMode(true);
                }}
                aria-label="Avvia modalità spesa"
              >
                <ShoppingCart className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Spesa</span>
              </Button>
            )}
            {needed.length + catalog.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleSort}
                aria-label={sort === 'alpha' ? 'Ordina per categoria' : 'Ordina A–Z'}
              >
                {sort === 'alpha' ? (
                  <ArrowDownAZ className="h-4 w-4" aria-hidden />
                ) : (
                  <LayoutGrid className="h-4 w-4" aria-hidden />
                )}
                <span className="hidden sm:inline">{sort === 'alpha' ? 'A–Z' : 'Categoria'}</span>
              </Button>
            )}
          </div>
        </div>

        {needed.length > 0 && (
          <div
            role="list"
            aria-label="Prodotti da comprare"
            className="-mx-1 mt-2 flex items-center gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {neededOrdered.map((item) => {
              const Icon = productIcon(item.name);
              const category = shoppingCategoryOf(item.category);
              const selected = selectedIds.has(item.id);
              return (
                <span key={item.id} role="listitem" className="shrink-0">
                  {selectMode ? (
                    <button
                      type="button"
                      onClick={() => toggleSelected(item)}
                      aria-pressed={selected}
                      aria-label={`${selected ? 'Deseleziona' : 'Seleziona'} ${item.name}`}
                      className={cx(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        selected
                          ? 'border-primary bg-primary-soft text-ink'
                          : 'border-line bg-white/[0.03] text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" style={{ color: category.color }} aria-hidden />
                      {item.name}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-2.5 py-1 text-[11px] text-ink-soft">
                      <Icon className="h-3.5 w-3.5" style={{ color: category.color }} aria-hidden />
                      {item.name}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        )}

        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${total === 0 ? 0 : Math.round((doneCount / total) * 100)}%` }}
            />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
            {doneCount}/{total}
          </span>
        </div>
      </div>

      {/* ── List ─────────────────────────────────────────────────── */}
      {itemsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : itemsQuery.isError && !itemsQuery.data ? (
        <ErrorState onRetry={() => void itemsQuery.refetch()} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <p className="flex items-center gap-1.5" aria-live="polite">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {updatedLabel ? `Aggiornato ${updatedLabel}` : 'Aggiornamento in tempo reale'}
              {lastChangeLabel && (
                <span className="hidden sm:inline">· Ultima modifica {lastChangeLabel}</span>
              )}
            </p>
            <div className="flex items-center gap-3">
              {needed.length > 1 && (
                <button
                  type="button"
                  onClick={toggleSelectMode}
                  className={cx(
                    'inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    selectMode && 'text-primary',
                  )}
                >
                  <ListChecks className="h-3.5 w-3.5" aria-hidden />
                  {selectMode ? 'Annulla' : 'Seleziona'}
                </button>
              )}
              <Link
                to="/attivita"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <History className="h-3.5 w-3.5" aria-hidden />
                Attività
              </Link>
            </div>
          </div>

          {total > 0 || catalog.length > 0 ? (
            <div className="space-y-8">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-muted"
                    aria-hidden
                  >
                    <ShoppingBasket className="h-4 w-4" />
                  </span>
                  <h2 className="font-display text-xl text-ink">Catalogo</h2>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                    {catalog.length}
                  </span>
                </div>
                {catalog.length > 0 ? (
                  groupedCatalog.map((group) => (
                    <CategorySection
                      key={group.category.id}
                      category={group.category}
                      items={group.items}
                      members={members}
                      onToggle={toggleNeeded}
                      onMenu={openMenu}
                      selectable={false}
                      selectedIds={selectedIds}
                      onSelect={toggleSelected}
                      mode="catalog"
                      highlightId={highlightId}
                    />
                  ))
                ) : (
                  <p className="rounded-xl border border-dashed border-line-strong bg-white/[0.02] px-3 py-4 text-center text-sm text-muted">
                    Nessun prodotto nel catalogo. Aggiungine uno con il pulsante +.
                  </p>
                )}
              </div>

              {!selectMode && done.length > 0 && (
                <DoneSection
                  items={done}
                  members={members}
                  onToggle={toggle}
                  onMenu={openMenu}
                  onClear={() => void clearChecked()}
                  clearing={clearing}
                  open={doneOpen}
                  onToggleOpen={() => setDoneOpen((value) => !value)}
                  mode="done"
                  highlightId={highlightId}
                />
              )}
            </div>
          ) : (
            <EmptyState
              icon={<ShoppingBasket className="h-8 w-8" aria-hidden />}
              title="Lista vuota"
              description="Aggiungi il primo prodotto con il pulsante +: la categoria viene scelta da sola."
            />
          )}
        </>
      )}

      {/* ── Selection action bar ─────────────────────────────────── */}
      {tabActive && selectMode && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)_+_5.5rem)] z-30 px-4 md:bottom-6">
          <div className="mx-auto flex max-w-4xl items-center gap-2 rounded-2xl border border-line glass px-3 py-2 shadow-lift">
            <span className="min-w-0 flex-1 text-sm text-ink">
              {selectedIds.size === 0 ? 'Seleziona i prodotti' : `${selectedIds.size} selezionati`}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={selectAll}
              disabled={selectedIds.size === needed.length}
            >
              Tutti
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setBulkAssignOpen(true)}
              disabled={selectedIds.size === 0}
            >
              <UserPlus className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Assegna</span>
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleBulkRemove}
              loading={bulkBusy}
              disabled={selectedIds.size === 0}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Rimuovi</span>
            </Button>
          </div>
        </div>
      )}

      <ShoppingMode
        open={shoppingMode}
        onClose={closeShoppingMode}
        groups={groupedNeeded}
        members={members}
        done={doneCount}
        total={total}
        onToggle={toggle}
      />

      {/* Pulsanti flottanti nella stessa colonna di quello della Home: ricerca
          sopra, aggiunta al catalogo sotto. */}
      {tabActive && !selectMode && !shoppingMode && (
        <>
          {!catalogAddOpen && (
            <button
              ref={searchFabRef}
              type="button"
              onClick={() => (searchOpen ? closeSearch() : openSearch())}
              aria-label={searchOpen ? 'Chiudi ricerca prodotto' : 'Cerca un prodotto'}
              aria-expanded={searchOpen}
              aria-haspopup="dialog"
              className={cx(
                'group fixed z-40 mb-0 flex h-14 w-14 items-center justify-center rounded-2xl border border-line-strong bg-surface text-ink shadow-lift transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
                FAB_RIGHT,
                FAB_BOTTOM_ABOVE,
              )}
            >
              {searchOpen ? (
                <X className="h-6 w-6" aria-hidden />
              ) : (
                <Search className="h-6 w-6" aria-hidden />
              )}
            </button>
          )}
          <button
            ref={catalogFabRef}
            type="button"
            onClick={() => (catalogAddOpen ? closeCatalogAdd() : openCatalogAdd())}
            aria-label={
              catalogAddOpen ? 'Chiudi aggiunta prodotto' : 'Aggiungi un prodotto al catalogo'
            }
            aria-expanded={catalogAddOpen}
            aria-haspopup="dialog"
            className={cx(
              'group fixed z-40 mb-0 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.4),4px_4px_0_0_rgba(0,0,0,0.55)] transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
              FAB_RIGHT,
              FAB_BOTTOM,
            )}
          >
            <Plus
              className={cx(
                'h-6 w-6 transition-transform duration-300',
                catalogAddOpen ? 'rotate-45' : 'group-hover:rotate-90',
              )}
              aria-hidden
            />
          </button>
        </>
      )}

      <CatalogAddPanel
        open={catalogAddOpen}
        panelRef={catalogPanelRef}
        onClose={closeCatalogAdd}
        name={catalogName}
        onNameChange={setCatalogName}
        category={catalogCategory}
        onCategoryChange={setCatalogCategory}
        needed={catalogNeeded}
        onNeededChange={setCatalogNeeded}
        categories={categories}
        adding={adding}
        onSubmit={submitCatalogAdd}
      />

      <SearchPanel
        open={searchOpen}
        panelRef={searchPanelRef}
        onClose={closeSearch}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        results={searchResults}
        onSelect={selectSearchResult}
      />

      <ItemMenuDialog
        item={menuItem}
        onClose={() => setMenuItem(null)}
        onEdit={(item) => {
          setMenuItem(null);
          openEdit(item);
        }}
        onAssign={(item) => {
          setMenuItem(null);
          openAssign(item);
        }}
        onRemove={(item) => {
          setMenuItem(null);
          void remove(item);
        }}
      />

      <EditItemDialog
        item={editing}
        onClose={() => setEditing(null)}
        name={editName}
        onNameChange={setEditName}
        quantity={editQuantity}
        onQuantityChange={setEditQuantity}
        category={editCategory}
        onCategoryChange={setEditCategory}
        newCategory={editNewCategory}
        onNewCategoryChange={setEditNewCategory}
        categories={categories}
        saving={savingEdit}
        onSubmit={submitEdit}
      />

      <AssignDialog
        item={assigning}
        members={members}
        onAssign={handleAssign}
        onClose={() => setAssigning(null)}
      />

      <BulkAssignDialog
        open={bulkAssignOpen}
        count={selectedIds.size}
        members={members}
        onAssign={handleBulkAssign}
        onClose={() => setBulkAssignOpen(false)}
      />
    </Reveal>
  );
}
