"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Category, Suggestion, Txn } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import { num } from "@/lib/format";
import { longToday } from "@/lib/format";
import { refreshAfterMoneyChange, useAccounts, useCategories, useEvents, useHome, usePeriod, useTransactions } from "@/lib/queries";
import { SafeHeader } from "@/components/SafeHeader";
import { PeriodCard } from "@/components/PeriodCard";
import { Ledger } from "@/components/Ledger";
import { EntrySheet, ReadOnlySheet } from "@/components/EntrySheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Toast } from "@/components/Toast";
import { Plus } from "@/components/Icons";
import { QuickStrip } from "@/components/QuickStrip";

export default function TransaksiPage() {
  const qc = useQueryClient();
  const [around, setAround] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | { mode: "new"; template?: Suggestion } | { mode: "open"; txn: Txn }>(null);
  const [toast, setToast] = useState<null | { text: string; undo?: () => void }>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const home = useHome();
  const accountsQ = useAccounts();
  const categoriesQ = useCategories();
  const eventsQ = useEvents();
  const period = usePeriod(around);
  const shownPeriod = around ? period.data : home.data?.period;

  const txq = useTransactions(shownPeriod?.start);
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
    setBusyId(sg.id);
    try {
      const res = await api<{ transaction: Txn }>("/finance/transactions", {
        method: "POST",
        body: {
          account_id: acc.id, amount: sg.kind === "expense" ? -sg.default_amount : sg.default_amount, kind: sg.kind,
          category_id: sg.category_id, note: sg.note ?? sg.name, tag_ids: sg.tag_ids, template_id: sg.id,
        },
      });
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
      setToast({ text: e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e) });
    } finally {
      setBusyId(null);
    }
  };

  const h = home.data;
  const accounts = accountsQ.data?.accounts ?? [];
  const categories = categoriesQ.data?.categories ?? [];
  const error = home.error ?? accountsQ.error ?? categoriesQ.error ?? txq.error;
  const retry = () => {
    for (const q of [home, accountsQ, categoriesQ, txq]) if (q.isError) q.refetch();
  };

  return (
    <main className="screen" data-page="transaksi">
      <header className="topbar">
        <div className="topbar-date">{h ? longToday(h.today) : " "}</div>
        <ThemeToggle />
      </header>

      {error && error.status !== 401 && (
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
          {h && shownPeriod && txq.isSuccess && txns.length === 0 && h.has_accounts && (
            <p style={{ margin: "24px 20px", fontSize: 14, color: "var(--muted)" }}>
              {shownPeriod.is_current ? "Belum ada transaksi di periode ini. Tekan + untuk mencatat yang pertama." : "Tidak ada transaksi di periode ini."}
            </p>
          )}

          {h && <Ledger txns={txns} today={h.today} icons={icons} onOpen={(t) => setSheet({ mode: "open", txn: t })} />}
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
            today={h.today}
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
      {toast && (
        <Toast text={toast.text} onDone={() => setToast(null)}
          action={toast.undo ? { label: "Batal", onClick: toast.undo } : undefined} />
      )}
    </main>
  );
}
