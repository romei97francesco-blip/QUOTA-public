import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Check, ChevronDown } from 'lucide-react';
import { Badge, Button, Card } from '../../components/ui';
import { cx } from '../../lib/cx';
import type { PublicUser, ShoppingItem } from '../../lib/types';
import { ItemRow } from './ItemRow';
import type { ItemAction, ItemMode } from './helpers';

export function DoneSection({
  items,
  members,
  onToggle,
  onMenu,
  onClear,
  clearing,
  open,
  onToggleOpen,
  mode = 'done',
  highlightId = null,
}: {
  items: ShoppingItem[];
  members: PublicUser[];
  onToggle: ItemAction;
  onMenu: ItemAction;
  onClear: () => void;
  clearing: boolean;
  open: boolean;
  onToggleOpen: () => void;
  mode?: ItemMode;
  highlightId?: number | null;
}) {
  const [ref] = useAutoAnimate<HTMLDivElement>({ duration: 220, easing: 'ease-out' });

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          className="flex min-w-0 items-center gap-2 rounded-lg py-1 pr-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-positive/30 bg-positive-soft text-positive"
            aria-hidden
          >
            <Check className="h-4 w-4" />
          </span>
          <span className="font-display text-xl text-ink">Nel carrello</span>
          <Badge tone="positive">{items.length}</Badge>
          <ChevronDown
            className={cx(
              'h-4 w-4 text-muted transition-transform duration-200',
              open && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
        <Button variant="ghost" size="sm" onClick={onClear} loading={clearing}>
          <Check className="h-4 w-4" aria-hidden />
          Concludi
        </Button>
      </div>
      {open && (
        <Card className="px-1.5 py-1" flat animateDecor={false}>
          <div ref={ref} className="divide-y divide-line">
            {items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                members={members}
                onToggle={onToggle}
                onMenu={onMenu}
                mode={mode}
                highlighted={highlightId === item.id}
              />
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}
