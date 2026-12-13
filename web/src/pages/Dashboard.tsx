import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Plus, TrendingDown, TrendingUp, Users, Wallet } from 'lucide-react';
import { ActivityRow } from '../components/ActivityRow';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { BalanceList } from '../components/BalanceList';
import { Cube3D } from '../components/Cube3D';
import { ExpenseItem } from '../components/ExpenseItem';
import { GettingStarted } from '../components/GettingStarted';
import { Reveal } from '../components/Reveal';
import { TiltCard } from '../components/TiltCard';
import {
  AnimatedCard,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '../components/ui';
import { cx } from '../lib/cx';
import { formatMoney } from '../lib/format';
import { useOverview } from '../lib/queries';
import { useSession } from '../lib/session';
import { useTabScrollContainer } from '../lib/tabScroll';
import { useReducedMotion } from '../lib/useReducedMotion';

function SectionHeading({
  index,
  title,
  action,
}: {
  index: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-2">
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[10px] font-medium tracking-[0.2em] text-primary">{index}</span>
        <h2 className="font-display text-2xl text-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/**
 * Sezione che entra in scena quando compare nel viewport.
 *
 * Le schede scorrono dentro la propria `section`, non con la finestra: qui
 * l'IntersectionObserver di default (root = viewport) funziona comunque perché
 * il contenuto si muove rispetto alla finestra mentre la scheda scorre.
 */
function RevealSection({ children }: { children: ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10%' }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  );
}

function CompareBar({
  label,
  value,
  max,
  currency,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  currency: string;
  tone: 'primary' | 'muted';
}) {
  const pct = Math.round((value / max) * 100);
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className="tnum text-ink-soft">{formatMoney(value, currency)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={cx(
            'h-full rounded-full',
            tone === 'primary'
              ? 'bg-[linear-gradient(90deg,var(--color-primary),var(--color-accent))] shadow-[0_0_12px_-2px_rgba(201,242,77,0.6)]'
              : 'bg-white/20',
          )}
          style={{
            width: `${pct}%`,
            transformOrigin: 'left',
            animation: 'grow-x 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
        />
      </div>
    </div>
  );
}

function MonthSummary({
  current,
  previous,
}: {
  current: { currency: string; totalCents: number }[];
  previous: { currency: string; totalCents: number }[];
}) {
  const currencies = Array.from(
    new Set([...current.map((item) => item.currency), ...previous.map((item) => item.currency)]),
  );
  const monthName = new Date().toLocaleDateString('it-IT', { month: 'long' });

  if (currencies.length === 0) {
    return <p className="text-sm text-muted">Nessuna spesa registrata questo mese.</p>;
  }

  return (
    <ul className="space-y-6">
      {currencies.map((currency) => {
        const now = current.find((item) => item.currency === currency)?.totalCents ?? 0;
        const before = previous.find((item) => item.currency === currency)?.totalCents ?? 0;
        const diff = now - before;
        const max = Math.max(now, before, 1);
        return (
          <li key={currency}>
            <p className="label uppercase">Speso · {monthName}</p>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.05 }}
              className="mt-2 font-display text-6xl leading-[0.9] tnum text-ink sm:text-7xl"
            >
              <AnimatedNumber value={now} currency={currency} />
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.11 }}
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              {before > 0 || diff !== 0 ? (
                <Badge tone={diff > 0 ? 'negative' : diff < 0 ? 'positive' : 'neutral'}>
                  {diff > 0 ? (
                    <TrendingUp className="h-3 w-3" aria-hidden />
                  ) : diff < 0 ? (
                    <TrendingDown className="h-3 w-3" aria-hidden />
                  ) : null}
                  {diff === 0
                    ? 'come il mese scorso'
                    : `${formatMoney(Math.abs(diff), currency)} ${diff > 0 ? 'in più' : 'in meno'}`}
                </Badge>
              ) : null}
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                vs mese scorso
              </span>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.17 }}
              className="mt-5 space-y-2.5"
            >
              <CompareBar label="Questo mese" value={now} max={max} currency={currency} tone="primary" />
              <CompareBar label="Mese scorso" value={before} max={max} currency={currency} tone="muted" />
            </motion.div>
          </li>
        );
      })}
    </ul>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 w-52" />
      <Skeleton className="h-56 w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default function Dashboard() {
  const { user } = useSession();
  const overviewQuery = useOverview();

  // Parallasse dell'hero: la scheda scorre dentro la `section` della scheda
  // attiva, quindi il contenitore va passato esplicitamente (la finestra non
  // scorre). Con reduced motion il transform resta fermo.
  const scrollRef = useTabScrollContainer();
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ container: scrollRef ?? undefined });
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 24]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, 0.985]);

  if (overviewQuery.isLoading) return <DashboardSkeleton />;
  // Errore solo se non c'è alcun dato: un refetch in background fallito (rete
  // instabile) non deve svuotare la scheda, che resta con gli ultimi dati buoni.
  if (!overviewQuery.data) {
    return <ErrorState onRetry={() => void overviewQuery.refetch()} />;
  }

  const data = overviewQuery.data;
  const currentUserId = user?.id ?? 0;
  const firstName = user?.name.trim().split(/\s+/)[0] ?? '';

  return (
    <Reveal className="space-y-8">
      <PageHeader
        title={firstName ? `Ciao, ${firstName}` : 'Ciao'}
        subtitle="Ecco come stanno le vostre spese."
        actions={
          <>
            <Link
              to="/spazio"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white/[0.04] px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-white/[0.07]"
            >
              <Users className="h-4 w-4" aria-hidden />
              Spazio
            </Link>
            <Link
              to="/spese/nuova"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_12px_26px_-14px_rgba(201,242,77,0.75)] transition-colors hover:bg-primary-hover max-sm:hidden"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Aggiungi spesa
            </Link>
          </>
        }
      />

      <GettingStarted
        hasExpense={data.space.expenseCount > 0}
        hasPartner={data.members.length > 1}
      />

      {/* ── Editorial hero ──────────────────────────────────────── */}
      <motion.div
        style={reduced ? undefined : { y: heroY, scale: heroScale }}
        className="will-change-transform"
      >
        <TiltCard max={5} className="perspective-1000">
          <Card glyph="€" className="rounded-3xl p-6 sm:p-8">
            <Cube3D className="absolute right-4 top-4 z-10" />

            <div className="relative">
              <MonthSummary current={data.month.current} previous={data.month.previous} />
            </div>
          </Card>
        </TiltCard>
      </motion.div>

      <RevealSection>
        <SectionHeading index="01" title="I tuoi saldi" />
        {data.overall.length === 0 ? (
          <Card className="flex items-center gap-2 p-4 text-sm text-muted">
            <Wallet className="h-4 w-4" aria-hidden />
            Nessun saldo da mostrare.
          </Card>
        ) : (
          <div className="space-y-3">
            {data.overall.map((balances) => (
              <Card key={balances.currency} className="p-4">
                {data.overall.length > 1 && <p className="label mb-2">{balances.currency}</p>}
                <BalanceList
                  balances={balances}
                  members={data.members}
                  currentUserId={currentUserId}
                  linkSettlements
                />
              </Card>
            ))}
          </div>
        )}
      </RevealSection>

      <RevealSection>
        <SectionHeading
          index="02"
          title="Spese recenti"
          action={
            data.recentExpenses.length > 0 ? (
              <Link
                to="/spese/nuova"
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-primary hover:underline"
              >
                Aggiungi
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : undefined
          }
        />
        {data.recentExpenses.length === 0 ? (
          <EmptyState
            title="Ancora nessuna spesa"
            description="La prima spesa che registri comparirà qui."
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
          <AnimatedCard className="divide-y divide-line px-2 py-1">
            {data.recentExpenses.map((expense) => (
              <ExpenseItem key={expense.id} expense={expense} currentUserId={currentUserId} />
            ))}
          </AnimatedCard>
        )}
      </RevealSection>

      <RevealSection>
        <SectionHeading
          index="03"
          title="Attività"
          action={
            <Link
              to="/attivita"
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-primary hover:underline"
            >
              Vedi tutte
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
        />
        {data.recentActivity.length === 0 ? (
          <Card className="p-4 text-sm text-muted">Nessuna attività recente.</Card>
        ) : (
          <AnimatedCard className="divide-y divide-line px-2 py-1">
            {data.recentActivity.map((item) => (
              <ActivityRow key={item.id} item={item} />
            ))}
          </AnimatedCard>
        )}
      </RevealSection>
    </Reveal>
  );
}
