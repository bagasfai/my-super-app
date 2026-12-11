"use client";

import type { Period } from "@/lib/types";
import { num, periodLabel } from "@/lib/format";
import { ChevronLeft, ChevronRight } from "./Icons";

export function PeriodCard({ p, onMove, onCurrent }: { p: Period; onMove: (around: string) => void; onCurrent: () => void }) {
  return (
    <section style={{ marginTop: 26, padding: "16px 12px 14px", borderTop: "1px solid var(--hair)", borderBottom: "1px solid var(--hair)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button className="icon-btn" aria-label="Periode sebelumnya" disabled={!p.prev} onClick={() => p.prev && onMove(p.prev)}><ChevronLeft /></button>
        <div style={{ flex: 1, textAlign: "center" }}>
          <div className="disp tn" style={{ fontSize: 19, fontWeight: 700, letterSpacing: "-0.01em" }}>{periodLabel(p.start, p.end)}</div>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>{p.is_current ? "Periode ini" : "Periode gajian"}</div>
        </div>
        <button className="icon-btn" aria-label="Periode berikutnya" disabled={!p.next} onClick={() => p.next && onMove(p.next)}><ChevronRight /></button>
      </div>
      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <div style={{ padding: "0 10px", textAlign: "center" }}>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>Pemasukan</div>
          <div className="disp tn" style={{ fontSize: 22, fontWeight: 700, color: "var(--in-ink)" }}>+{num(p.income)}</div>
        </div>
        <div style={{ padding: "0 10px", textAlign: "center", borderLeft: "1px solid var(--hair)" }}>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>Pengeluaran</div>
          <div className="disp tn" style={{ fontSize: 22, fontWeight: 700, color: "var(--out-ink)" }}>−{num(p.expense)}</div>
        </div>
      </div>
      {!p.is_current && (
        <div style={{ textAlign: "center", marginTop: 10 }}>
          <button className="ghost-btn" style={{ height: 36, fontSize: 13, padding: "0 16px" }} onClick={onCurrent}>Kembali ke periode ini</button>
        </div>
      )}
    </section>
  );
}
