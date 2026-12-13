import { Check, Ellipsis } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { cx } from '../../lib/cx';
import { productIcon, shoppingCategoryOf } from '../../lib/shopping';
import type { PublicUser, ShoppingItem } from '../../lib/types';
import type { ItemAction, ItemMode } from './helpers';

export function ItemRow({
  item,
  members,
  onToggle,
  onMenu,
  selectable = false,
  selected = false,
  onSelect,
  mode = 'needed',
  highlighted = false,
}: {
  item: ShoppingItem;
  members: PublicUser[];
  onToggle: ItemAction;
  onMenu: ItemAction;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: ItemAction;
  mode?: ItemMode;
  highlighted?: boolean;
}) {
  const Icon = productIcon(item.name);
  const category = shoppingCategoryOf(item.category);
  const assignee =
    item.assignedTo != null ? members.find((member) => member.id === item.assignedTo) : undefined;
  const active = selectable ? selected : mode === 'catalog' ? item.needed : item.checked;
  const struck = mode === 'done' && item.checked && !selectable;

  return (
    <div
      id={`shopping-item-${item.id}`}
      className={cx(
        'flex items-center gap-1 rounded-lg py-0.5 transition-colors duration-300',
        highlighted && 'bg-primary-soft ring-1 ring-primary/40',
      )}
    >
      <button
        type="button"
        onClick={() => (selectable ? onSelect?.(item) : onToggle(item))}
        aria-pressed={active}
        aria-label={
          selectable
            ? `${selected ? 'Deseleziona' : 'Seleziona'} ${item.name}`
            : mode === 'catalog'
              ? item.needed
                ? `Rimuovi ${item.name} dalla lista`
                : `Aggiungi ${item.name} alla lista`
              : item.checked
                ? `Rimetti ${item.name} in lista`
                : `Segna ${item.name} come preso`
        }
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span
          className={cx(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors duration-200',
            selectable
              ? selected
                ? 'border-primary bg-primary'
                : 'border-line-strong bg-white/[0.03]'
              : mode === 'catalog'
                ? item.needed
                  ? 'border-primary bg-primary'
                  : 'border-line-strong bg-white/[0.03]'
                : item.checked
                  ? 'border-positive bg-positive'
                  : 'border-line-strong bg-white/[0.03]',
          )}
        >
          {active && (
            <Check
              className={cx(
                'h-4 w-4 animate-pop',
                selectable || mode === 'catalog'
                  ? 'text-primary-foreground'
                  : 'text-negative-foreground',
              )}
              strokeWidth={3}
              aria-hidden
            />
          )}
        </span>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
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
          <span
            className={cx(
              'block truncate text-[15px] transition-colors',
              struck ? 'text-muted line-through' : 'text-ink',
            )}
          >
            {item.name}
          </span>
          {(item.quantity || assignee) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
              {item.quantity && (
                <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
                  {item.quantity}
                </span>
              )}
              {assignee && (
                <span className="inline-flex min-w-0 items-center gap-1 text-[11px]">
                  <Avatar size="xs" user={assignee} />
                  <span className="truncate">{assignee.name}</span>
                </span>
              )}
            </span>
          )}
        </span>
      </button>
      {!selectable && (
        <button
          type="button"
          onClick={() => onMenu(item)}
          aria-label={`Azioni per ${item.name}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Ellipsis className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}
