"use client";

import { useState } from "react";
import type { SafeToSpend } from "@/lib/types";
import { num } from "@/lib/format";
import { swatch } from "./CategoryBadge";

/** The hero: how much is safe to spend today, with today's spends stacked into the daily allowance. */
export function SafeHeader({ s }: { s: SafeToSpend }) {
  const [open, setOpen] = useState(false);
  const over = s.left_today < 0;
  const daily = Math.max(s.daily, 1);
  const pct = Math.min(100, Math.round((s.spent_today / daily) * 100));
  const payday = s.days_left <= 1 ? "gajian besok" : `gajian ${s.days_left} hari lagi`;
  const counted = s.today_expenses.filter((x) => !x.routine);
  const routineToday = s.today_expenses.filter((x) => x.routine).reduce((a, x) => a - x.amount, 0);
  const lines: [string, number][] = [
    ["Tagihan & cicilan sebelum gajian", s.unpaid_bills],
    ["Sisa anggaran rutin", s.routine_reserve],
    ["Tabungan yang belum dipindah", s.planned_savings],
    ["Sisa anggaran acara", s.event_reserve],
  ];

  return (
    <section style={{ padding: "4px 20px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Aman dipakai hari ini</h1>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{payday}</span>
      </div>
      <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, color: over ? "var(--out-ink)" : "var(--ink)", letterSpacing: "-0.035em", lineHeight: 1 }}>
        <span style={{ fontSize: 28, fontWeight: 700 }}>{over ? "−" : ""}Rp</span>
        <span style={{ fontSize: "clamp(44px, 15vw, 64px)", fontWeight: 800 }}>{num(s.left_today)}</span>
      </div>
      <div style={{ marginTop: 14, height: 18, display: "flex", gap: 3, overflow: "hidden" }} role="img" aria-label={`Terpakai ${pct} persen dari jatah hari ini`}>
        {counted.map((x, i) => (
          <div key={x.id} className="seg" style={{
            width: `${Math.max(2, Math.min(100, (-x.amount / daily) * 100)).toFixed(1)}%`,
            background: swatch(x.category_color), animationDelay: `${i * 0.12}s`,
          }} />
        ))}
        {!over && <div className="hatch" />}
      </div>
      <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>
          Sudah keluar Rp{num(s.spent_today)} dari jatah Rp{num(s.daily)}
        </span>
        <button className="link-btn" style={{ flex: "none" }} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Tutup" : "Rincian"}
        </button>
      </div>
      {open && (
        <div className="tn" style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 13, color: "var(--muted)", borderLeft: "2px solid var(--ube)", paddingLeft: 12 }}>
          <span>Saldo yang bisa dipakai pagi ini</span><span>{num(s.start_of_day_balance)}</span>
          {lines.filter(([, v]) => v > 0).map(([label, v]) => (
            <span key={label} style={{ display: "contents" }}><span>{label}</span><span>−{num(v)}</span></span>
          ))}
          <span style={{ color: "var(--ink)", fontWeight: 700 }}>Dibagi {s.days_left} hari</span>
          <span style={{ color: "var(--ink)", fontWeight: 700 }}>{num(s.daily)}/hari</span>
          {routineToday > 0 && (
            <span style={{ gridColumn: "1 / -1", fontSize: 12 }}>
              Pengeluaran Rutin hari ini ({num(routineToday)}) diambil dari sisa anggaran rutin, jadi tidak mengurangi jatah harian.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
