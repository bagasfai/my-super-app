"use client";

import { QueryClient, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import { emptyFilter, filterQuery, isEmptyFilter, type SavedFilter, type TxnFilter, type TxnTotals } from "./filters";
import type { Account, Bills, FireView, BillsFeed, Events, Goals, Report, Rule, Template, Budget, Category, Home, NetWorth, Period, Tag, Txn } from "./types";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Try the request even with no signal: the service worker may answer from its cache.
        networkMode: "offlineFirst",
        retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
    },
  });
}

export const keys = {
  home: ["finance", "home"] as const,
  accounts: ["finance", "accounts"] as const,
  categories: ["finance", "categories"] as const,
  period: (around: string) => ["finance", "period", around] as const,
  transactions: (period: string, filter = "") => ["finance", "transactions", period, filter] as const,
  savedFilters: ["finance", "saved-filters"] as const,
  budget: (around: string) => ["finance", "budget", around] as const,
  tags: ["core", "tags"] as const,
  bills: ["finance", "bills"] as const,
  billsFeed: ["finance", "calendar-feed"] as const,
  templates: ["finance", "templates"] as const,
  rules: ["finance", "rules"] as const,
  goals: ["finance", "goals"] as const,
  fire: ["finance", "fire"] as const,
  events: ["finance", "events"] as const,
  reports: (around: string, exclude: string) => ["finance", "reports", around, exclude] as const,
};

export function useHome() {
  return useQuery({ queryKey: keys.home, queryFn: ({ signal }) => api<Home>("/finance/home", { signal }) });
}

export function useAccounts() {
  return useQuery({
    queryKey: keys.accounts,
    queryFn: ({ signal }) => api<{ accounts: Account[]; totals: NetWorth }>("/finance/accounts", { signal }),
  });
}

export function useAllCategories() {
  return useQuery({
    queryKey: [...keys.categories, "all"],
    queryFn: ({ signal }) => api<{ categories: Category[] }>("/finance/categories?include_archived=true", { signal }),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: ({ signal }) => api<{ categories: Category[] }>("/finance/categories", { signal }),
    staleTime: 5 * 60_000,
  });
}

export function usePeriod(around: string | null) {
  return useQuery({
    queryKey: keys.period(around ?? ""),
    queryFn: ({ signal }) => api<Period>(`/finance/periods?around=${around}`, { signal }),
    enabled: !!around,
    staleTime: Infinity,
  });
}

type TxnPage = { transactions: Txn[]; next_cursor: string | null; totals?: TxnTotals };

/** The ledger for a period. With a filter, it may run on all time and asks for totals on the first page. */
export function useTransactions(period: string | undefined, filter: TxnFilter = emptyFilter) {
  const active = !isEmptyFilter(filter);
  const qs = filterQuery(active ? filter : emptyFilter, period);
  if (active) qs.set("totals", "true");
  qs.set("limit", "50");
  const key = active ? qs.toString() : "";
  return useInfiniteQuery({
    queryKey: keys.transactions(active && filter.scope === "all" ? "all" : period ?? "", key),
    queryFn: ({ signal, pageParam }) => {
      const page = new URLSearchParams(qs);
      if (pageParam) page.set("cursor", pageParam);
      return api<TxnPage>(`/finance/transactions?${page}`, { signal });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!period || (active && filter.scope === "all"),
    placeholderData: active ? (prev) => prev : undefined,
  });
}

export function useSavedFilters() {
  return useQuery({
    queryKey: keys.savedFilters,
    queryFn: ({ signal }) => api<{ filters: SavedFilter[] }>("/finance/saved-filters", { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useBudget(around: string | null) {
  return useQuery({
    queryKey: keys.budget(around ?? ""),
    queryFn: ({ signal }) => api<Budget>(`/finance/budget${around ? `?around=${around}` : ""}`, { signal }),
  });
}

export function useBillsFeed() {
  return useQuery({ queryKey: keys.billsFeed, queryFn: ({ signal }) => api<BillsFeed>("/finance/calendar-feed", { signal }) });
}

export function useBills() {
  return useQuery({ queryKey: keys.bills, queryFn: ({ signal }) => api<Bills>("/finance/bills", { signal }) });
}

export function useReport(around: string | null, excludeTags: string[]) {
  const exclude = [...excludeTags].sort().join(",");
  const qs = new URLSearchParams();
  if (around) qs.set("around", around);
  if (exclude) qs.set("exclude_tags", exclude);
  return useQuery({
    queryKey: keys.reports(around ?? "", exclude),
    queryFn: ({ signal }) => api<Report>(`/finance/reports${qs.size ? `?${qs}` : ""}`, { signal }),
    placeholderData: (prev) => prev,
  });
}

export function useTemplates() {
  return useQuery({ queryKey: keys.templates, queryFn: ({ signal }) => api<Template[]>("/finance/templates", { signal }) });
}

export function useRules() {
  return useQuery({ queryKey: keys.rules, queryFn: ({ signal }) => api<Rule[]>("/finance/rules", { signal }) });
}

export function useGoals() {
  return useQuery({ queryKey: keys.goals, queryFn: ({ signal }) => api<Goals>("/finance/goals", { signal }) });
}

export function useFire() {
  return useQuery({ queryKey: keys.fire, queryFn: ({ signal }) => api<FireView>("/finance/fire", { signal }) });
}

export function useEvents() {
  return useQuery({ queryKey: keys.events, queryFn: ({ signal }) => api<Events>("/finance/events", { signal }) });
}

export function useTags() {
  return useQuery({
    queryKey: keys.tags,
    queryFn: ({ signal }) => api<{ tags: Tag[] }>("/tags", { signal }),
    staleTime: 5 * 60_000,
  });
}

export function refreshAfterBudgetChange(qc: QueryClient) {
  for (const key of [keys.home, ["finance", "budget"]]) {
    qc.invalidateQueries({ queryKey: key });
  }
}

export function refreshAfterMoneyChange(qc: QueryClient) {
  for (const key of [keys.home, keys.accounts, ["finance", "transactions"], ["finance", "budget"], keys.bills, ["finance", "reports"], keys.goals, keys.events, keys.fire]) {
    qc.invalidateQueries({ queryKey: key });
  }
}

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: ApiError;
  }
}
