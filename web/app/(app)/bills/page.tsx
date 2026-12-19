"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import type { Bill, Occurrence } from "@/lib/types";
import { longToday, monthShort, num, parseDate, shortDate } from "@/lib/format";
import { dueText, groupOccurrences, ruleText, runwayPos } from "@/lib/bills";
import { refreshAfterMoneyChange, useAccounts, useBills, useCategories } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { AddBillSheet, EditBillSheet, PaySheet } from "@/components/BillSheets";
import { Loading, SkelCards, SkelHero } from "@/components/Skeleton";
import { useT } from "@/lib/i18n";

type SheetState = null | { add: true } | { pay: Occurrence } | { edit: Bill };


export default function BillsPage() {
  const t = useT();
  const qc = useQueryClient();
  const billsQ = useBills();
  const accounts = useAccounts().data?.accounts ?? [];
  const categories = useCategories().data?.categories ?? [];
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const v = billsQ.data;

  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    refreshAfterMoneyChange(qc);
  }, [qc]);

  const groups = v ? groupOccurrences(v.occurrences) : [];
  const billById = new Map(v?.bills.map((b) => [b.id, b]) ?? []);
  const runway = v ? v.occurrences.filter((o) => o.before_payday) : [];
  const unpaidCount = runway.filter((o) => o.status === "due" || o.status === "overdue").length;
  const open = v?.installments.filter((i) => !i.closed) ?? [];

  return (
    <main className="screen no-fab">
      <header className="topbar">
        <div className="topbar-date">{v ? longToday(v.today) : " "}</div>
        {v && (
          <button className="link-btn" style={{ height: 44, padding: "0 10px", fontSize: 14 }} onClick={() => setSheet({ add: true })}>{t.common.add}</button>
        )}
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">{t.bills.title}</h1>

      {billsQ.error && billsQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{billsQ.error.message}</span>
          <button className="chip" onClick={() => billsQ.refetch()}>{t.common.retry}</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {billsQ.isPending && <Loading><SkelHero /><SkelCards n={2} head={false} /></Loading>}
          {v && v.bills.length === 0 && (
            <div className="empty">
              <p>{t.bills.empty}</p>
              <button onClick={() => setSheet({ add: true })}>{t.bills.addBill}</button>
            </div>
          )}

          {v && v.bills.length > 0 && (
            <section style={{ padding: "12px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.bills.dueBefore(shortDate(v.next_payday))}</h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>Rp</span>
                <span style={{ fontSize: "clamp(40px, 13vw, 56px)", fontWeight: 800 }}>{num(v.due_before_payday)}</span>
              </div>
              <Runway items={runway} today={v.today} payday={v.next_payday} />
              <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                {unpaidCount === 0
                  ? t.bills.allClear
                  : t.bills.unpaid(unpaidCount)}
              </p>
              <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                <Link className="link-btn" href="/settings#calendar" style={{ fontSize: 14 }}>{t.bills.toCalendar}</Link>
              </p>
            </section>
          )}

          {open.length > 0 && (
            <section style={{ marginTop: 10 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{t.bills.running}</h2>
                <span className="tn">sisa pokok {num(open.reduce((s, i) => s + i.principal_left, 0))}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "2px 14px 0" }}>
                {open.map((i) => (
                  <div key={i.id} className="loan-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span className="line-name">{i.title}</span>
                      <span className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>{t.bills.paidOff(`${monthShort(parseDate(i.last_due).getMonth())} ${parseDate(i.last_due).getFullYear()}`)}</span>
                    </div>
                    <div className="pips" role="img" aria-label={t.bills.pipsAria(i.paid_count, i.total_count, !!i.origin_txn_id)}>
                      {Array.from({ length: i.total_count }, (_, n) => <span key={n} data-paid={n < i.paid_count} />)}
                    </div>
                    <div className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>
                      {i.origin_txn_id
                        ? t.bills.cardLine(i.paid_count, i.total_count, num(i.principal_left), num(i.installment_amount))
                        : t.bills.loanLine(i.paid_count, i.total_count, num(i.principal_left), num(i.installment_amount))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
        <div className="desk-main">
          {billsQ.isPending && <Loading><SkelCards n={5} /></Loading>}
          {v && groups.map((g) => (
            <section key={g.key} style={{ marginTop: 10 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{g.label}</h2>
                <span className="tn">{num(g.items.filter((o) => o.status === "due" || o.status === "overdue").reduce((s, o) => s + o.amount, 0))}</span>
              </div>
              <ul className="bill-list">
                {g.items.map((o) => (
                  <li key={`${o.bill_id}-${o.due_date}`}>
                    <BillRow o={o} today={v.today} onOpen={() => setSheet({ pay: o })} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {v && v.bills.length > 0 && (
            <section style={{ marginTop: 10 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{t.bills.all}</h2>
              </div>
              <ul className="bill-list">
                {v.bills.map((b) => (
                  <li key={b.id}>
                    <button className="rule-row" onClick={() => setSheet({ edit: b })}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="line-name" style={{ display: "block" }}>{b.name}</span>
                        <span className="line-sub">{[t.bills.kindSub[b.kind], ruleText(b)].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="tn line-left">{b.amount ? num(b.amount) : t.bills.followsSpending}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

        </div>
      </div>

      {sheet && "add" in sheet && v && (
        <AddBillSheet accounts={accounts} categories={categories} today={v.today} onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {sheet && "pay" in sheet && v && (
        <PaySheet occ={sheet.pay} bill={billById.get(sheet.pay.bill_id)} accounts={accounts} today={v.today}
          onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {sheet && "edit" in sheet && <EditBillSheet bill={sheet.edit} onClose={() => setSheet(null)} onSaved={saved} />}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}

/** Today on the left, payday on the right, each bill pinned where it falls. */
function Runway({ items, today, payday }: { items: Occurrence[]; today: string; payday: string }) {
  const t = useT();
  return (
    <div className="runway" role="img" aria-label={t.bills.runwayAria(shortDate(payday))}>
      <div className="runway-track">
        {items.map((o) => (
          <span key={`${o.bill_id}-${o.due_date}`} className="runway-pin" data-status={o.status}
            style={{ left: `${(runwayPos(o.due_date, today, payday) * 100).toFixed(1)}%` }} title={`${o.name}, ${shortDate(o.due_date)}`} />
        ))}
      </div>
      <div className="runway-ends">
        <span>{t.bills.today}</span>
        <span>{t.bills.payday(shortDate(payday))}</span>
      </div>
    </div>
  );
}

function BillRow({ o, today, onOpen }: { o: Occurrence; today: string; onOpen: () => void }) {
  const t = useT();
  const d = parseDate(o.due_date);
  const done = o.status === "paid" || o.status === "skipped";
  const sub = done
    ? o.status === "paid" ? t.bills.paidOn(o.paid_on ? shortDate(o.paid_on) : "") : t.bills.skipped
    : [o.installment_no ? t.bills.nthOf(o.installment_no, o.installment_of ?? 0) : null,
      o.estimate ? t.bills.notPrinted : null, dueText(o, today)].filter(Boolean).join(", ");
  return (
    <button className="bill-row" data-status={o.status} onClick={onOpen}>
      <span className="bill-date" aria-hidden="true">
        <span className="disp tn">{d.getDate()}</span>
        <span>{monthShort(d.getMonth())}</span>
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="line-name" style={{ display: "block" }}>{o.name}</span>
        <span className="line-sub" data-status={o.status}>{sub}</span>
      </span>
      <span className="tn line-left">{o.estimate ? "±" : ""}{num(done ? o.paid_amount || o.amount : o.amount)}</span>
    </button>
  );
}
