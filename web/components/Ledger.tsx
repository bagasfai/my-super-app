"use client";

import type { Txn } from "@/lib/types";
import { clockTime, dayLabel, num, signed } from "@/lib/format";
import { Badge } from "./CategoryBadge";

const kindIcon: Record<string, string> = { transfer: "transfer", opening: "opening", adjustment: "adjust" };

function iconFor(t: Txn, icons: Map<string, string>) {
  return kindIcon[t.kind] ?? (t.category_id ? icons.get(t.category_id) : undefined) ?? "shop";
}

function title(t: Txn) {
  if (t.note) return t.note;
  if (t.kind === "transfer") return "Transfer";
  if (t.kind === "opening") return "Saldo awal";
  if (t.splits && t.splits.length > 1) return `${t.splits[0].category_name} + ${t.splits.length - 1} lainnya`;
  return t.category_name ?? "Tanpa kategori";
}

function sub(t: Txn) {
  if (t.kind === "transfer") return `${t.from_account_name ?? "?"} ke ${t.account_name}`;
  return t.account_name;
}

export function Ledger({ txns, today, icons, onOpen }: {
  txns: Txn[];
  today: string;
  icons: Map<string, string>;
  onOpen: (t: Txn) => void;
}) {
  const days: { date: string; items: Txn[] }[] = [];
  for (const t of txns) {
    const last = days[days.length - 1];
    if (last && last.date === t.txn_date) last.items.push(t);
    else days.push({ date: t.txn_date, items: [t] });
  }
  return (
    <>
      {days.map((d) => {
        const spent = d.items.reduce((a, t) => a + (t.kind === "expense" ? -t.amount : 0), 0);
        return (
          <section key={d.date}>
            <div className="stick-head">
              <h2 className="disp">{dayLabel(d.date, today)}</h2>
              <span className="tn">{spent > 0 ? `−${num(spent)}` : ""}</span>
            </div>
            {d.items.map((t) => {
              const neutral = t.kind === "transfer";
              return (
                <button key={t.id} className="row" onClick={() => onOpen(t)}>
                  <Badge color={neutral ? "ube" : t.category_color ?? "gula"} icon={iconFor(t, icons)} />
                  <div className="row-body">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row-title">{title(t)}</div>
                      <div className="row-sub">
                        {sub(t)}
                        {t.splits && t.splits.length > 1 ? <span className="row-parts">{t.splits.length} kategori</span> : null}
                        {t.installment_count ? <span className="row-split">cicilan {t.installment_count}x</span> : null}
                        {t.event_name && <span className="row-event">{t.event_name}</span>}
                        {t.tags.map((g) => <span key={g} style={{ marginLeft: 6, color: "var(--link)", fontWeight: 700 }}>#{g}</span>)}
                      </div>
                    </div>
                    <div style={{ flex: "none" }}>
                      <div className="row-amt tn" style={{ color: neutral ? "var(--muted)" : t.amount < 0 ? "var(--ink)" : "var(--in-ink)" }}>
                        {neutral ? num(t.amount) : signed(t.amount)}
                      </div>
                      <div className="row-time tn">{clockTime(t.created_at)}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
