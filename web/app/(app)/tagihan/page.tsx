"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import type { Bill, Occurrence } from "@/lib/types";
import { MONTHS, longToday, num, parseDate, shortDate } from "@/lib/format";
import { dueText, groupOccurrences, ruleText, runwayPos } from "@/lib/bills";
import { refreshAfterMoneyChange, useAccounts, useBills, useCategories } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { AddBillSheet, EditBillSheet, PaySheet } from "@/components/BillSheets";

type SheetState = null | { add: true } | { pay: Occurrence } | { edit: Bill };

const KIND_SUB: Record<Bill["kind"], string> = { fixed: "", card_statement: "Kartu kredit", installment: "Cicilan" };

export default function TagihanPage() {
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
          <button className="link-btn" style={{ height: 44, padding: "0 10px", fontSize: 14 }} onClick={() => setSheet({ add: true })}>Tambah</button>
        )}
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">Tagihan</h1>

      {billsQ.error && billsQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{billsQ.error.message}</span>
          <button className="chip" onClick={() => billsQ.refetch()}>Coba lagi</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {v && v.bills.length === 0 && (
            <div className="empty">
              <p>Belum ada tagihan. Catat kost, internet, kartu kredit, atau cicilan, supaya uangnya disisihkan sebelum gajian.</p>
              <button onClick={() => setSheet({ add: true })}>Tambah tagihan</button>
            </div>
          )}

          {v && v.bills.length > 0 && (
            <section style={{ padding: "12px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Masih harus dibayar sebelum gajian {shortDate(v.next_payday)}</h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>Rp</span>
                <span style={{ fontSize: "clamp(40px, 13vw, 56px)", fontWeight: 800 }}>{num(v.due_before_payday)}</span>
              </div>
              <Runway items={runway} today={v.today} payday={v.next_payday} />
              <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                {unpaidCount === 0
                  ? "Semua tagihan sebelum gajian sudah beres."
                  : `${unpaidCount} tagihan belum dibayar. Uangnya sudah disisihkan dari Aman dipakai hari ini.`}
              </p>
              <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                <Link className="link-btn" href="/atur#kalender" style={{ fontSize: 14 }}>Masukkan ke Google Calendar atau iPhone</Link>
              </p>
            </section>
          )}

          {open.length > 0 && (
            <section style={{ marginTop: 10 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">Cicilan berjalan</h2>
                <span className="tn">sisa pokok {num(open.reduce((s, i) => s + i.principal_left, 0))}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "2px 14px 0" }}>
                {open.map((i) => (
                  <div key={i.id} className="loan-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span className="line-name">{i.title}</span>
                      <span className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>lunas {MONTHS[parseDate(i.last_due).getMonth()]} {parseDate(i.last_due).getFullYear()}</span>
                    </div>
                    <div className="pips" role="img" aria-label={`${i.paid_count} dari ${i.total_count} cicilan ${i.origin_txn_id ? "masuk tagihan kartu" : "lunas"}`}>
                      {Array.from({ length: i.total_count }, (_, n) => <span key={n} data-paid={n < i.paid_count} />)}
                    </div>
                    <div className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>
                      {i.origin_txn_id
                        ? `Cicilan kartu, ${i.paid_count} dari ${i.total_count} sudah masuk tagihan, sisa ${num(i.principal_left)}, ${num(i.installment_amount)} per bulan`
                        : `${i.paid_count} dari ${i.total_count} lunas, sisa pokok ${num(i.principal_left)}, ${num(i.installment_amount)} per bulan`}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
        <div className="desk-main">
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
                <h2 className="disp">Semua tagihan</h2>
              </div>
              <ul className="bill-list">
                {v.bills.map((b) => (
                  <li key={b.id}>
                    <button className="rule-row" onClick={() => setSheet({ edit: b })}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="line-name" style={{ display: "block" }}>{b.name}</span>
                        <span className="line-sub">{[KIND_SUB[b.kind], ruleText(b)].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="tn line-left">{b.amount ? num(b.amount) : "ikut belanja"}</span>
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
  return (
    <div className="runway" role="img" aria-label={`Tagihan dari hari ini sampai gajian ${shortDate(payday)}`}>
      <div className="runway-track">
        {items.map((o) => (
          <span key={`${o.bill_id}-${o.due_date}`} className="runway-pin" data-status={o.status}
            style={{ left: `${(runwayPos(o.due_date, today, payday) * 100).toFixed(1)}%` }} title={`${o.name}, ${shortDate(o.due_date)}`} />
        ))}
      </div>
      <div className="runway-ends">
        <span>Hari ini</span>
        <span>Gajian {shortDate(payday)}</span>
      </div>
    </div>
  );
}

function BillRow({ o, today, onOpen }: { o: Occurrence; today: string; onOpen: () => void }) {
  const d = parseDate(o.due_date);
  const done = o.status === "paid" || o.status === "skipped";
  const sub = done
    ? o.status === "paid" ? `Lunas ${o.paid_on ? shortDate(o.paid_on) : ""}` : "Dilewati"
    : [o.installment_no ? `Cicilan ${o.installment_no} dari ${o.installment_of}` : null,
      o.estimate ? "Belum dicetak" : null, dueText(o, today)].filter(Boolean).join(", ");
  return (
    <button className="bill-row" data-status={o.status} onClick={onOpen}>
      <span className="bill-date" aria-hidden="true">
        <span className="disp tn">{d.getDate()}</span>
        <span>{MONTHS[d.getMonth()]}</span>
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="line-name" style={{ display: "block" }}>{o.name}</span>
        <span className="line-sub" data-status={o.status}>{sub}</span>
      </span>
      <span className="tn line-left">{o.estimate ? "±" : ""}{num(done ? o.paid_amount || o.amount : o.amount)}</span>
    </button>
  );
}
