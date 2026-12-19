"use client";

import { useState } from "react";
import type { SafeToSpend } from "@/lib/types";
import { num } from "@/lib/format";
import { swatch } from "./CategoryBadge";
import { useT } from "@/lib/i18n";

/** The hero: how much is safe to spend today, with today's spends stacked into the daily allowance. */
export function SafeHeader({ s }: { s: SafeToSpend }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const over = s.left_today < 0;
  const daily = Math.max(s.daily, 1);
  const pct = Math.min(100, Math.round((s.spent_today / daily) * 100));
  const payday = s.days_left <= 1 ? t.safe.paydayTomorrow : t.safe.paydayIn(s.days_left);
  const counted = s.today_expenses.filter((x) => !x.routine);
  const routineToday = s.today_expenses.filter((x) => x.routine).reduce((a, x) => a - x.amount, 0);
  const lines: [string, number][] = [
    [t.safe.billsBefore, s.unpaid_bills],
    [t.safe.routineLeft, s.routine_reserve],
    [t.safe.savingsPending, s.planned_savings],
    [t.safe.eventLeft, s.event_reserve],
  ];

  return (
    <section style={{ padding: "4px 20px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t.safe.title}</h1>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{payday}</span>
      </div>
      <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, color: over ? "var(--out-ink)" : "var(--ink)", letterSpacing: "-0.035em", lineHeight: 1 }}>
        <span style={{ fontSize: 28, fontWeight: 700 }}>{over ? "−" : ""}Rp</span>
        <span style={{ fontSize: "clamp(44px, 15vw, 64px)", fontWeight: 800 }}>{num(s.left_today)}</span>
      </div>
      <div style={{ marginTop: 14, height: 18, display: "flex", gap: 3, overflow: "hidden" }} role="img" aria-label={t.safe.usedPct(pct)}>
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
          {t.safe.spentOf(num(s.spent_today), num(s.daily))}
        </span>
        <button className="link-btn" style={{ flex: "none" }} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? t.common.close : t.common.details}
        </button>
      </div>
      {open && (
        <div className="tn" style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 13, color: "var(--muted)", borderLeft: "2px solid var(--ube)", paddingLeft: 12 }}>
          <span>{t.safe.morning}</span><span>{num(s.start_of_day_balance)}</span>
          {lines.filter(([, v]) => v > 0).map(([label, v]) => (
            <span key={label} style={{ display: "contents" }}><span>{label}</span><span>−{num(v)}</span></span>
          ))}
          <span style={{ color: "var(--ink)", fontWeight: 700 }}>{t.safe.splitDays(s.days_left)}</span>
          <span style={{ color: "var(--ink)", fontWeight: 700 }}>{t.safe.perDay(num(s.daily))}</span>
          {routineToday > 0 && (
            <span style={{ gridColumn: "1 / -1", fontSize: 12 }}>
              {t.safe.routineNote(num(routineToday))}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
