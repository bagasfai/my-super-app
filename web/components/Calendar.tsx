"use client";

import { useState } from "react";
import { dayMonth, monthFull, parseDate, toISODate } from "@/lib/format";
import { ChevronLeft, ChevronRight } from "./Icons";
import { useT } from "@/lib/i18n";

/** Month grid starting Monday; future days are disabled because a spend can't happen tomorrow. */
export function Calendar({ value, today, onPick }: { value: string; today: string; onPick: (d: string) => void }) {
  const t = useT();
  const todayD = parseDate(today);
  const [view, setView] = useState(() => {
    const v = parseDate(value);
    return { y: v.getFullYear(), m: v.getMonth() };
  });
  const first = new Date(view.y, view.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const atCurrentMonth = view.y === todayD.getFullYear() && view.m === todayD.getMonth();
  const move = (delta: number) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => move(-1)} aria-label={t.common.prevMonth}><ChevronLeft size={18} /></button>
        <span className="disp" style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 700 }}>{monthFull(view.m)} {view.y}</span>
        <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => move(1)} disabled={atCurrentMonth} aria-label={t.common.nextMonth}><ChevronRight size={18} /></button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", fontSize: 12, fontWeight: 600, color: "var(--muted)", textAlign: "center" }} aria-hidden="true">
        {t.common.weekdaysMon.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridAutoRows: 32, rowGap: 2 }}>
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const iso = toISODate(new Date(view.y, view.m, i + 1));
          const future = iso > today;
          const selected = iso === value;
          const isToday = iso === today;
          return (
            <button
              key={iso}
              className="tn"
              disabled={future}
              onClick={() => onPick(iso)}
              aria-label={dayMonth(i + 1, monthFull(view.m))}
              aria-pressed={selected}
              style={{
                width: 38, justifySelf: "center", padding: 0, borderRadius: 10, fontSize: 13,
                border: isToday && !selected ? "2px solid var(--ink)" : 0,
                background: selected ? "var(--action)" : "transparent",
                color: selected ? "var(--action-ink)" : future ? "var(--disabled)" : "var(--ink)",
                fontWeight: selected || isToday ? 800 : 500,
              }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
