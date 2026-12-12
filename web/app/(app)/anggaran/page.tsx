"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { BudgetLineView } from "@/lib/types";
import { longToday, num, periodLabel } from "@/lib/format";
import { isAhead, lineColor, paceOf } from "@/lib/budget";
import { refreshAfterBudgetChange, useBudget, useCategories, useTags } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { ChevronLeft, ChevronRight } from "@/components/Icons";
import { LineSheet, PlanSheet } from "@/components/BudgetSheets";

type SheetState = null | "plan" | "new-line" | BudgetLineView;

const minus = (n: number) => (n < 0 ? "−" : "");

export default function AnggaranPage() {
  const qc = useQueryClient();
  const [around, setAround] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const budgetQ = useBudget(around);
  const categories = useCategories().data?.categories ?? [];
  const tags = useTags().data?.tags ?? [];
  const b = budgetQ.data;

  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    refreshAfterBudgetChange(qc);
  }, [qc]);

  const per = b?.period;
  const { day, days, pace } = per && b ? paceOf(per.start, per.end, b.today) : { day: 0, days: 0, pace: 0 };
  const left = b ? b.total - b.spent : 0;
  const usedShare = b && b.total > 0 ? b.spent / b.total : 0;
  const daysLeft = days - day + 1;
  const routine = b?.lines.filter((l) => l.reserve_remaining) ?? [];
  const flexible = b?.lines.filter((l) => !l.reserve_remaining) ?? [];
  const plan = b?.plan ? b.plans.find((p) => p.id === b.plan!.id) : undefined;
  const colorIndex = new Map(b?.lines.map((l, i) => [l.id, i]) ?? []);

  return (
    <main className="screen" style={{ paddingBottom: 110 }}>
      <header className="topbar">
        <div className="topbar-date">{b ? longToday(b.today) : " "}</div>
        {b && (
          <button className="link-btn" style={{ height: 44, padding: "0 10px", fontSize: 14 }} onClick={() => setSheet("plan")}>Atur</button>
        )}
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">Anggaran</h1>

      {budgetQ.error && budgetQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{budgetQ.error.message}</span>
          <button className="chip" onClick={() => budgetQ.refetch()}>Coba lagi</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {per && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px 0" }}>
              <button className="icon-btn" aria-label="Periode sebelumnya" disabled={!per.prev} onClick={() => per.prev && setAround(per.prev)}><ChevronLeft /></button>
              <div style={{ flex: 1, textAlign: "center" }}>
                <div className="disp tn" style={{ fontSize: 17, fontWeight: 700 }}>{periodLabel(per.start, per.end)}</div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  {per.is_current ? `Periode ini, hari ke-${day} dari ${days}` : `${b?.plan ? b.plan.name : "Tanpa rencana"}, sudah selesai`}
                </div>
              </div>
              <button className="icon-btn" aria-label="Periode berikutnya" disabled={!per.next} onClick={() => per.next && setAround(per.is_current ? null : per.next)}><ChevronRight /></button>
            </div>
          )}

          {b && !b.plan && (
            <div className="empty">
              <p>{b.plans.length === 0
                ? "Belum ada rencana anggaran. Buat satu, misalnya Normal, lalu isi jatah per kategori."
                : "Periode ini belum pakai rencana. Pilih rencana yang mau dipakai."}</p>
              <button onClick={() => setSheet("plan")}>{b.plans.length === 0 ? "Buat rencana" : "Pilih rencana"}</button>
            </div>
          )}

          {b && b.plan && (
            <section style={{ padding: "12px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
                {per?.is_current ? `Sisa anggaran untuk ${daysLeft} hari` : "Sisa anggaran di akhir periode"}
              </h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1, color: left < 0 ? "var(--out-ink)" : undefined }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>{minus(left)}Rp</span>
                <span style={{ fontSize: 56, fontWeight: 800 }}>{num(left)}</span>
              </div>
              <div className="budget-meter" role="img"
                aria-label={`Terpakai ${Math.round(usedShare * 100)} persen, waktu berjalan ${Math.round(pace * 100)} persen`}>
                <span>Terpakai</span>
                <div className="meter-track"><div className="seg" style={{ width: `${Math.min(100, usedShare * 100).toFixed(1)}%`, background: "var(--action)" }} /></div>
                <span className="tn">{Math.round(usedShare * 100)}%</span>
                <span>Waktu</span>
                <div className="meter-track"><div className="seg" style={{ width: `${(pace * 100).toFixed(1)}%`, background: "var(--hatch)", animationDelay: ".15s" }} /></div>
                <span className="tn">{Math.round(pace * 100)}%</span>
              </div>
              <p className="tn" style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                Keluar {num(b.spent)} dari {num(b.total)}
                {per?.is_current ? (usedShare > pace + 0.05 ? ", lebih cepat dari waktu." : ", masih di belakang waktu.") : "."}
                {b.unbudgeted > 0 && <> Ada {num(b.unbudgeted)} di luar anggaran, dari kategori yang belum masuk baris mana pun.</>}
              </p>
            </section>
          )}

        </div>
        <div className="desk-main">
          {b && b.plan && b.lines.length === 0 && (
            <div className="empty">
              <p>Rencana {b.plan.name} masih kosong. Tambah baris pertama, misalnya Makan dengan kategori Makan & Minum.</p>
              <button onClick={() => setSheet("new-line")}>Tambah baris</button>
            </div>
          )}

          {b && b.plan && [
            { label: "Rutin", items: routine, note: "Dipakai sedikit-sedikit. Sisanya dipesan dulu dari saldo, jadi ikut mengurangi Aman dipakai hari ini." },
            { label: "Fleksibel", items: flexible, note: "Batas per kategori, tidak dipesan dari saldo. Garis putus-putus = posisi hari ini." },
          ].filter((g) => g.items.length > 0).map((g) => (
            <section key={g.label} style={{ marginTop: 10 }}>
              <div className="stick-head" style={{ flexDirection: "column", alignItems: "stretch", padding: "16px 20px 8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <h2 className="disp">{g.label}</h2>
                  <span className="tn">sisa {minus(sum(g.items))}{num(sum(g.items))}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>{g.note}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "2px 14px 0" }}>
                {g.items.map((l) => (
                  <LineCard key={l.id} l={l} pace={per?.is_current ? pace : 1}
                    color={lineColor(l, colorIndex.get(l.id) ?? 0, categories)} onOpen={() => setSheet(l)} />
                ))}
              </div>
            </section>
          ))}

          {b && b.plan && b.lines.length > 0 && (
            <div style={{ padding: "22px 20px 0", textAlign: "center" }}>
              <button className="ghost-btn" onClick={() => setSheet("new-line")}>Tambah baris</button>
            </div>
          )}

        </div>
      </div>

      {sheet === "plan" && b && <PlanSheet budget={b} onClose={() => setSheet(null)} onSaved={saved} />}
      {sheet && sheet !== "plan" && b?.plan && (
        <LineSheet planId={b.plan.id} plan={plan} line={sheet === "new-line" ? undefined : sheet}
          categories={categories} tags={tags} onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}

function sum(lines: BudgetLineView[]) {
  return lines.reduce((a, l) => a + l.left, 0);
}

function LineCard({ l, pace, color, onOpen }: { l: BudgetLineView; pace: number; color: string; onOpen: () => void }) {
  const budget = l.amount + l.rollover_in;
  const share = budget > 0 ? l.spent / budget : l.spent > 0 ? 1 : 0;
  const ahead = l.left >= 0 && isAhead(l, pace);
  const over = l.left < 0;
  const carried = l.rollover_in !== 0
    ? ` (${l.rollover_in > 0 ? "+" : "−"}${num(l.rollover_in)} ${l.rollover_in > 0 ? "sisa lalu" : "kelebihan lalu"})`
    : "";
  const state = over ? `lewat ${num(-l.left)}` : ahead ? "lebih cepat dari jadwal" : "";
  return (
    <button className="line-card" onClick={onOpen}
      aria-label={`${l.name}, terpakai ${Math.round(share * 100)} persen, sisa ${minus(l.left)}${num(l.left)}${state ? `, ${state}` : ""}`}>
      <div className="seg line-fill" style={{ width: `${Math.min(100, share * 100).toFixed(1)}%`, background: `var(--${color})` }} />
      {pace < 1 && <div className="line-pace" style={{ left: `${(pace * 100).toFixed(1)}%` }} />}
      <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
        <div className="line-name">{l.name}</div>
        <div className="line-sub tn">{num(l.spent)} dari {num(l.amount)}{carried}</div>
      </div>
      <div style={{ position: "relative", textAlign: "right" }}>
        <div className="line-left tn" style={{ color: over || ahead ? "var(--out-ink)" : undefined }}>
          {over ? `−${num(-l.left)}` : `sisa ${num(l.left)}`}
        </div>
        {(over || ahead) && <div className="line-flag">{over ? "kelewatan" : "lebih cepat"}</div>}
      </div>
    </button>
  );
}
