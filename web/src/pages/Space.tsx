import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, HandCoins, Plus, Trash2, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { BalanceList } from '../components/BalanceList';
import { Dialog } from '../components/Dialog';
import { ExpenseItem } from '../components/ExpenseItem';
import { Reveal } from '../components/Reveal';
import { TiltCard } from '../components/TiltCard';
import { useToast } from '../components/Toast';
import {
  AnimatedCard,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Segmented,
} from '../components/ui';
import { ApiError, api } from '../lib/api';
import { categoryOf } from '../lib/categories';
import { cx } from '../lib/cx';
import { formatDate, formatMoney, monthLabel } from '../lib/format';
import { useExpenseFeed, useInvalidate, useSettlements, useSpace } from '../lib/queries';
import { useSession } from '../lib/session';
import type { Expense, Settlement } from '../lib/types';

type Tab = 'spese' | 'saldi' | 'statistiche';

const TABS: { value: Tab; label: string }[] = [
  { value: 'spese', label: 'Spese' },
  { value: 'saldi', label: 'Saldi' },
  { value: 'statistiche', label: 'Statistiche' },
];

function Bars({
  rows,
  currency,
}: {
  rows: { label: string; totalCents: number; color?: string; icon?: ReactNode }[];
  currency: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.totalCents));
  return (
    <ul className="mt-4 space-y-3.5">
      {rows.map((row, index) => {
        const pct = Math.round((row.totalCents / max) * 100);
        return (
          <li key={row.label}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 text-ink-soft">
                {row.icon}
                <span className="truncate">{row.label}</span>
              </span>
              <span className="shrink-0 tnum text-muted">{formatMoney(row.totalCents, currency)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  background: row.color
                    ? `linear-gradient(90deg, ${row.color}, ${row.color}88)`
                    : 'linear-gradient(90deg, var(--color-primary), var(--color-accent))',
                  boxShadow: row.color
                    ? `0 0 12px -2px ${row.color}66`
                    : '0 0 12px -2px rgba(201,242,77,0.5)',
                  transformOrigin: 'left',
                  animation: 'grow-x 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
                  animationDelay: `${index * 60}ms`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Donut({
  rows,
  currency,
}: {
  rows: { label: string; totalCents: number; color: string }[];
  currency: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.totalCents, 0);
  const radius = 56;
  const stroke = 16;
  const circumference = 2 * Math.PI * radius;
  const gap = rows.length > 1 ? stroke + 3 : 0;
  const uid = useId().replace(/:/g, '');
  const [drawn, setDrawn] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  let offset = 0;

  useEffect(() => {
    if (drawn) return;
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [drawn]);

  return (
    <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: 176, height: 176 }}>
        <svg viewBox="0 0 168 168" className="h-full w-full -rotate-90" aria-hidden>
          <defs>
            {rows.map((row, index) => (
              <linearGradient key={row.label} id={`${uid}-${index}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={row.color} />
                <stop offset="100%" stopColor={row.color} stopOpacity={0.55} />
              </linearGradient>
            ))}
          </defs>
          <circle cx="84" cy="84" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
          {rows.map((row, index) => {
            const frac = total === 0 ? 0 : row.totalCents / total;
            const arc = frac * circumference;
            const dash = Math.max(arc - gap, 0.5);
            const circle = (
              <circle
                key={row.label}
                cx="84"
                cy="84"
                r={radius}
                fill="none"
                stroke={`url(#${uid}-${index})`}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${drawn ? dash : 0} ${circumference}`}
                strokeDashoffset={-offset}
                style={{
                  transition: 'stroke-dasharray 0.9s cubic-bezier(0.22, 1, 0.36, 1)',
                  transitionDelay: `${index * 90}ms`,
                  filter: `drop-shadow(0 0 6px ${row.color}55)`,
                }}
              />
            );
            offset += arc;
            return circle;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">Totale</span>
          <span className="mt-1 font-display text-base leading-none tnum text-ink">
            {formatMoney(total, currency)}
          </span>
        </div>
      </div>
      <ul className="w-full space-y-2.5">
        {rows.map((row) => {
          const pct = total === 0 ? 0 : Math.round((row.totalCents / total) * 100);
          return (
            <li key={row.label} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
              <span className="flex-1 truncate text-ink-soft">{row.label}</span>
              <span className="shrink-0 tnum text-muted">{pct}%</span>
              <span className="w-24 shrink-0 text-right tnum text-ink">
                {formatMoney(row.totalCents, currency)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Space() {
  const spaceQuery = useSpace();
  const expensesQuery = useExpenseFeed(50);
  const settlementsQuery = useSettlements();
  const { user } = useSession();
  const invalidate = useInvalidate();
  const toast = useToast();

  const currentUserId = user?.id ?? 0;
  const [tab, setTab] = useState<Tab>('spese');
  const [pendingDelete, setPendingDelete] = useState<Settlement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Deduplica per id: un inserimento tra una pagina e l'altra può far comparire
  // la stessa spesa in due pagine. Questo hook deve stare prima dei return
  // anticipati, altrimenti l'ordine degli hook cambia tra caricamento e dati.
  const expenses = useMemo(() => {
    const seen = new Set<number>();
    const list: Expense[] = [];
    for (const page of expensesQuery.data?.pages ?? []) {
      for (const expense of page.expenses) {
        if (seen.has(expense.id)) continue;
        seen.add(expense.id);
        list.push(expense);
      }
    }
    return list;
  }, [expensesQuery.data]);

  if (spaceQuery.isLoading) return <LoadingBlock />;
  // Errore solo se non c'è alcun dato: un refetch in background fallito non
  // deve svuotare la pagina, che resta con gli ultimi dati buoni.
  if (!spaceQuery.data) {
    return <ErrorState message="Spazio non trovato." onRetry={() => void spaceQuery.refetch()} />;
  }

  const { space, members, balances, stats } = spaceQuery.data;
  const memberById = new Map(members.map((member) => [member.id, member]));
  const settlements = settlementsQuery.data ?? [];

  async function deleteSettlement() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.del(`/settlements/${pendingDelete.id}`);
      invalidate();
      toast('Saldatura eliminata');
      setPendingDelete(null);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await api.download('/export.csv');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setExporting(false);
    }
  }

  return (
    <Reveal className="space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Home
      </Link>

      <Card className="rounded-3xl p-5 sm:p-6">
        <div className="relative flex flex-col gap-5">
          {/* Identità dello spazio + partecipanti */}
          <div className="flex items-start gap-3 sm:gap-4">
            <span
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-line bg-white/[0.03] text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              aria-hidden
            >
              <Users className="h-7 w-7" />
            </span>

            <div className="min-w-0 flex-1">
              <h1 className="min-w-0 text-balance break-words font-display text-3xl leading-none text-ink sm:text-4xl">
                Spazio condiviso
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.03] py-1 pr-2.5 pl-1">
                  <span className="flex -space-x-2">
                    {members.slice(0, 4).map((member) => (
                      <Avatar key={member.id} user={member} size="xs" className="ring-2 ring-surface" />
                    ))}
                    {members.length > 4 && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-muted font-mono text-[9px] font-semibold text-ink-soft ring-2 ring-surface">
                        +{members.length - 4}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {members.length} {members.length === 1 ? 'membro' : 'membri'}
                  </span>
                </span>

                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  {space.expenseCount} {space.expenseCount === 1 ? 'spesa' : 'spese'}
                </span>
              </div>
            </div>
          </div>

          {/* Barra azioni */}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Link
              to="/spese/nuova"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_12px_26px_-14px_rgba(201,242,77,0.75)] transition-all duration-150 hover:bg-primary-hover active:scale-[0.97] sm:flex-none"
            >
              <Plus className="h-4 w-4" aria-hidden />
              <span className="sm:hidden">Aggiungi</span>
              <span className="hidden sm:inline">Aggiungi spesa</span>
            </Link>

            <Link
              to="/saldature/nuova"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-white/[0.04] px-4 text-sm font-medium text-ink transition-all duration-150 hover:border-line-strong hover:bg-white/[0.07] active:scale-[0.97] sm:flex-none"
            >
              <HandCoins className="h-4 w-4" aria-hidden />
              Salda
            </Link>

            <div className="ml-auto flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                className="h-10 w-10 px-0"
                loading={exporting}
                onClick={() => void exportCsv()}
                aria-label="Esporta CSV"
                title="Esporta CSV"
              >
                {!exporting && <Download className="h-4 w-4" aria-hidden />}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <TiltCard max={4} radius="1rem">
        <Card className="p-5">
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label">Il tuo saldo</p>
              <p
                className={cx(
                  'mt-2 font-display text-5xl leading-none tnum',
                  space.myNetCents > 0
                    ? 'text-positive'
                    : space.myNetCents < 0
                      ? 'text-negative'
                      : 'text-ink',
                )}
              >
                {space.myNetCents === 0 ? (
                  'In pari'
                ) : (
                  <AnimatedNumber value={space.myNetCents} currency={space.currency} signed />
                )}
              </p>
            </div>
            <p className="max-w-[16rem] text-sm text-muted">
              {space.myNetCents === 0
                ? 'Non devi nulla a nessuno.'
                : space.myNetCents > 0
                  ? 'Lo spazio ti deve questa cifra.'
                  : 'Devi questa cifra allo spazio.'}
            </p>
          </div>
        </Card>
      </TiltCard>

      <Segmented options={TABS} value={tab} onChange={setTab} ariaLabel="Sezioni dello spazio" />

      {tab === 'spese' && (
        <section>
          {expensesQuery.isLoading ? (
            <LoadingBlock />
          ) : expensesQuery.isError && !expensesQuery.data ? (
            <ErrorState onRetry={() => void expensesQuery.refetch()} />
          ) : expenses.length === 0 ? (
            <EmptyState
              title="Nessuna spesa"
              description="Aggiungi la prima spesa."
              action={
                <Link
                  to="/spese/nuova"
                  className="inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Aggiungi spesa
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              <AnimatedCard className="divide-y divide-line px-2 py-1">
                {expenses.map((expense) => (
                  <ExpenseItem key={expense.id} expense={expense} currentUserId={currentUserId} />
                ))}
              </AnimatedCard>
              {expensesQuery.hasNextPage && (
                <div className="flex justify-center">
                  <Button
                    variant="secondary"
                    loading={expensesQuery.isFetchingNextPage}
                    onClick={() => void expensesQuery.fetchNextPage()}
                  >
                    Carica altre
                  </Button>
                </div>
              )}
              {expensesQuery.isFetchNextPageError && (
                <p className="text-center text-sm text-negative" role="alert">
                  Impossibile caricare altre spese.{' '}
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => void expensesQuery.fetchNextPage()}
                  >
                    Riprova
                  </button>
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'saldi' && (
        <div className="space-y-4">
          <Card className="p-4">
            <BalanceList
              balances={balances}
              members={members}
              currentUserId={currentUserId}
              linkSettlements
            />
          </Card>

          <section>
            <h2 className="mb-2 font-display text-2xl text-ink">Saldature</h2>
            {settlementsQuery.isLoading ? (
              <LoadingBlock />
            ) : settlementsQuery.isError && !settlementsQuery.data ? (
              <ErrorState onRetry={() => void settlementsQuery.refetch()} />
            ) : settlements.length === 0 ? (
              <Card className="p-4 text-sm text-muted">Nessuna saldatura registrata.</Card>
            ) : (
              <AnimatedCard className="divide-y divide-line px-2 py-1">
                {settlements.map((settlement) => (
                  <div key={settlement.id} className="flex items-center gap-3 px-2 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink">
                        <span className="font-medium">
                          {settlement.fromUser.id === currentUserId ? 'Tu' : settlement.fromUser.name}
                        </span>{' '}
                        <span className="text-muted">ha pagato</span>{' '}
                        <span className="font-medium">
                          {settlement.toUser.id === currentUserId ? 'te' : settlement.toUser.name}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                        {formatDate(settlement.settledOn)}
                        {settlement.note ? ` · ${settlement.note}` : ''}
                      </p>
                    </div>
                    <span className="font-display text-lg tnum text-ink">
                      {formatMoney(settlement.amountCents, settlement.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(settlement)}
                      aria-label="Elimina saldatura"
                      className="rounded-lg p-1.5 text-muted transition-colors hover:bg-negative-soft hover:text-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </AnimatedCard>
            )}
          </section>
        </div>
      )}

      {tab === 'statistiche' && (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-display text-2xl text-ink">Ultimi 6 mesi</h2>
            <Bars
              rows={stats.monthly.map((item) => ({
                label: monthLabel(item.month),
                totalCents: item.totalCents,
              }))}
              currency={stats.currency}
            />
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-2xl text-ink">Questo mese per categoria</h2>
            {stats.categories.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nessuna spesa questo mese.</p>
            ) : (
              <Donut
                rows={stats.categories.map((item) => ({
                  label: categoryOf(item.category).label,
                  totalCents: item.totalCents,
                  color: categoryOf(item.category).color,
                }))}
                currency={stats.currency}
              />
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-2xl text-ink">Questo mese per persona</h2>
            <ul className="mt-3 divide-y divide-line">
              {stats.members.map((entry) => {
                const member = memberById.get(entry.userId);
                return (
                  <li key={entry.userId} className="flex items-center gap-3 py-2.5">
                    {member ? (
                      <Avatar user={member} size="sm" />
                    ) : (
                      <span className="h-8 w-8 rounded-full bg-surface-muted" aria-hidden />
                    )}
                    <span className="flex-1 text-sm text-ink">
                      {entry.userId === currentUserId ? 'Tu' : member?.name ?? `Utente #${entry.userId}`}
                    </span>
                    <span className="text-right text-xs text-muted">
                      <span className="block tnum text-ink">
                        Pagato {formatMoney(entry.paidCents, stats.currency)}
                      </span>
                      <span className="block tnum">
                        Quota {formatMoney(entry.shareCents, stats.currency)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}

      <Dialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Eliminare la saldatura?"
        description="I saldi verranno ricalcolati."
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            Annulla
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void deleteSettlement()}>
            Elimina
          </Button>
        </div>
      </Dialog>
    </Reveal>
  );
}
