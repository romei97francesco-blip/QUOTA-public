import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Check, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { cx } from '../lib/cx';
import { useTabActive } from '../lib/tabVisibility';
import type { ShoppingCategory } from '../lib/shopping';
import type { PublicUser, ShoppingItem } from '../lib/types';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Vista a schermo intero pensata per il supermercato: solo i prodotti ancora
 * da prendere, righe grandi e un tap per spuntare. Il prodotto spuntato esce
 * dalla vista e il progresso in alto si aggiorna subito.
 */
export function ShoppingMode({
  open,
  onClose,
  groups,
  members,
  done,
  total,
  onToggle,
}: {
  open: boolean;
  onClose: () => void;
  groups: { category: ShoppingCategory; items: ShoppingItem[] }[];
  members: PublicUser[];
  done: number;
  total: number;
  onToggle: (item: ShoppingItem) => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const tabActive = useTabActive();
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 220, easing: 'ease-out' });

  useEffect(() => {
    if (!open) return;
    if (!tabActive) {
      onClose();
      return;
    }
    restoreRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusables.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      restoreRef.current?.focus?.();
    };
  }, [open, tabActive, onClose]);

  if (!open || !tabActive) return null;

  const remaining = Math.max(total - done, 0);
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-canvas outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Spesa in corso"
    >
      <header className="shrink-0 border-b border-line glass px-4 pb-3 pt-[calc(env(safe-area-inset-top)_+_0.75rem)]">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Chiudi modalità spesa"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="label">Spesa in corso</p>
            <p className="font-display text-2xl leading-tight text-ink">
              {remaining === 0 ? 'Tutto preso' : `${remaining} da prendere`}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-xl leading-none tnum text-ink">
              {done}/{total}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">nel carrello</p>
          </div>
        </div>
        <div className="mx-auto mt-3 h-1.5 w-full max-w-2xl overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        <div
          ref={listRef}
          className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-[calc(env(safe-area-inset-bottom)_+_2rem)] pt-5"
        >
          {groups.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-positive/30 bg-positive-soft text-positive">
                <Check className="h-8 w-8" aria-hidden />
              </span>
              <p className="font-display text-2xl text-ink">Tutto preso</p>
              <p className="max-w-xs text-sm text-muted">
                La lista è completa. Puoi chiudere e svuotare il carrello dalla lista.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Chiudi
              </button>
            </div>
          ) : (
            groups.map(({ category, items }) => {
              const Icon = category.icon;
              return (
                <section key={category.id}>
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
                    <h2 className="font-display text-lg text-ink">{category.label}</h2>
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => {
                      const assignee =
                        item.assignedTo != null
                          ? members.find((member) => member.id === item.assignedTo)
                          : undefined;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onToggle(item)}
                          aria-label={`Segna ${item.name} come preso`}
                          className={cx(
                            'flex min-h-16 w-full items-center gap-4 rounded-2xl border border-line bg-white/[0.03] px-4 py-3 text-left transition-colors',
                            'hover:border-line-strong hover:bg-white/[0.06] active:scale-[0.99]',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          )}
                        >
                          <span
                            className="h-8 w-8 shrink-0 rounded-lg border-2 border-line-strong bg-white/[0.03]"
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-lg text-ink">{item.name}</span>
                            {item.quantity && (
                              <span className="mt-0.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
                                {item.quantity}
                              </span>
                            )}
                          </span>
                          {assignee && <Avatar size="sm" user={assignee} />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
