"use client";

import type { Txn } from "@/lib/types";
import type { OutboxItem } from "@/lib/outbox";
import { clockTime, dayLabel, num, signed } from "@/lib/format";
import { Badge } from "./CategoryBadge";
import { tr, useT } from "@/lib/i18n";

const kindIcon: Record<string, string> = { transfer: "transfer", opening: "opening", adjustment: "adjust" };

function iconFor(t: Txn, icons: Map<string, string>) {
  return kindIcon[t.kind] ?? (t.category_id ? icons.get(t.category_id) : undefined) ?? "shop";
}

function title(t: Txn) {
  if (t.note) return t.note;
  const L = tr().ledger;
  if (t.kind === "transfer") return L.transfer;
  if (t.kind === "opening") return L.opening;
  if (t.splits && t.splits.length > 1) return L.more(t.splits[0].category_name ?? "", t.splits.length - 1);
  return t.category_name ?? L.noCategory;
}

function sub(t: Txn) {
  if (t.kind === "transfer") return tr().ledger.to(t.from_account_name ?? "?", t.account_name);
  return t.account_name;
}

type Day = { date: string; waiting: OutboxItem[]; items: Txn[] };

/** Groups by day, newest first; entries still on the phone go on top of their day. */
export function groupDays(txns: Txn[], pending: OutboxItem[]): Day[] {
  const days: Day[] = [];
  for (const t of txns) {
    const last = days[days.length - 1];
    if (last && last.date === t.txn_date) last.items.push(t);
    else days.push({ date: t.txn_date, waiting: [], items: [t] });
  }
  for (const p of [...pending].reverse()) {
    let d = days.find((x) => x.date === p.txn_date);
    if (!d) {
      d = { date: p.txn_date, waiting: [], items: [] };
      const at = days.findIndex((x) => x.date < p.txn_date);
      days.splice(at < 0 ? days.length : at, 0, d);
    }
    d.waiting.push(p);
  }
  return days;
}

export function Ledger({ txns, pending = [], today, icons, onOpen, onOpenPending }: {
  txns: Txn[];
  pending?: OutboxItem[];
  today: string;
  icons: Map<string, string>;
  onOpen: (t: Txn) => void;
  onOpenPending?: () => void;
}) {
  const L = useT().ledger;
  const days = groupDays(txns, pending);
  return (
    <>
      {days.map((d) => {
        const spent = d.items.reduce((a, t) => a + (t.kind === "expense" ? -t.amount : 0), 0)
          + d.waiting.reduce((a, p) => a + (p.kind === "expense" && p.status === "pending" ? -p.amount : 0), 0);
        return (
          <section key={d.date}>
            <div className="stick-head">
              <h2 className="disp">{dayLabel(d.date, today)}</h2>
              <span className="tn">{spent > 0 ? `−${num(spent)}` : ""}</span>
            </div>
            {d.waiting.map((p) => (
              <button key={p.key} className="row row-pending" onClick={onOpenPending}>
                <Badge color={p.category_color ?? "gula"} icon={(p.category_id ? icons.get(p.category_id) : undefined) ?? "shop"} />
                <div className="row-body">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row-title">{p.label}</div>
                    <div className="row-sub">
                      {p.account_name}
                      <span className={p.status === "failed" ? "row-wait is-failed" : "row-wait"}>
                        {p.status === "failed" ? L.failed : L.waiting}
                      </span>
                    </div>
                  </div>
                  <div style={{ flex: "none" }}>
                    <div className="row-amt tn">{signed(p.amount)}</div>
                    <div className="row-time tn">{clockTime(p.queued_at)}</div>
                  </div>
                </div>
              </button>
            ))}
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
                        {t.splits && t.splits.length > 1 ? <span className="row-parts">{L.parts(t.splits.length)}</span> : null}
                        {t.installment_count ? <span className="row-split">{L.instalment(t.installment_count)}</span> : null}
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
