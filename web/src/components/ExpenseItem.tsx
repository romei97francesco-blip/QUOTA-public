import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { categoryOf } from '../lib/categories';
import { cx } from '../lib/cx';
import { formatDate, formatMoney } from '../lib/format';
import type { Expense } from '../lib/types';

export function ExpenseItem({
  expense,
  currentUserId,
}: {
  expense: Expense;
  currentUserId: number;
}) {
  const category = categoryOf(expense.category);
  const Icon = category.icon;
  const myShare = expense.shares.find((share) => share.userId === currentUserId);
  const iPaid = expense.paidBy === currentUserId;

  return (
    <Link
      to={`/spese/${expense.id}`}
      className="group relative flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span
        aria-hidden
        className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full opacity-0 transition-all duration-200 group-hover:h-8 group-hover:opacity-100"
        style={{ backgroundColor: category.color }}
      />
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
        style={{
          backgroundColor: category.soft,
          color: category.color,
          boxShadow: `inset 0 0 0 1px ${category.color}33`,
        }}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium text-ink">{expense.description}</span>
          <span
            className={cx(
              'shrink-0 font-display text-lg leading-none tnum text-ink',
              expense.settled && 'line-through decoration-ink/60',
            )}
            aria-label={
              expense.settled
                ? `${formatMoney(expense.amountCents, expense.currency)} (saldata)`
                : undefined
            }
          >
            {formatMoney(expense.amountCents, expense.currency)}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
          <span>{formatDate(expense.spentOn)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{iPaid ? 'Hai pagato' : `Pagato da ${expense.payer.name}`}</span>
          {expense.commentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageCircle className="h-3.5 w-3.5" aria-hidden />
              {expense.commentCount}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-muted">
          {myShare ? `La tua parte: ${formatMoney(myShare.shareCents, expense.currency)}` : 'Non partecipi'}
        </span>
      </span>
    </Link>
  );
}
