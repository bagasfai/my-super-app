"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Account, AccountKind } from "@/lib/types";
import { daysBetween, num, shortDate, toISODate } from "@/lib/format";
import { refreshAfterMoneyChange, useAccounts } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { Glyph, Sliders } from "@/components/Icons";
import { AccountSheet, AddAccountSheet, TransferSheet } from "@/components/WalletSheets";
import { Sheet } from "@/components/Sheet";
import { Loading, SkelHero, SkelRows } from "@/components/Skeleton";
import { tr, useT } from "@/lib/i18n";

type Group = { key: "cash" | "bank" | "ewallet" | "savings" | "debt"; kinds: AccountKind[]; color: string; icon: string; empty?: boolean };

const groups: Group[] = [
  { key: "cash", kinds: ["cash"], color: "sky", icon: "cash" },
  { key: "bank", kinds: ["bank"], color: "pandan", icon: "bank" },
  { key: "ewallet", kinds: ["ewallet"], color: "rose", icon: "ewallet" },
  { key: "savings", kinds: ["savings", "investment"], color: "ube", icon: "savings", empty: true },
  { key: "debt", kinds: ["credit_card", "paylater", "loan"], color: "gula", icon: "card" },
];

function lastUsed(a: Account, today: string) {
  const t = tr().wallet;
  if (a.available_limit != null) return t.limitLeft(num(a.available_limit));
  if (!a.last_used) return t.neverUsed;
  const ago = daysBetween(a.last_used, today);
  if (ago === 0) return t.usedToday;
  if (ago === 1) return t.usedYesterday;
  return t.usedOn(shortDate(a.last_used));
}

export default function WalletPage() {
  const t = useT();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<null | "add" | "transfer" | "pick" | Account>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { data, error } = useAccounts();
  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    refreshAfterMoneyChange(qc);
  }, [qc]);

  const today = data ? toISODate(new Date()) : "";
  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);
  const tot = data?.totals;
  const money = accounts.filter((a) => !a.is_liability && a.balance > 0);
  const debts = accounts.filter((a) => a.is_liability && a.balance < 0);
  const sum = (xs: typeof accounts) => xs.reduce((n, a) => n + Math.abs(a.balance), 0);
  const scale = Math.max(sum(money), sum(debts), 1);
  const colorOf = (a: Account) => groups.find((g) => g.kinds.includes(a.kind))?.color ?? "ube";

  return (
    <main className="screen no-fab">
      <header className="topbar">
        <div className="topbar-date" />
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">{t.wallet.title}</h1>

      {error && error.status !== 401 && <div className="banner-error" role="alert">{error.message}</div>}

      <div className="desk">
        <div className="desk-aside">
          {!data && !error && <Loading><SkelHero /></Loading>}
          {tot && (
            <section style={{ padding: "14px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.wallet.totalIn(accounts.filter((a) => !a.is_liability).length)}</h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>{tot.money < 0 ? "−" : ""}Rp</span>
                <span style={{ fontSize: "clamp(40px, 13vw, 56px)", fontWeight: 800 }}>{num(tot.money)}</span>
              </div>
              {(tot.money > 0 || tot.debt > 0) && (
                <div style={{ marginTop: 18, display: "grid", gridTemplateColumns: "46px 1fr", alignItems: "center", rowGap: 8, columnGap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{t.wallet.money}</span>
                  <div style={{ display: "flex", gap: 2, height: 22 }} role="img" aria-label={t.wallet.moneyAria(num(tot.money), money.length)}>
                    {money.map((a, i) => (
                      <div key={a.id} className="seg" style={{ width: `${((a.balance / scale) * 100).toFixed(2)}%`, background: `var(--${colorOf(a)})`, animationDelay: `${i * 0.05}s` }} />
                    ))}
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{t.wallet.debt}</span>
                  <div style={{ display: "flex", gap: 2, height: 22 }} role="img" aria-label={t.wallet.debtAria(num(tot.debt), debts.length)}>
                    {debts.map((a, i) => (
                      <div key={a.id} className="seg" style={{ width: `${((-a.balance / scale) * 100).toFixed(2)}%`, background: `repeating-linear-gradient(135deg, var(--gula) 0 6px, var(--glass) 6px 9px)`, animationDelay: `${0.4 + i * 0.08}s` }} />
                    ))}
                  </div>
                </div>
              )}
              <p className="tn" style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                {t.wallet.debtLine} <strong style={{ color: "var(--out-ink)" }}>{num(tot.debt)}</strong>{t.wallet.netWorth}{" "}
                <strong style={{ color: tot.net_worth < 0 ? "var(--out-ink)" : "var(--in-ink)" }}>{tot.net_worth < 0 ? "−" : ""}{num(tot.net_worth)}</strong>.
              </p>
            </section>
          )}

          {accounts.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: "14px 20px 0" }}>
              <button className="pill-btn" onClick={() => setSheet("transfer")} disabled={accounts.length < 2}><Glyph name="transfer" />{t.wallet.transfer}</button>
              <button className="pill-btn" onClick={() => setSheet("pick")}><Sliders />{t.wallet.adjust}</button>
            </div>
          )}

        </div>
        <div className="desk-main">
          {!data && !error && <Loading><SkelRows n={3} /><SkelRows n={2} /></Loading>}
          {data && accounts.length === 0 && (
            <div className="empty">
              <p>{t.wallet.empty}</p>
              <button onClick={() => setSheet("add")}>{t.wallet.addAccount}</button>
            </div>
          )}

          {data && accounts.length > 0 && groups.map((g) => {
            const items = accounts.filter((a) => g.kinds.includes(a.kind));
            if (items.length === 0 && !g.empty) return null;
            const total = items.reduce((s, a) => s + a.balance, 0);
            const isDebtGroup = g.key === "debt";
            return (
              <section key={g.key}>
                <div className="stick-head" style={{ paddingTop: 20 }}>
                  <h2 className="disp">{t.wallet.groups[g.key]}</h2>
                  <span className="tn" style={{ color: isDebtGroup ? "var(--out-ink)" : undefined }}>{total < 0 ? "−" : ""}{num(total)}</span>
                </div>
                {items.length === 0 && (
                  <div className="empty" style={{ marginTop: 4 }}>
                    <p>{t.wallet.savingsEmpty}</p>
                    <button onClick={() => setSheet("add")}>{t.common.add}</button>
                  </div>
                )}
                {items.map((a) => (
                  <button key={a.id} className="row" onClick={() => setSheet(a)}>
                    <div className="row-badge" style={{ background: `var(--${g.color})` }}><Glyph name={a.kind === "loan" ? "loan" : g.icon} /></div>
                    <div className="row-body" style={{ padding: "12px 0" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row-title">{a.name}</div>
                        <div className="row-sub tn">{lastUsed(a, today)}</div>
                      </div>
                      <div className="row-amt tn" style={{ color: a.balance < 0 ? "var(--out-ink)" : "var(--ink)" }}>{a.balance < 0 ? "−" : ""}{num(a.balance)}</div>
                    </div>
                  </button>
                ))}
              </section>
            );
          })}

          {accounts.length > 0 && (
            <div style={{ padding: "22px 20px 0", textAlign: "center" }}>
              <button className="ghost-btn" onClick={() => setSheet("add")}>{t.wallet.addAccount}</button>
            </div>
          )}

        </div>
      </div>

      {sheet === "add" && <AddAccountSheet onClose={() => setSheet(null)} onSaved={saved} />}
      {sheet === "transfer" && <TransferSheet accounts={accounts} onClose={() => setSheet(null)} onSaved={saved} />}
      {sheet === "pick" && (
        <PickAccount accounts={accounts} onPick={(a) => setSheet(a)} onClose={() => setSheet(null)} />
      )}
      {sheet && typeof sheet === "object" && <AccountSheet account={sheet} onClose={() => setSheet(null)} onSaved={saved} />}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}


function PickAccount({ accounts, onPick, onClose }: { accounts: Account[]; onPick: (a: Account) => void; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet title={t.wallet.whichAccount} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {accounts.map((a, i) => (
          <button key={a.id} onClick={() => onPick(a)}
            style={{ minHeight: 48, border: 0, borderTop: i ? "1px solid var(--hair)" : 0, background: "transparent", display: "flex", alignItems: "center", gap: 10, padding: "0 4px", textAlign: "left" }}>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{a.name}</span>
            <span className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>{a.balance < 0 ? "−" : ""}{num(a.balance)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
