import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  FolderPlus,
  MessageCircle,
  Pencil,
  PlusCircle,
  Receipt,
  RotateCcw,
  ShoppingBasket,
  ShoppingCart,
  Trash2,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { formatMoney, relativeTime } from '../lib/format';
import { cx } from '../lib/cx';
import type { ActivityItem } from '../lib/types';

function str(payload: Record<string, unknown>, key: string, fallback = ''): string {
  const value = payload[key];
  return typeof value === 'string' ? value : fallback;
}

function num(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' ? value : null;
}

interface Described {
  icon: LucideIcon;
  text: ReactNode;
  amount?: { cents: number; currency: string };
  to?: string;
}

export function ActivityRow({ item }: { item: ActivityItem }) {
  const actor = item.actor?.name ?? 'Qualcuno';
  const payload = item.payload;
  const description = str(payload, 'description', 'una spesa');
  const currency = str(payload, 'currency', 'EUR');
  const amountCents = num(payload, 'amountCents');
  const expenseId = num(payload, 'expenseId');
  const expenseLink = expenseId ? `/spese/${expenseId}` : undefined;
  const shoppingLink = '/lista';

  let described: Described;

  switch (item.type) {
    case 'group_created':
      described = {
        icon: FolderPlus,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha creato lo spazio
          </>
        ),
      };
      break;
    case 'member_joined':
      described = {
        icon: UserPlus,
        text: (
          <>
            <strong className="font-medium text-ink">{str(payload, 'memberName', actor)}</strong> è entrato
            in Quota
          </>
        ),
        to: '/profilo',
      };
      break;
    case 'expense_created':
      described = {
        icon: PlusCircle,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha aggiunto “{description}”
          </>
        ),
        amount: amountCents !== null ? { cents: amountCents, currency } : undefined,
        to: expenseLink,
      };
      break;
    case 'expense_updated':
      described = {
        icon: Pencil,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha modificato “{description}”
          </>
        ),
        to: expenseLink,
      };
      break;
    case 'expense_deleted':
      described = {
        icon: Trash2,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha eliminato “{description}”
          </>
        ),
        to: '/',
      };
      break;
    case 'comment_added':
      described = {
        icon: MessageCircle,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha commentato “{description}”
          </>
        ),
        to: expenseLink,
      };
      break;
    case 'settlement_created':
      described = {
        icon: ArrowRightLeft,
        text: (
          <>
            <strong className="font-medium text-ink">{str(payload, 'fromName', actor)}</strong> ha saldato con{' '}
            <strong className="font-medium text-ink">{str(payload, 'toName', 'qualcuno')}</strong>
          </>
        ),
        amount: amountCents !== null ? { cents: amountCents, currency } : undefined,
        to: '/',
      };
      break;
    case 'settlement_deleted':
      described = {
        icon: Trash2,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha annullato una saldatura
          </>
        ),
        to: '/',
      };
      break;
    case 'shopping_added':
      described = {
        icon: ShoppingBasket,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha aggiunto “
            {str(payload, 'itemName', 'un prodotto')}” alla lista
          </>
        ),
        to: shoppingLink,
      };
      break;
    case 'shopping_checked': {
      const checked = payload.checked === true;
      described = {
        icon: checked ? CheckCircle2 : RotateCcw,
        text: checked ? (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha preso “
            {str(payload, 'itemName', 'un prodotto')}”
          </>
        ) : (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha rimesso “
            {str(payload, 'itemName', 'un prodotto')}” in lista
          </>
        ),
        to: shoppingLink,
      };
      break;
    }
    case 'shopping_cleared':
      described = {
        icon: ShoppingCart,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha svuotato il carrello
            {num(payload, 'count') !== null && ` (${num(payload, 'count')} prodotti)`}
          </>
        ),
        to: shoppingLink,
      };
      break;
    case 'shopping_removed':
      described = {
        icon: Trash2,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha rimosso “
            {str(payload, 'itemName', 'un prodotto')}” dalla lista
          </>
        ),
        to: shoppingLink,
      };
      break;
    default:
      described = {
        icon: Receipt,
        text: (
          <>
            <strong className="font-medium text-ink">{actor}</strong> ha aggiornato lo spazio
          </>
        ),
      };
  }

  const Icon = described.icon;

  const body = (
    <div className="flex items-start gap-3 px-2 py-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-ink-soft transition-colors group-hover:border-primary/40 group-hover:text-primary">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-ink-soft">{described.text}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
            {relativeTime(item.createdAt)}
          </span>
        </p>
      </div>
      {described.amount && (
        <span
          className={cx(
            'shrink-0 font-display text-base tnum text-ink',
            item.settled && 'line-through decoration-ink/60',
          )}
          aria-label={
            item.settled
              ? `${formatMoney(described.amount.cents, described.amount.currency)} (saldata)`
              : undefined
          }
        >
          {formatMoney(described.amount.cents, described.amount.currency)}
        </span>
      )}
    </div>
  );

  if (described.to) {
    return (
      <Link
        to={described.to}
        className="group block rounded-xl transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {body}
      </Link>
    );
  }

  return <div>{body}</div>;
}
