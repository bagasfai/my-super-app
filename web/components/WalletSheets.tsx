"use client";

import { useState } from "react";
import { api, ApiError, newKey } from "@/lib/api";
import type { Account, AccountKind } from "@/lib/types";
import { num } from "@/lib/format";
import { Sheet } from "./Sheet";
import { AmountDisplay, Keypad } from "./Keypad";
import { accountSub } from "@/lib/categories";

const kinds: { kind: AccountKind; label: string }[] = [
  { kind: "cash", label: "Tunai" },
  { kind: "bank", label: "Bank" },
  { kind: "ewallet", label: "E-wallet" },
  { kind: "savings", label: "Tabungan" },
  { kind: "investment", label: "Investasi" },
  { kind: "credit_card", label: "Kartu kredit" },
  { kind: "paylater", label: "Paylater" },
  { kind: "loan", label: "Pinjaman" },
];

const isDebt = (k: AccountKind) => k === "credit_card" || k === "paylater" || k === "loan";
const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);

export function AddAccountSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AccountKind>("ewallet");
  const [balance, setBalance] = useState("");
  const [limit, setLimit] = useState("");
  const [statementDay, setStatementDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const debt = isDebt(kind);
  const hasLimit = kind === "credit_card" || kind === "paylater";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const amount = parseInt(balance || "0", 10);
    try {
      await api("/finance/accounts", {
        method: "POST",
        body: {
          name, kind,
          opening_balance: debt ? -amount : amount,
          credit_limit: hasLimit && limit ? parseInt(limit, 10) : null,
          statement_day: kind === "credit_card" && statementDay ? parseInt(statementDay, 10) : null,
        },
      });
      onSaved(`Akun ${name.trim()} ditambahkan`);
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Tambah akun" onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label className="field-label">Nama akun
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="GoPay, BCA, Tunai…" required maxLength={40} />
        </label>
        <div className="field-label" role="group" aria-label="Jenis akun">Jenis
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {kinds.map((k) => (
              <button type="button" key={k.kind} className="chip" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}
                style={{ background: kind === k.kind ? (isDebt(k.kind) ? "var(--gula)" : "var(--pandan)") : "var(--field)", color: kind === k.kind ? "var(--on-pastel)" : undefined }}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <label className="field-label">{debt ? "Utang saat ini (Rp)" : "Saldo saat ini (Rp)"}
          <input className="field tn" inputMode="numeric" value={balance ? num(parseInt(balance, 10)) : ""} onChange={(e) => setBalance(digitsOnly(e.target.value))} placeholder="0" />
        </label>
        {hasLimit && (
          <label className="field-label">Limit (Rp)
            <input className="field tn" inputMode="numeric" value={limit ? num(parseInt(limit, 10)) : ""} onChange={(e) => setLimit(digitsOnly(e.target.value))} placeholder="0" />
          </label>
        )}
        {kind === "credit_card" && (
          <label className="field-label">Tanggal cetak tagihan
            <input className="field tn" inputMode="numeric" value={statementDay} onChange={(e) => setStatementDay(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="14" />
          </label>
        )}
        {error && <div className="field-error" role="alert">{error}</div>}
        <button className="primary-btn" type="submit" disabled={busy || !name.trim()}>{busy ? "Menyimpan" : "Tambah akun"}</button>
      </form>
    </Sheet>
  );
}

function AccountPicker({ label, accounts, value, onPick, exclude }: {
  label: string; accounts: Account[]; value: string | null; onPick: (id: string) => void; exclude?: string | null;
}) {
  return (
    <div className="field-label" role="group" aria-label={label}>{label}
      <div className="scroll" style={{ display: "flex", gap: 6, overflowX: "auto" }}>
        {accounts.filter((a) => a.id !== exclude).map((a) => (
          <button type="button" key={a.id} className="chip" aria-pressed={value === a.id} onClick={() => onPick(a.id)}
            style={{ background: value === a.id ? "var(--ube)" : "var(--field)", color: value === a.id ? "var(--on-pastel)" : undefined }}>
            {a.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TransferSheet({ accounts, onClose, onSaved }: { accounts: Account[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const active = accounts.filter((a) => !a.archived);
  const [from, setFrom] = useState<string | null>(active.find((a) => a.kind === "bank")?.id ?? active[0]?.id ?? null);
  const [to, setTo] = useState<string | null>(null);
  const [digits, setDigits] = useState("");
  const [fee, setFee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const amount = parseInt(digits || "0", 10);

  const save = async () => {
    if (!from || !to) { setError("Pilih akun asal dan tujuan."); return; }
    setBusy(true);
    setError(null);
    try {
      await api("/finance/transfers", {
        method: "POST", idempotencyKey: key,
        body: { from_account_id: from, to_account_id: to, amount, fee: parseInt(fee || "0", 10) },
      });
      const names = (id: string) => active.find((a) => a.id === id)?.name;
      onSaved(`Transfer ${names(from)} ke ${names(to)} dicatat`);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Transfer" onClose={onClose}>
      <AccountPicker label="Dari" accounts={active} value={from} onPick={(id) => { setFrom(id); if (id === to) setTo(null); }} />
      <AccountPicker label="Ke" accounts={active} value={to} onPick={setTo} exclude={from} />
      <AmountDisplay digits={digits} label="Nominal transfer" />
      <label className="field-label">Biaya admin (opsional)
        <input className="field tn" inputMode="numeric" value={fee ? num(parseInt(fee, 10)) : ""} onChange={(e) => setFee(digitsOnly(e.target.value))} placeholder="0" />
      </label>
      {error && <div className="field-error" role="alert">{error}</div>}
      <Keypad value={digits} onChange={setDigits} onSave={save} canSave={amount > 0 && !!from && !!to} saving={busy} />
    </Sheet>
  );
}

export function AccountSheet({ account, onClose, onSaved }: { account: Account; onClose: () => void; onSaved: (msg: string) => void }) {
  const debt = account.is_liability;
  const current = debt ? -account.balance : account.balance;
  const [digits, setDigits] = useState(String(Math.max(current, 0)));
  const [name, setName] = useState(account.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const target = parseInt(digits || "0", 10);
  const diff = target - current;

  const saveBalance = async () => {
    setBusy(true);
    setError(null);
    try {
      if (name.trim() && name.trim() !== account.name) {
        await api(`/finance/accounts/${account.id}`, { method: "PATCH", body: { name: name.trim() } });
      }
      if (diff !== 0) {
        await api(`/finance/accounts/${account.id}/balance`, { method: "POST", body: { balance: debt ? -target : target } });
      }
      onSaved(diff !== 0 ? `Saldo ${name.trim()} jadi Rp${num(target)}` : "Perubahan disimpan");
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const archive = async () => {
    setBusy(true);
    try {
      await api(`/finance/accounts/${account.id}`, { method: "PATCH", body: { archived: true } });
      onSaved(`${account.name} diarsip`);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={account.name} onClose={onClose}>
      <label className="field-label">Nama akun
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </label>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>
          {debt ? "Utang sebenarnya sekarang" : "Saldo sebenarnya sekarang"}
          {account.available_limit != null && `, ${accountSub(account)}`}
        </div>
        <AmountDisplay digits={digits} label={debt ? "Utang" : "Saldo"} />
        <div className="tn" style={{ marginTop: 6, fontSize: 13, color: "var(--muted)", minHeight: 18 }}>
          {diff !== 0 && `Dicatat sebagai koreksi saldo ${diff > 0 ? "+" : "−"}${num(diff)}`}
        </div>
      </div>
      {error && <div className="field-error" role="alert">{error}</div>}
      <Keypad value={digits} onChange={setDigits} onSave={saveBalance} canSave={!busy} saving={busy} />
      <button className="link-btn" style={{ alignSelf: "center", color: "var(--muted)" }} onClick={archive} disabled={busy}>
        Arsipkan akun (riwayatnya tetap ada)
      </button>
    </Sheet>
  );
}
