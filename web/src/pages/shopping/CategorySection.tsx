import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Card } from '../../components/ui';
import type { ShoppingCategory } from '../../lib/shopping';
import type { PublicUser, ShoppingItem } from '../../lib/types';
import { ItemRow } from './ItemRow';
import type { ItemAction, ItemMode } from './helpers';

export function CategorySection({
  category,
  items,
  members,
  onToggle,
  onMenu,
  selectable,
  selectedIds,
  onSelect,
  mode = 'needed',
  highlightId = null,
}: {
  category: ShoppingCategory;
  items: ShoppingItem[];
  members: PublicUser[];
  onToggle: ItemAction;
  onMenu: ItemAction;
  selectable: boolean;
  selectedIds: Set<number>;
  onSelect: ItemAction;
  mode?: ItemMode;
  highlightId?: number | null;
}) {
  const [ref] = useAutoAnimate<HTMLDivElement>({ duration: 220, easing: 'ease-out' });
  const Icon = category.icon;

  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-lg border"
          style={{
            borderColor: `${category.color}44`,
            backgroundColor: category.soft,
            color: category.color,
          }}
          aria-hidden
        >
          <Icon className="h-4 w-4" />
        </span>
        <h2 className="font-display text-xl text-ink">{category.label}</h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          {items.length}
        </span>
      </div>
      <Card className="px-1.5 py-1" flat animateDecor={false}>
        <div ref={ref} className="divide-y divide-line">
          {items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              members={members}
              onToggle={onToggle}
              onMenu={onMenu}
              selectable={selectable}
              selected={selectedIds.has(item.id)}
              onSelect={onSelect}
              mode={mode}
              highlighted={highlightId === item.id}
            />
          ))}
        </div>
      </Card>
    </section>
  );
}
