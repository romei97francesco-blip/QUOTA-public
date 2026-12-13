import type { FormEvent, RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Pencil, Search, Trash2, UserPlus, X } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { Dialog } from '../../components/Dialog';
import { Badge, Button, Field, Select, TextInput } from '../../components/ui';
import { cx } from '../../lib/cx';
import {
  guessCategory,
  productIcon,
  shoppingCategoryOf,
  type ShoppingCategory,
} from '../../lib/shopping';
import type { PublicUser, ShoppingItem } from '../../lib/types';
import {
  FAB_RIGHT,
  NEW_CATEGORY,
  PANEL_BOTTOM,
  PANEL_BOTTOM_ABOVE,
} from './helpers';

export function CatalogAddPanel({
  open,
  panelRef,
  onClose,
  name,
  onNameChange,
  category,
  onCategoryChange,
  needed,
  onNeededChange,
  categories,
  adding,
  onSubmit,
}: {
  open: boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  name: string;
  onNameChange: (value: string) => void;
  category: string | null;
  onCategoryChange: (value: string | null) => void;
  needed: boolean;
  onNeededChange: (value: boolean) => void;
  categories: ShoppingCategory[];
  adding: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="catalog-backdrop"
          className="fixed inset-0 z-30 bg-black/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          aria-hidden
        />
      )}
      {open && (
        <motion.div
          key="catalog-panel"
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Nuovo prodotto"
          className={cx(
            'fixed z-40 mb-0 max-h-[calc(100dvh-10rem-var(--header-h)-0.75rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line glass-card p-4 shadow-lift outline-none md:max-h-[calc(100dvh-6rem-var(--header-h)-0.75rem)]',
            'kb-panel',
            FAB_RIGHT,
            PANEL_BOTTOM,
          )}
          style={{ transformOrigin: 'bottom right' }}
          initial={{ opacity: 0, scale: 0.8, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 8 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }}
        >
          <form onSubmit={onSubmit} className="space-y-3" autoComplete="off">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-lg text-ink">Nuovo prodotto</p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <Field label="Nome" htmlFor="catalog-name">
              <TextInput
                id="catalog-name"
                name="catalogProduct"
                autoFocus
                autoComplete="off"
                aria-label="Nome del prodotto"
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                placeholder="es. Detersivo piatti"
                maxLength={120}
              />
            </Field>
            <Field label="Categoria" htmlFor="catalog-cat">
              <Select
                id="catalog-cat"
                aria-label="Categoria"
                value={category ?? ''}
                onChange={(event) => onCategoryChange(event.target.value || null)}
              >
                <option value="">
                  Automatica ({shoppingCategoryOf(guessCategory(name)).label})
                </option>
                {categories.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-white/[0.03] px-2.5 py-2.5">
              <input
                type="checkbox"
                checked={needed}
                onChange={(event) => onNeededChange(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line"
                style={{ accentColor: 'var(--color-primary)' }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-ink">Aggiungi anche a «Da comprare»</span>
                <span className="block text-xs text-muted">
                  Se attivo, il prodotto entra subito nella lista della spesa.
                </span>
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-0.5">
              <Button variant="ghost" size="sm" onClick={onClose}>
                Annulla
              </Button>
              <Button type="submit" size="sm" loading={adding} disabled={!name.trim()}>
                Aggiungi
              </Button>
            </div>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SearchPanel({
  open,
  panelRef,
  onClose,
  query,
  onQueryChange,
  results,
  onSelect,
}: {
  open: boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  results: ShoppingItem[];
  onSelect: (item: ShoppingItem) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="search-backdrop"
          className="fixed inset-0 z-30 bg-black/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          aria-hidden
        />
      )}
      {open && (
        <motion.div
          key="search-panel"
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Cerca prodotto"
          className={cx(
            'fixed z-40 mb-0 flex max-h-[calc(100dvh-14.25rem-var(--header-h)-0.75rem)] w-[min(20rem,calc(100vw-2rem))] flex-col rounded-2xl border border-line glass-card p-4 shadow-lift outline-none md:max-h-[calc(100dvh-10rem-var(--header-h)-0.75rem)]',
            'kb-panel',
            FAB_RIGHT,
            PANEL_BOTTOM_ABOVE,
          )}
          style={{ transformOrigin: 'bottom right' }}
          initial={{ opacity: 0, scale: 0.8, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 8 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-lg text-ink">Cerca prodotto</p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <TextInput
              name="productSearch"
              autoFocus
              autoComplete="off"
              aria-label="Cerca un prodotto"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Cerca…"
              maxLength={80}
              className="pl-9"
            />
          </div>
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
            {results.length === 0 ? (
              <p className="px-1 py-4 text-center text-sm text-muted">
                Nessun prodotto trovato. Puoi aggiungerlo con il pulsante +.
              </p>
            ) : (
              <div className="space-y-1">
                {results.map((item) => {
                  const Icon = productIcon(item.name);
                  const category = shoppingCategoryOf(item.category);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(item)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          borderColor: `${category.color}33`,
                          backgroundColor: category.soft,
                          color: category.color,
                        }}
                        aria-hidden
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{item.name}</span>
                        <span className="block truncate text-[11px] text-muted">
                          {category.label}
                        </span>
                      </span>
                      <Badge tone={item.checked ? 'positive' : item.needed ? 'primary' : 'neutral'}>
                        {item.checked ? 'Carrello' : item.needed ? 'Da comprare' : 'Catalogo'}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ItemMenuDialog({
  item,
  onClose,
  onEdit,
  onAssign,
  onRemove,
}: {
  item: ShoppingItem | null;
  onClose: () => void;
  onEdit: (item: ShoppingItem) => void;
  onAssign: (item: ShoppingItem) => void;
  onRemove: (item: ShoppingItem) => void;
}) {
  return (
    <Dialog
      open={Boolean(item)}
      onClose={onClose}
      title={item?.name ?? 'Prodotto'}
      description="Cosa vuoi fare?"
    >
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => item && onEdit(item)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-ink-soft"
            aria-hidden
          >
            <Pencil className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">Modifica</span>
            <span className="block text-xs text-muted">Nome, quantità o categoria</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => item && onAssign(item)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-ink-soft"
            aria-hidden
          >
            <UserPlus className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">Assegna</span>
            <span className="block text-xs text-muted">A un membro dello spazio</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => item && onRemove(item)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-negative/30 bg-negative-soft px-3 py-2.5 text-left transition-colors hover:border-negative/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-negative/30 text-negative"
            aria-hidden
          >
            <Trash2 className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-negative">Rimuovi</span>
            <span className="block text-xs text-muted">Dalla lista</span>
          </span>
        </button>
      </div>
    </Dialog>
  );
}

export function EditItemDialog({
  item,
  onClose,
  name,
  onNameChange,
  quantity,
  onQuantityChange,
  category,
  onCategoryChange,
  newCategory,
  onNewCategoryChange,
  categories,
  saving,
  onSubmit,
}: {
  item: ShoppingItem | null;
  onClose: () => void;
  name: string;
  onNameChange: (value: string) => void;
  quantity: string;
  onQuantityChange: (value: string) => void;
  category: string;
  onCategoryChange: (value: string) => void;
  newCategory: string;
  onNewCategoryChange: (value: string) => void;
  categories: ShoppingCategory[];
  saving: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <Dialog
      open={Boolean(item)}
      onClose={onClose}
      title="Modifica prodotto"
      description="Aggiorna nome, quantità o categoria."
    >
      <form onSubmit={onSubmit} className="space-y-4" autoComplete="off">
        <Field label="Nome" htmlFor="edit-name">
          <TextInput
            id="edit-name"
            autoFocus
            autoComplete="off"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            maxLength={120}
          />
        </Field>
        <Field label="Quantità" htmlFor="edit-qty">
          <TextInput
            id="edit-qty"
            autoComplete="off"
            value={quantity}
            onChange={(event) => onQuantityChange(event.target.value)}
            placeholder="es. 2, 1 kg, 6…"
            maxLength={30}
          />
        </Field>
        <Field label="Categoria" htmlFor="edit-cat">
          <Select
            id="edit-cat"
            value={category}
            onChange={(event) => onCategoryChange(event.target.value)}
          >
            {categories.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
            <option value={NEW_CATEGORY}>＋ Nuova categoria…</option>
          </Select>
        </Field>
        {category === NEW_CATEGORY && (
          <Field label="Nuova categoria" htmlFor="edit-new-cat" hint="Massimo 40 caratteri.">
            <TextInput
              id="edit-new-cat"
              autoFocus
              autoComplete="off"
              value={newCategory}
              onChange={(event) => onNewCategoryChange(event.target.value)}
              placeholder="es. Spezie"
              maxLength={40}
            />
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={!name.trim() || (category === NEW_CATEGORY && !newCategory.trim())}
          >
            Salva
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AssignDialog({
  item,
  members,
  onAssign,
  onClose,
}: {
  item: ShoppingItem | null;
  members: PublicUser[];
  onAssign: (memberId: number | null) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(item)}
      onClose={onClose}
      title="Chi lo prende?"
      description={item ? `Assegna “${item.name}” a un membro dello spazio.` : undefined}
    >
      <div className="space-y-1.5">
        {members.map((member) => {
          const selected = item?.assignedTo === member.id;
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => onAssign(member.id)}
              aria-pressed={selected}
              className={cx(
                'flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                selected
                  ? 'border-primary/40 bg-primary-soft'
                  : 'border-line bg-white/[0.03] hover:border-line-strong hover:bg-white/[0.06]',
              )}
            >
              <Avatar size="sm" user={member} />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{member.name}</span>
              {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onAssign(null)}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-line px-3 py-2 text-left text-sm text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line"
            aria-hidden
          >
            <UserPlus className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">Nessuno</span>
          {item && item.assignedTo == null && (
            <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          )}
        </button>
      </div>
    </Dialog>
  );
}

export function BulkAssignDialog({
  open,
  count,
  members,
  onAssign,
  onClose,
}: {
  open: boolean;
  count: number;
  members: PublicUser[];
  onAssign: (memberId: number | null) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Assegna i selezionati"
      description={count > 0 ? `${count} prodotti a un membro dello spazio.` : undefined}
    >
      <div className="space-y-1.5">
        {members.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => onAssign(member.id)}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Avatar size="sm" user={member} />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">{member.name}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onAssign(null)}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-line px-3 py-2 text-left text-sm text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line"
            aria-hidden
          >
            <UserPlus className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">Nessuno</span>
        </button>
      </div>
    </Dialog>
  );
}
