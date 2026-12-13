import { useCallback } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type {
  ActivityItem,
  Expense,
  ExpenseDetail,
  Overview,
  Settlement,
  ShoppingItem,
  SpaceDetail,
} from './types';

export function useOverview() {
  return useQuery({
    queryKey: ['overview'],
    queryFn: () => api.get<Overview>('/overview'),
  });
}

/** L'unico spazio condiviso: saldi, statistiche e membri. */
export function useSpace() {
  return useQuery({
    queryKey: ['space'],
    queryFn: () => api.get<SpaceDetail>('/space'),
  });
}

export function useExpenses(params: { limit?: number; q?: string }) {
  const search = new URLSearchParams();
  if (params.limit) search.set('limit', String(params.limit));
  if (params.q) search.set('q', params.q);
  const qs = search.toString();

  return useQuery({
    queryKey: ['expenses', params],
    queryFn: () => api.get<{ expenses: Expense[]; total: number }>(`/expenses${qs ? `?${qs}` : ''}`),
  });
}

/**
 * Paginated expense list. "Carica altre" appends the next page without
 * downloading the whole history; duplicates are removed by id.
 */
export function useExpenseFeed(limit = 50) {
  return useInfiniteQuery({
    queryKey: ['expense-feed', limit],
    queryFn: ({ pageParam }) => {
      const search = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      return api.get<{ expenses: Expense[]; total: number }>(`/expenses?${search.toString()}`);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.expenses.length, 0);
      return loaded < lastPage.total ? loaded : undefined;
    },
  });
}

export function useExpense(id: number | undefined) {
  return useQuery({
    queryKey: ['expense', id],
    queryFn: () => api.get<{ expense: ExpenseDetail }>(`/expenses/${id}`).then((res) => res.expense),
    enabled: Boolean(id && id > 0),
  });
}

export function useActivity(limit = 100, refetchInterval?: number) {
  const search = new URLSearchParams({ limit: String(limit) });
  return useQuery({
    queryKey: ['activity', limit],
    queryFn: () =>
      api.get<{ activity: ActivityItem[] }>(`/activity?${search.toString()}`).then((res) => res.activity),
    refetchInterval,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

/** Paginated activity feed for the Activity tab ("Carica altre"). */
export function useActivityFeed(limit = 100) {
  return useInfiniteQuery({
    queryKey: ['activity-feed', limit],
    queryFn: ({ pageParam }) => {
      const search = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      return api
        .get<{ activity: ActivityItem[] }>(`/activity?${search.toString()}`)
        .then((res) => res.activity);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < limit) return undefined;
      return allPages.reduce((sum, page) => sum + page.length, 0);
    },
    refetchOnWindowFocus: true,
  });
}

export function useSettlements() {
  return useQuery({
    queryKey: ['settlements'],
    queryFn: () =>
      api.get<{ settlements: Settlement[] }>('/settlements').then((res) => res.settlements),
  });
}

/**
 * The shared shopping list. Polls periodically so a partner's changes show up
 * without a manual refresh.
 */
export function useShoppingItems() {
  return useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: ShoppingItem[] }>('/shopping').then((res) => res.items),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

export interface ShoppingSuggestion {
  name: string;
  category: string | null;
  count: number;
  lastAddedAt: string;
}

/**
 * “I soliti”, ricavati dalla cronologia delle aggiunte lato server. A differenza
 * dei vecchi suggerimenti locali, sono condivisi tra i dispositivi e
 * sopravvivono allo svuotamento della lista.
 */
export function useShoppingSuggestions() {
  return useQuery({
    queryKey: ['shopping-suggestions'],
    queryFn: () =>
      api
        .get<{ suggestions: ShoppingSuggestion[] }>('/shopping/suggestions')
        .then((res) => res.suggestions),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useInvalidate() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries();
  }, [queryClient]);
}
