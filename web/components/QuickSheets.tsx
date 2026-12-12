"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Account, Category, Rule, Template } from "@/lib/types";
import { num } from "@/lib/format";
import { leafCategories } from "@/lib/categories";
import { DAY_LABELS, clock, parseClock } from "@/lib/quick";
import { Sheet } from "./Sheet";

type Kind = "expense" | "income";
const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);

function KindChips({ kind, onChange }: { kind: Kind; onChange: (k: Kind) => void }) {
  return (
    <div style={{ display: "flex", gap: 6 }} role="group" aria-label="Jenis">
      {(["expense", "income"] as Kind[]).map((k) => (
        <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => onChange(k)}
          style={{ background: kind === k ? (k === "expense" ? "var(--rose)" : "var(--pandan)") : "var(--field)" }}>
          {k === "expense" ? "Pengeluaran" : "Pemasukan"}
        </button>
      ))}
    </div>
  );
}

function CategorySelect({ label, value, onChange, categories, kind }: {
  label: string; value: string; onChange: (v: string) => void; categories: Category[]; kind: Kind;
}) {
  return (
    <label className="field-label">{label}
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pilih kategori</option>
        {leafCategories(categories, kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

function AccountSelect({ label, empty, value, onChange, accounts }: {
  label: string; empty: string; value: string; onChange: (v: string) => void; accounts: Account[];
}) {
  return (
    <label className="field-label">{label}
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>
  );
}

/** Add or edit a quick-entry template. */
export function TemplateSheet({ editing, accounts, categories, onClose, onSaved }: {
  editing?: Template;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<Kind>(editing?.kind ?? "expense");
  const [amount, setAmount] = useState(editing?.default_amount ? String(editing.default_amount) : "");
  const [catId, setCatId] = useState(editing?.category_id ?? "");
  const [accId, setAccId] = useState(editing?.account_id ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [timed, setTimed] = useState(editing?.window_start != null);
  const [from, setFrom] = useState(editing?.window_start != null ? clock(editing.window_start) : "11.00");
  const [to, setTo] = useState(editing?.window_end != null ? clock(editing.window_end) : "14.00");
  const [days, setDays] = useState(editing?.weekdays ?? 127);
  const [active, setActive] = useState(editing?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    const ws = timed ? parseClock(from) : null;
    const we = timed ? parseClock(to) : null;
    if (timed && (ws === null || we === null)) {
      setError("Tulis jamnya seperti 11.00");
      return;
    }
    setBusy(true);
    setError(null);
    const body = {
      name, kind, category_id: catId || null, account_id: accId || null,
      default_amount: amount ? parseInt(amount, 10) : null, note: note || null,
      window_start: ws, window_end: we, weekdays: days, active, tag_ids: editing?.tag_ids ?? [],
    };
    try {
      if (editing) {
        await api(`/finance/templates/${editing.id}`, { method: "PATCH", body });
        onSaved(`${name.trim()} disimpan`);
      } else {
        await api("/finance/templates", { method: "POST", body });
        onSaved(`${name.trim()} ditambahkan ke catat cepat`);
      }
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api(`/finance/templates/${editing.id}`, { method: "DELETE" });
      onSaved(`${editing.name} dihapus`);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={editing ? "Ubah catat cepat" : "Tambah catat cepat"} onClose={onClose}>
      <label className="field-label">Nama
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Makan siang, Kopi, Parkir…" />
      </label>
      <KindChips kind={kind} onChange={(k) => { setKind(k); setCatId(""); }} />
      <label className="field-label">Nominal (Rp)
        <input className="field tn" inputMode="numeric" value={amount ? num(parseInt(amount, 10)) : ""} placeholder="Kosongkan kalau tiap kali beda"
          onChange={(e) => setAmount(digitsOnly(e.target.value))} />
      </label>
      <CategorySelect label="Kategori" value={catId} onChange={setCatId} categories={categories} kind={kind} />
      <AccountSelect label="Akun" empty="Akun yang terakhir dipakai" value={accId} onChange={setAccId} accounts={accounts} />
      <label className="field-label">Catatan
        <input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={name || "Opsional"} />
      </label>

      <div className="field-label">Kapan muncul
        <div className="kind-tabs" role="radiogroup" aria-label="Kapan muncul">
          <button type="button" role="radio" aria-checked={!timed} onClick={() => setTimed(false)}>Kapan saja</button>
          <button type="button" role="radio" aria-checked={timed} onClick={() => setTimed(true)}>Jam tertentu</button>
        </div>
      </div>
      {timed && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label className="field-label">Dari jam
            <input className="field tn" inputMode="decimal" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="11.00" />
          </label>
          <label className="field-label">Sampai jam
            <input className="field tn" inputMode="decimal" value={to} onChange={(e) => setTo(e.target.value)} placeholder="14.00" />
          </label>
        </div>
      )}
      <div className="field-label" role="group" aria-label="Hari">Hari
        <div className="day-pick">
          {DAY_LABELS.map((d, i) => (
            <button key={d} type="button" aria-pressed={!!(days & (1 << i))}
              onClick={() => { const next = days ^ (1 << i); if (next) setDays(next); }}>{d}</button>
          ))}
        </div>
      </div>
      {editing && (
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600 }}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={{ width: 20, height: 20 }} />
          Tampilkan di Transaksi
        </label>
      )}

      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" onClick={save} disabled={busy || !name.trim() || !catId}>
        {editing ? "Simpan" : "Tambah catat cepat"}
      </button>
      {editing && (
        confirmDelete ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>Hapus {editing.name}? Transaksi yang sudah dicatat tetap ada.</span>
            <button className="chip" onClick={() => setConfirmDelete(false)}>Batal</button>
            <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>Hapus</button>
          </div>
        ) : (
          <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>Hapus catat cepat</button>
        )
      )}
    </Sheet>
  );
}

/** Add or edit an autofill rule: a word in the note (and optionally an account) picks the category. */
export function RuleSheet({ editing, accounts, categories, onClose, onSaved }: {
  editing?: Rule;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [word, setWord] = useState(editing?.match.note_contains ?? "");
  const [kind, setKind] = useState<Kind>(editing?.match.kind ?? "expense");
  const [accId, setAccId] = useState(editing?.match.account_id ?? "");
  const [catId, setCatId] = useState(editing?.fill.category_id ?? "");
  const [active, setActive] = useState(editing?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    const body = {
      name: word.trim() || "Aturan",
      priority: editing?.priority ?? 0,
      match: { note_contains: word.trim(), kind, ...(accId ? { account_id: accId } : {}) },
      fill: { category_id: catId || undefined, tag_ids: editing?.fill.tag_ids ?? [] },
      active,
    };
    try {
      if (editing) {
        await api(`/finance/rules/${editing.id}`, { method: "PATCH", body });
        onSaved("Aturan disimpan");
      } else {
        await api("/finance/rules", { method: "POST", body });
        onSaved("Aturan ditambahkan");
      }
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api(`/finance/rules/${editing.id}`, { method: "DELETE" });
      onSaved("Aturan dihapus");
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={editing ? "Ubah aturan" : "Tambah aturan"} onClose={onClose}>
      <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.45 }}>
        Waktu mencatat, kalau catatannya berisi kata ini, kategorinya langsung terisi. Kamu tetap bisa menggantinya sebelum menyimpan.
      </p>
      <label className="field-label">Kalau catatan berisi
        <input className="field" value={word} onChange={(e) => setWord(e.target.value)} maxLength={60} placeholder="grab, indomaret, pln…" />
      </label>
      <KindChips kind={kind} onChange={(k) => { setKind(k); setCatId(""); }} />
      <AccountSelect label="Dari akun" empty="Akun apa saja" value={accId} onChange={setAccId} accounts={accounts} />
      <CategorySelect label="Isi kategori" value={catId} onChange={setCatId} categories={categories} kind={kind} />
      {editing && (
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600 }}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={{ width: 20, height: 20 }} />
          Aturan aktif
        </label>
      )}
      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" onClick={save} disabled={busy || !word.trim() || !catId}>
        {editing ? "Simpan" : "Tambah aturan"}
      </button>
      {editing && (
        <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={remove} disabled={busy}>Hapus aturan</button>
      )}
    </Sheet>
  );
}
