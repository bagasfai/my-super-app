"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Account, Bill, Category, Occurrence } from "@/lib/types";
import { MONTHS_FULL, num, shortDate } from "@/lib/format";
import { leafCategories } from "@/lib/categories";
import { Sheet } from "./Sheet";

const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
const toInt = (v: string) => parseInt(v || "0", 10);

type Kind = "fixed" | "card_statement" | "installment";
const KINDS: { kind: Kind; label: string; hint: string }[] = [
  { kind: "fixed", label: "Tetap", hint: "Nominal sama tiap kali: kost, internet, langganan, pulsa." },
  { kind: "card_statement", label: "Kartu kredit", hint: "Nominalnya ikut belanja di kartu sejak cetak tagihan lalu." },
  { kind: "installment", label: "Cicilan", hint: "Pinjaman atau paylater dengan jumlah cicilan tetap." },
];

function MoneyField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field-label">{label}
      <input className="field tn" inputMode="numeric" value={value ? num(toInt(value)) : ""} placeholder="0"
        onChange={(e) => onChange(digitsOnly(e.target.value))} />
    </label>
  );
}

function DayField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field-label">{label}
      <input className="field tn" inputMode="numeric" value={value} placeholder="1–31"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))} />
    </label>
  );
}

function AccountSelect({ label, value, onChange, accounts }: {
  label: string; value: string; onChange: (v: string) => void; accounts: Account[];
}) {
  return (
    <label className="field-label">{label}
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pilih akun</option>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>
  );
}

const payable = (accounts: Account[]) => accounts.filter((a) => !a.archived && !a.is_liability);

/** New bill. Fixed and card bills go to /bills; an instalment creates its loan plan and its bill together. */
export function AddBillSheet({ accounts, categories, today, onClose, onSaved }: {
  accounts: Account[];
  categories: Category[];
  today: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [kind, setKind] = useState<Kind>("fixed");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [yearly, setYearly] = useState(false);
  const [dueDay, setDueDay] = useState("");
  const [dueMonth, setDueMonth] = useState(String(new Date().getMonth() + 1));
  const [payFrom, setPayFrom] = useState(payable(accounts)[0]?.id ?? "");
  const [category, setCategory] = useState("");
  const [card, setCard] = useState("");
  const [statementDay, setStatementDay] = useState("");
  const [loan, setLoan] = useState("");
  const [principal, setPrincipal] = useState("");
  const [total, setTotal] = useState("");
  const [paid, setPaid] = useState("0");
  const [nextDue, setNextDue] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cards = accounts.filter((a) => !a.archived && (a.kind === "credit_card" || a.kind === "paylater"));
  const debts = accounts.filter((a) => !a.archived && a.is_liability);
  const expense = leafCategories(categories, "expense");
  const pickCard = (id: string) => {
    setCard(id);
    const c = cards.find((x) => x.id === id);
    if (c) {
      if (!name) setName(`Tagihan ${c.name}`);
      if (c.statement_day) setStatementDay(String(c.statement_day));
      if (c.due_day) setDueDay(String(c.due_day));
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (kind === "installment") {
        await api("/finance/installments", {
          method: "POST",
          body: {
            account_id: loan, title: name, principal: toInt(principal), installment_amount: toInt(amount),
            total_count: toInt(total), paid_count: toInt(paid), next_due_date: nextDue, pay_from_account_id: payFrom || null,
          },
        });
      } else {
        await api("/finance/bills", {
          method: "POST",
          body: {
            name, kind, amount: kind === "fixed" ? toInt(amount) : null,
            frequency: kind === "fixed" && yearly ? "yearly" : "monthly", due_day: toInt(dueDay),
            due_month: yearly ? toInt(dueMonth) : null, pay_from_account_id: payFrom || null,
            category_id: category || null, card_account_id: kind === "card_statement" ? card || null : null,
            statement_day: kind === "card_statement" && statementDay ? toInt(statementDay) : null,
          },
        });
      }
      onSaved(`${name.trim()} ditambahkan`);
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };

  const perInstalment = toInt(principal) && toInt(total) ? Math.floor(toInt(principal) / toInt(total)) : 0;

  return (
    <Sheet title="Tambah tagihan" onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div role="radiogroup" aria-label="Jenis tagihan" className="kind-tabs">
          {KINDS.map((k) => (
            <button key={k.kind} type="button" role="radio" aria-checked={kind === k.kind} onClick={() => setKind(k.kind)}>{k.label}</button>
          ))}
        </div>
        <p style={{ margin: "-4px 2px 0", fontSize: 13, color: "var(--muted)" }}>{KINDS.find((k) => k.kind === kind)!.hint}</p>

        {kind === "card_statement" && (
          cards.length === 0
            ? <p className="field-error">Belum ada akun kartu kredit atau paylater. Tambah dulu di Wallet.</p>
            : <AccountSelect label="Kartu" value={card} onChange={pickCard} accounts={cards} />
        )}
        {kind === "installment" && (
          debts.length === 0
            ? <p className="field-error">Belum ada akun utang. Tambah akun pinjaman atau paylater di Wallet, saldo awalnya minus sisa pokok.</p>
            : <AccountSelect label="Akun utangnya" value={loan} onChange={setLoan} accounts={debts} />
        )}

        <label className="field-label">Nama
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required
            placeholder={kind === "installment" ? "ShopeePinjam, cicilan HP…" : kind === "card_statement" ? "Tagihan Mandiri" : "Kost, Internet, Netflix…"} />
        </label>

        {kind === "fixed" && (
          <>
            <MoneyField label="Nominal (Rp)" value={amount} onChange={setAmount} />
            <div className="kind-tabs" role="radiogroup" aria-label="Seberapa sering">
              <button type="button" role="radio" aria-checked={!yearly} onClick={() => setYearly(false)}>Tiap bulan</button>
              <button type="button" role="radio" aria-checked={yearly} onClick={() => setYearly(true)}>Tiap tahun</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: yearly ? "1fr 1.4fr" : "1fr", gap: 10 }}>
              <DayField label="Jatuh tempo tanggal" value={dueDay} onChange={setDueDay} />
              {yearly && (
                <label className="field-label">Bulan
                  <select className="field" value={dueMonth} onChange={(e) => setDueMonth(e.target.value)}>
                    {MONTHS_FULL.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </label>
              )}
            </div>
            <label className="field-label">Kategori
              <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Tanpa kategori</option>
                {expense.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </>
        )}

        {kind === "card_statement" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <DayField label="Cetak tagihan tgl" value={statementDay} onChange={setStatementDay} />
            <DayField label="Jatuh tempo tgl" value={dueDay} onChange={setDueDay} />
          </div>
        )}

        {kind === "installment" && (
          <>
            <MoneyField label="Pokok pinjaman (Rp)" value={principal} onChange={setPrincipal} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label className="field-label">Jumlah cicilan
                <input className="field tn" inputMode="numeric" value={total} placeholder="6"
                  onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              </label>
              <label className="field-label">Sudah dibayar
                <input className="field tn" inputMode="numeric" value={paid}
                  onChange={(e) => setPaid(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              </label>
            </div>
            <MoneyField label="Cicilan per bulan (Rp)" value={amount} onChange={setAmount} />
            {perInstalment > 0 && toInt(amount) > perInstalment && (
              <p className="tn" style={{ margin: "-6px 2px 0", fontSize: 13, color: "var(--muted)" }}>
                Tiap bayar: pokok {num(perInstalment)}, bunga {num(toInt(amount) - perInstalment)}. Bunganya dicatat sebagai pengeluaran.
              </p>
            )}
            <label className="field-label">Cicilan berikutnya jatuh tempo
              <input className="field tn" type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
            </label>
          </>
        )}

        <AccountSelect label="Biasanya dibayar dari" value={payFrom} onChange={setPayFrom} accounts={payable(accounts)} />

        {error && <div className="field-error" role="alert">{error}</div>}
        <button className="primary-btn" type="submit" disabled={busy || !name.trim()}>{busy ? "Menyimpan" : "Tambah tagihan"}</button>
      </form>
    </Sheet>
  );
}

/** Pay, skip or undo one due date. */
export function PaySheet({ occ, bill, accounts, today, onClose, onSaved }: {
  occ: Occurrence;
  bill?: Bill;
  accounts: Account[];
  today: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const from = payable(accounts);
  const [amount, setAmount] = useState(String(occ.amount || ""));
  const [account, setAccount] = useState(occ.account_id ?? from[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = occ.status === "paid" || occ.status === "skipped";

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onSaved(msg);
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };
  const pay = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => api(`/finance/bills/${occ.bill_id}/pay`, {
      method: "POST", body: { due_date: occ.due_date, account_id: account, amount: toInt(amount), txn_date: date },
    }), `${occ.name} lunas`);
  };
  const skip = () => run(() => api(`/finance/bills/${occ.bill_id}/skip`, { method: "POST", body: { due_date: occ.due_date } }),
    `${occ.name} ${shortDate(occ.due_date)} dilewati`);
  const undo = () => run(() => api(`/finance/bills/${occ.bill_id}/payments/${occ.due_date}`, { method: "DELETE" }),
    occ.status === "paid" ? `Pembayaran ${occ.name} dibatalkan` : `${occ.name} ${shortDate(occ.due_date)} dibuka lagi`);

  const what = occ.kind === "card_statement"
    ? "Dicatat sebagai transfer ke kartu, jadi tidak dihitung dua kali dengan belanja di kartu."
    : occ.kind === "installment"
      ? "Pokoknya dicatat sebagai transfer ke akun pinjaman, sisanya sebagai pengeluaran bunga."
      : "Dicatat sebagai pengeluaran dan tidak mengurangi jatah harian, karena sudah dikunci sejak awal.";

  return (
    <Sheet title={occ.name} onClose={onClose}
      badge={<span className="tn" style={{ fontSize: 13, color: "var(--muted)", marginRight: "auto", marginLeft: 8 }}>{shortDate(occ.due_date)}</span>}>
      {done ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
            {occ.status === "paid"
              ? <>Lunas {occ.paid_on && shortDate(occ.paid_on)}, <span className="tn">Rp{num(occ.paid_amount)}</span>. Membatalkan juga menghapus transaksinya.</>
              : <>Tagihan tanggal ini ditandai tidak perlu dibayar.</>}
          </p>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" onClick={undo} disabled={busy}>{occ.status === "paid" ? "Batalkan pembayaran" : "Buka lagi"}</button>
        </div>
      ) : (
        <form onSubmit={pay} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {occ.installment_no && (
            <p className="tn" style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>Cicilan ke-{occ.installment_no} dari {occ.installment_of}</p>
          )}
          {occ.estimate && (
            <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>Tagihan kartu ini belum dicetak, nominalnya masih bisa bertambah.</p>
          )}
          <MoneyField label="Dibayar (Rp)" value={amount} onChange={setAmount} />
          <AccountSelect label="Dari akun" value={account} onChange={setAccount} accounts={from} />
          <label className="field-label">Tanggal bayar
            <input className="field tn" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
          </label>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>{what}</p>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" type="submit" disabled={busy || !account || !toInt(amount)}>{busy ? "Menyimpan" : `Bayar Rp${num(toInt(amount))}`}</button>
          {bill?.kind !== "installment" && (
            <button type="button" className="link-btn" style={{ alignSelf: "center" }} onClick={skip} disabled={busy}>Lewati bulan ini</button>
          )}
        </form>
      )}
    </Sheet>
  );
}

/** Change a bill's name, amount or due day, or stop it. */
export function EditBillSheet({ bill, onClose, onSaved }: { bill: Bill; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(bill.name);
  const [amount, setAmount] = useState(String(bill.amount ?? ""));
  const [dueDay, setDueDay] = useState(String(bill.due_day));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const send = async (body: object, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/finance/bills/${bill.id}`, { method: "PATCH", body });
      onSaved(msg);
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    send({ name, amount: bill.kind === "card_statement" ? null : toInt(amount), due_day: toInt(dueDay) }, `${name.trim()} disimpan`);
  };

  return (
    <Sheet title={bill.name} onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">Nama
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        </label>
        {bill.kind !== "card_statement" && <MoneyField label="Nominal (Rp)" value={amount} onChange={setAmount} />}
        <DayField label="Jatuh tempo tanggal" value={dueDay} onChange={setDueDay} />
        {error && <div className="field-error" role="alert">{error}</div>}
        <button className="primary-btn" type="submit" disabled={busy || !name.trim()}>{busy ? "Menyimpan" : "Simpan"}</button>
        {confirm ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>Hentikan {bill.name}? Pembayaran lama tetap tercatat.</span>
            <button type="button" className="chip" onClick={() => setConfirm(false)}>Batal</button>
            <button type="button" className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }}
              onClick={() => send({ archived: true }, `${bill.name} dihentikan`)} disabled={busy}>Hentikan</button>
          </div>
        ) : (
          <button type="button" className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirm(true)}>Hentikan tagihan</button>
        )}
      </form>
    </Sheet>
  );
}

