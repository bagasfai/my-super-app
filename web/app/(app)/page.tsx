"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Category, Suggestion, Txn } from "@/lib/types";
import { api, ApiError, newKey } from "@/lib/api";
import { longToday, num, toISODate } from "@/lib/format";
import { refreshAfterMoneyChange, useAccounts, useCategories, useEvents, useHome, usePeriod, useSavedFilters, useTags, useTransactions } from "@/lib/queries";
import { emptyFilter, isEmptyFilter, normalize, type TxnFilter } from "@/lib/filters";
import { FilterBar, FilterSheet } from "@/components/TxnFilters";
import { SafeHeader } from "@/components/SafeHeader";
import { PeriodCard } from "@/components/PeriodCard";
import { Ledger } from "@/components/Ledger";
import { EntrySheet, ReadOnlySheet } from "@/components/EntrySheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Toast } from "@/components/Toast";
import { Plus } from "@/components/Icons";
import { QuickStrip } from "@/components/QuickStrip";
import { SyncPill, SyncSheet } from "@/components/SyncPill";
import { isOffline } from "@/lib/net";
import { enqueue } from "@/lib/outbox";
import { useOffline, useOutbox } from "@/lib/sync";

const noSubscribe = () => () => {};

export default function TransaksiPage() {
  const qc = useQueryClient();
  const [around, setAround] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | { mode: "new"; template?: Suggestion } | { mode: "open"; txn: Txn }>(null);
  const [toast, setToast] = useState<null | { text: string; undo?: () => void }>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [filter, setFilter] = useState<TxnFilter>(emptyFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const filtering = !isEmptyFilter(filter);
  const outbox = useOutbox();
  const offline = useOffline();

  const home = useHome();
  const accountsQ = useAccounts();
  const categoriesQ = useCategories();
  const eventsQ = useEvents();
  const period = usePeriod(around);
  const shownPeriod = around ? period.data : home.data?.period;
  // With no signal the cached home can be from yesterday; the phone's own date wins then.
  const localToday = useSyncExternalStore(noSubscribe, () => toISODate(new Date()), () => "");
  const today = home.data && home.data.today > localToday ? home.data.today : localToday;

  const txq = useTransactions(shownPeriod?.start, filter);
  const tagsQ = useTags();
  const savedQ = useSavedFilters();
  const savedFilters = useMemo(() => (savedQ.data?.filters ?? []).map((f) => ({ ...f, params: normalize(f.params) })), [savedQ.data]);
  const totals = txq.data?.pages[0]?.totals;
  const txns = useMemo(() => txq.data?.pages.flatMap((p) => p.transactions) ?? [], [txq.data]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = txq;

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver((e) => {
      if (e[0].isIntersecting && !isFetchingNextPage) fetchNextPage();
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const icons = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categoriesQ.data?.categories ?? []) {
      m.set(c.id, c.icon ?? "shop");
      for (const ch of c.children ?? []) m.set(ch.id, ch.icon ?? c.icon ?? "shop");
    }
    return m;
  }, [categoriesQ.data]);

  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast({ text: msg });
    refreshAfterMoneyChange(qc);
  }, [qc]);

  const catById = useMemo(() => {
    const m = new Map<string, Category>();
    for (const c of categoriesQ.data?.categories ?? []) {
      m.set(c.id, c);
      for (const ch of c.children ?? []) m.set(ch.id, { ...ch, color: ch.color ?? c.color });
    }
    return m;
  }, [categoriesQ.data]);

  const quick = async (sg: Suggestion) => {
    const acc = accountsQ.data?.accounts.find((a) => a.id === sg.use_account_id && !a.archived);
    if (sg.default_amount === null || !acc) {
      setSheet({ mode: "new", template: sg });
      return;
    }
    const amount = sg.kind === "expense" ? -sg.default_amount : sg.default_amount;
    const body = {
      account_id: acc.id, amount, kind: sg.kind, txn_date: today,
      category_id: sg.category_id, note: sg.note ?? sg.name, tag_ids: sg.tag_ids, template_id: sg.id,
    };
    const key = newKey();
    const queue = () => {
      const c = catById.get(sg.category_id);
      enqueue({
        key, path: "/finance/transactions", body, amount, kind: sg.kind, txn_date: today, label: sg.note ?? sg.name,
        account_name: acc.name, category_id: sg.category_id, category_name: c?.name ?? null, category_color: c?.color ?? null,
      });
      setToast({ text: `${sg.name} Rp${num(sg.default_amount!)} disimpan di HP, dikirim begitu ada sinyal` });
    };
    if (isOffline()) {
      queue();
      return;
    }
    setBusyId(sg.id);
    try {
      const res = await api<{ transaction: Txn }>("/finance/transactions", { method: "POST", idempotencyKey: key, body });
      const id = res.transaction.id;
      setToast({
        text: `${sg.name} Rp${num(sg.default_amount)} dicatat`,
        undo: async () => {
          try {
            await api(`/finance/transactions/${id}`, { method: "DELETE" });
            setToast({ text: `${sg.name} dibatalkan` });
          } catch (e) {
            setToast({ text: e instanceof ApiError ? e.message : String(e) });
          }
          refreshAfterMoneyChange(qc);
        },
      });
      refreshAfterMoneyChange(qc);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) queue();
      else setToast({ text: e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e) });
    } finally {
      setBusyId(null);
    }
  };

  const h = home.data;
  const fromShortcut = useRef(typeof window !== "undefined" && new URLSearchParams(window.location.search).has("catat"));
  useEffect(() => {
    if (!fromShortcut.current || !h?.has_accounts) return;
    fromShortcut.current = false;
    window.history.replaceState(null, "", "/");
    setSheet({ mode: "new" });
  }, [h?.has_accounts]);
  const pending = filtering ? [] : shownPeriod ? outbox.filter((x) => x.txn_date >= shownPeriod.start && x.txn_date <= shownPeriod.end) : [];
  const accounts = accountsQ.data?.accounts ?? [];
  const categories = categoriesQ.data?.categories ?? [];
  const error = home.error ?? accountsQ.error ?? categoriesQ.error ?? txq.error;
  const retry = () => {
    for (const q of [home, accountsQ, categoriesQ, txq]) if (q.isError) q.refetch();
  };

  return (
    <main className="screen" data-page="transaksi">
      <header className="topbar">
        <div className="topbar-date">{h ? longToday(today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>

      {error && error.status !== 401 && !(offline && error.status === 0) && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{error.message}</span>
          <button className="chip" onClick={retry}>Coba lagi</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {h && <SafeHeader s={h.safe_to_spend} />}

          {h && h.has_accounts && (
            <QuickStrip items={h.suggestions} accounts={accounts} categoryOf={(id) => catById.get(id)} onTap={quick} busyId={busyId} />
          )}

          {h && !h.has_accounts && (
            <div className="empty">
              <p>Tambah akun dulu (tunai, bank, e-wallet) beserta saldonya, baru bisa mulai mencatat.</p>
              <Link href="/wallet">Tambah akun</Link>
            </div>
          )}

          {shownPeriod && (
            <PeriodCard p={shownPeriod} onMove={(d) => setAround(d)} onCurrent={() => setAround(null)} />
          )}

        </div>
        <div className="desk-main">
          {h?.has_accounts && (
            <FilterBar filter={filter} onChange={setFilter} saved={savedFilters} totals={totals}
              loading={txq.isFetching && !txq.isFetchingNextPage} onOpenSheet={() => setFilterOpen(true)}
              lookup={{ accounts, categories, tags: tagsQ.data?.tags ?? [] }} />
          )}

          {h && shownPeriod && txq.isSuccess && txns.length === 0 && h.has_accounts && !filtering && (
            <p style={{ margin: "24px 20px", fontSize: 14, color: "var(--muted)" }}>
              {shownPeriod.is_current ? "Belum ada transaksi di periode ini. Tekan + untuk mencatat yang pertama." : "Tidak ada transaksi di periode ini."}
            </p>
          )}

          {h && <Ledger txns={txns} pending={pending} today={today} icons={icons}
            onOpen={(t) => setSheet({ mode: "open", txn: t })} onOpenPending={() => setQueueOpen(true)} />}
          <div ref={sentinel} aria-hidden="true" />
          {isFetchingNextPage && <p style={{ textAlign: "center", fontSize: 13, color: "var(--muted)" }}>Memuat…</p>}
        </div>
      </div>


      {h?.has_accounts && (
        <button className="fab" aria-label="Catat transaksi" onClick={() => setSheet({ mode: "new" })}><Plus /></button>
      )}

      {sheet && h && accountsQ.data && categoriesQ.data && (
        sheet.mode === "open" && !["expense", "income"].includes(sheet.txn.kind) ? (
          <ReadOnlySheet txn={sheet.txn} onClose={() => setSheet(null)} onSaved={saved} />
        ) : (
          <EntrySheet
            today={today}
            accounts={accounts}
            categories={categories}
            favorites={h.top_categories}
            defaultAccountId={h.last_account_id}
            editing={sheet.mode === "open" ? sheet.txn : undefined}
            template={sheet.mode === "new" ? sheet.template : undefined}
            events={eventsQ.data?.events}
            onClose={() => setSheet(null)}
            onSaved={saved}
          />
        )
      )}
      {filterOpen && (
        <FilterSheet filter={filter} saved={savedFilters} lookup={{ accounts, categories, tags: tagsQ.data?.tags ?? [] }}
          onApply={(f) => { setFilter(f); setFilterOpen(false); }} onClose={() => setFilterOpen(false)} />
      )}
      {queueOpen && <SyncSheet offline={offline} items={outbox} onClose={() => setQueueOpen(false)} />}
      {toast && (
        <Toast text={toast.text} onDone={() => setToast(null)}
          action={toast.undo ? { label: "Batal", onClick: toast.undo } : undefined} />
      )}
    </main>
  );
}
