import { useMemo } from 'react';
import { History } from 'lucide-react';
import { ActivityRow } from '../components/ActivityRow';
import { Reveal } from '../components/Reveal';
import { AnimatedCard, Button, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { formatDate } from '../lib/format';
import { useActivityFeed } from '../lib/queries';
import type { ActivityItem } from '../lib/types';

function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayLabel(key: string): string {
  const today = localDayKey(new Date());
  const yesterday = localDayKey(new Date(Date.now() - 86_400_000));
  if (key === today) return 'Oggi';
  if (key === yesterday) return 'Ieri';
  return formatDate(key);
}

interface Section {
  key: string;
  label: string;
  items: ActivityItem[];
}

function groupByDay(items: ActivityItem[]): Section[] {
  const sections: Section[] = [];
  for (const item of items) {
    const key = localDayKey(new Date(item.createdAt));
    const last = sections[sections.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      sections.push({ key, label: dayLabel(key), items: [item] });
    }
  }
  return sections;
}

function ActivitySkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function Activity() {
  const activityQuery = useActivityFeed(100);

  // Un elemento può comparire in due pagine se nel frattempo ne vengono
  // inseriti di nuovi: deduplichiamo per id prima di raggruppare.
  const items = useMemo(() => {
    const seen = new Set<number>();
    const list: ActivityItem[] = [];
    for (const page of activityQuery.data?.pages ?? []) {
      for (const item of page) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [activityQuery.data]);

  if (activityQuery.isLoading) return <ActivitySkeleton />;
  // Errore solo se non c'è alcun dato: un refetch in background fallito non
  // deve svuotare la scheda, che resta con gli ultimi dati buoni.
  if (!activityQuery.data) {
    return <ErrorState onRetry={() => void activityQuery.refetch()} />;
  }

  const sections = groupByDay(items);

  return (
    <Reveal className="space-y-6">
      <PageHeader title="Attività" subtitle="Tutto ciò che è successo in Quota." />

      {sections.length === 0 ? (
        <EmptyState
          icon={<History className="h-8 w-8" aria-hidden />}
          title="Ancora nessuna attività"
          description="Spese, saldature e commenti compariranno qui man mano che li aggiungete."
        />
      ) : (
        <div className="space-y-6">
          {sections.map((section) => (
            <section key={section.key}>
              <h2 className="mb-2 px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                {section.label}
              </h2>
              <AnimatedCard className="divide-y divide-line px-2 py-1">
                {section.items.map((item) => (
                  <ActivityRow key={item.id} item={item} />
                ))}
              </AnimatedCard>
            </section>
          ))}

          {activityQuery.hasNextPage && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                loading={activityQuery.isFetchingNextPage}
                onClick={() => void activityQuery.fetchNextPage()}
              >
                Carica altre
              </Button>
            </div>
          )}
          {activityQuery.isFetchNextPageError && (
            <p className="text-center text-sm text-negative" role="alert">
              Impossibile caricare altre attività.{' '}
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => void activityQuery.fetchNextPage()}
              >
                Riprova
              </button>
            </p>
          )}
        </div>
      )}
    </Reveal>
  );
}
