"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Acara, Account, Allocation, Category, Goal } from "@/lib/types";
import { num, shortDate } from "@/lib/format";
import { leafCategories } from "@/lib/categories";
import { goalBar, goalPlan } from "@/lib/savings";
import { swatch } from "./CategoryBadge";
import { Sheet } from "./Sheet";
import { Close } from "./Icons";

const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
const toInt = (v: string) => parseInt(v || "0", 10);
const COLORS = ["ube", "sky", "pandan", "gula", "rose"] as const;
const COLOR_NAMES: Record<string, string> = { ube: "Ungu", sky: "Biru", pandan: "Hijau", gula: "Kuning", rose: "Merah muda" };

function MoneyField({ label, value, onChange, placeholder = "0", hint }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: React.ReactNode;
}) {
  return (
    <label className="field-label">{label}
      <input className="field tn" inputMode="numeric" value={value ? num(toInt(value)) : ""} placeholder={placeholder}
        onChange={(e) => onChange(digitsOnly(e.target.value))} />
      {hint}
    </label>
  );
}

/** The lapis bar: saved in the goal's colour, this period's due part hatched, the rest of the target empty. */
export function GoalBar({ g, height = 14 }: { g: Goal; height?: number }) {
  const { saved, due } = goalBar(g);
  return (
    <div className="gbar" style={{ height, ["--g" as string]: swatch(g.color) }} role="img"
      aria-label={`Terkumpul ${Math.round(saved)} persen${due > 0 ? `, ${Math.round(due)} persen lagi direncanakan periode ini` : ""}`}>
      {saved > 0 && <span className="gbar-saved" style={{ width: `${saved}%` }} />}
      {due > 0 && <span className="gbar-due" style={{ width: `${due}%` }} />}
      <span className="gbar-rest" />
    </div>
  );
}

/** Create or edit a goal. */
export function GoalFormSheet({ editing, accounts, onClose, onSaved }: {
  editing?: Goal;
  accounts: Account[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const holders = accounts.filter((a) => !a.archived && !a.is_liability).sort((a, b) => Number(b.kind === "savings") - Number(a.kind === "savings"));
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState<string>(editing?.color ?? "ube");
  const [target, setTarget] = useState(editing ? String(editing.target_amount) : "");
  const [saved, setSaved] = useState("");
  const [accId, setAccId] = useState(editing?.account_id ?? holders.find((a) => a.kind === "savings")?.id ?? "");
  const [date, setDate] = useState(editing?.target_date ?? "");
  const [per, setPer] = useState(editing?.per_period ? String(editing.per_period) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const save = async (archived?: boolean) => {
    setBusy(true);
    setError(null);
    const body = {
      name, color, target_amount: toInt(target), account_id: accId, target_date: date || null, per_period: toInt(per),
      ...(editing ? { archived: archived ?? editing.archived } : { saved: toInt(saved) }),
    };
    try {
      if (editing) {
        await api(`/finance/goals/${editing.id}`, { method: "PATCH", body });
        onSaved(archived ? `${editing.name} diarsipkan` : archived === false ? `${editing.name} dipakai lagi` : "Tabungan disimpan");
      } else {
        await api("/finance/goals", { method: "POST", body });
        onSaved(`Tabungan ${name.trim()} dibuat`);
      }
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const acc = holders.find((a) => a.id === accId);
  return (
    <Sheet title={editing ? "Ubah tabungan" : "Tabungan baru"} onClose={onClose}>
      <label className="field-label">Untuk apa
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Dana darurat, Laptop, Nikah…" />
      </label>
      <div className="field-label" role="radiogroup" aria-label="Warna">Warna
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={COLOR_NAMES[c]}
              style={{ background: swatch(c) }} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <MoneyField label="Target (Rp)" value={target} onChange={setTarget} />
      <label className="field-label">Disimpan di
        <select className="field" value={accId} onChange={(e) => setAccId(e.target.value)} disabled={!!editing && editing.saved !== 0}>
          <option value="">Pilih akun</option>
          {holders.map((a) => <option key={a.id} value={a.id}>{a.name} (saldo {num(a.balance)})</option>)}
        </select>
        {editing && editing.saved !== 0 && <span className="field-hint">Akun tidak bisa diganti selama masih ada dananya.</span>}
      </label>
      {!editing && (
        <MoneyField label="Sudah terkumpul (Rp)" value={saved} onChange={setSaved} placeholder="Kosongkan kalau mulai dari nol"
          hint={acc ? <span className="field-hint">Diambil dari saldo {acc.name} yang belum dipakai tabungan lain.</span> : undefined} />
      )}
      <label className="field-label">Target tanggal
        <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <MoneyField label="Disisihkan tiap gajian (Rp)" value={per} onChange={setPer} placeholder="Opsional"
        hint={
          editing && editing.suggested_per_period > 0 && editing.suggested_per_period !== toInt(per) ? (
            <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setPer(String(editing.suggested_per_period))}>
              Biar sampai target tepat waktu: Rp{num(editing.suggested_per_period)}
            </button>
          ) : <span className="field-hint">Ikut dipotong dari Aman dipakai sampai uangnya dipindah.</span>
        } />
      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" onClick={() => save()} disabled={busy || !name.trim() || !toInt(target) || !accId}>
        {editing ? "Simpan" : "Buat tabungan"}
      </button>
      {editing && (
        editing.archived ? (
          <button className="link-btn" style={{ alignSelf: "center" }} onClick={() => save(false)} disabled={busy}>Pakai lagi</button>
        ) : confirmArchive ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>Arsipkan? Dananya tetap tercatat di {editing.account_name}.</span>
            <button className="chip" onClick={() => setConfirmArchive(false)}>Batal</button>
            <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={() => save(true)} disabled={busy}>Arsipkan</button>
          </div>
        ) : (
          <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmArchive(true)}>Arsipkan tabungan</button>
        )
      )}
    </Sheet>
  );
}

/** A goal up close: set money aside or take it back, and its history. */
export function GoalSheet({ goal, accounts, onClose, onSaved, onEdit }: {
  goal: Goal;
  accounts: Account[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onEdit: () => void;
}) {
  const [dir, setDir] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState(goal.due_this_period > 0 ? String(goal.due_this_period) : "");
  const others = accounts.filter((a) => !a.archived && !a.is_liability && a.id !== goal.account_id);
  const [accId, setAccId] = useState(others.find((a) => a.is_spendable)?.id ?? "");
  const [hist, setHist] = useState<Allocation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    api<Allocation[]>(`/finance/goals/${goal.id}/allocations`, { signal: ctl.signal }).then(setHist).catch(() => setHist([]));
    return () => ctl.abort();
  }, [goal.id]);

  const switchDir = (d: "in" | "out") => {
    setDir(d);
    setAmount(d === "in" && goal.due_this_period > 0 ? String(goal.due_this_period) : "");
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/finance/goals/${goal.id}/allocations`, {
        method: "POST", body: { direction: dir, amount: toInt(amount), account_id: accId || null },
      });
      onSaved(dir === "in" ? `Rp${num(toInt(amount))} disisihkan ke ${goal.name}` : `Rp${num(toInt(amount))} diambil dari ${goal.name}`);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const undo = async (a: Allocation) => {
    setBusy(true);
    try {
      await api(`/finance/goals/${goal.id}/allocations/${a.id}`, { method: "DELETE" });
      onSaved(a.amount > 0 ? "Penyisihan dibatalkan" : "Pengambilan dibatalkan");
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const verb = dir === "in" ? "Sisihkan" : "Ambil";
  return (
    <Sheet title={goal.name} onClose={onClose}>
      <div>
        <div className="disp tn" style={{ display: "flex", alignItems: "baseline", gap: 6, letterSpacing: "-0.03em" }}>
          <span style={{ fontSize: 34, fontWeight: 800, color: goal.saved < 0 ? "var(--out-ink)" : undefined }}>{goal.saved < 0 ? "−" : ""}{num(goal.saved)}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: "var(--muted)" }}>dari {num(goal.target_amount)}</span>
        </div>
        <div style={{ marginTop: 10 }}><GoalBar g={goal} /></div>
        <p className="field-hint" style={{ marginTop: 8 }}>{goalPlan(goal)}. Disimpan di {goal.account_name}.</p>
      </div>

      {!goal.archived && (
        <>
          <div className="kind-tabs" role="radiogroup" aria-label="Arah">
            <button type="button" role="radio" aria-checked={dir === "in"} onClick={() => switchDir("in")}>Sisihkan</button>
            <button type="button" role="radio" aria-checked={dir === "out"} onClick={() => switchDir("out")}>Ambil</button>
          </div>
          <MoneyField label="Nominal (Rp)" value={amount} onChange={setAmount} />
          <label className="field-label">{dir === "in" ? "Uangnya dari" : "Uangnya ke"}
            <select className="field" value={accId} onChange={(e) => setAccId(e.target.value)}>
              {others.map((a) => <option key={a.id} value={a.id}>{dir === "in" ? "Pindahkan dari" : "Pindahkan ke"} {a.name}</option>)}
              <option value="">{dir === "in" ? `Sudah ada di ${goal.account_name}` : `Biarkan di ${goal.account_name}`}</option>
            </select>
            <span className="field-hint">
              {accId
                ? `Dicatat sebagai transfer ke ${dir === "in" ? goal.account_name : others.find((a) => a.id === accId)?.name}.`
                : dir === "in" ? "Tidak ada uang yang pindah, cuma ditandai untuk tabungan ini." : "Uangnya tetap di akun, cuma tidak lagi ditandai untuk tabungan ini."}
            </span>
          </label>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" onClick={submit} disabled={busy || !toInt(amount)}>
            {toInt(amount) ? `${verb} Rp${num(toInt(amount))}` : verb}
          </button>
        </>
      )}

      <section aria-label="Riwayat">
        <h3 className="sheet-sub">Riwayat</h3>
        {hist === null && <p className="field-hint">Memuat…</p>}
        {hist?.length === 0 && <p className="field-hint">Belum ada.</p>}
        <ul className="hist">
          {hist?.map((a) => (
            <li key={a.id}>
              <span className="hist-date tn">{shortDate(a.date)}</span>
              <span className="hist-what">{a.note ?? `${a.amount > 0 ? "Disisihkan" : "Diambil"}${a.moved ? "" : " tanpa transfer"}`}</span>
              <span className="hist-amt tn" data-dir={a.amount > 0 ? "in" : "out"}>{a.amount > 0 ? "+" : "−"}{num(a.amount)}</span>
              {!a.from_event && <button className="link-btn" onClick={() => undo(a)} disabled={busy} aria-label={`Batalkan ${a.note ?? ""} ${shortDate(a.date)}`}>Batalkan</button>}
            </li>
          ))}
        </ul>
      </section>
      <button className="link-btn" style={{ alignSelf: "center" }} onClick={onEdit}>Ubah tabungan</button>
    </Sheet>
  );
}

type LineDraft = { key: string; name: string; amount: string; category_id: string };
let lineSeq = 0;
const draft = (l?: { name: string; amount: number; category_id: string | null }): LineDraft => ({
  key: `l${++lineSeq}`, name: l?.name ?? "", amount: l?.amount ? String(l.amount) : "", category_id: l?.category_id ?? "",
});

/** Create or edit an Acara with its lines. Editing also shows what has been spent on each line. */
export function EventSheet({ editing, today, goals, categories, onClose, onSaved }: {
  editing?: Acara;
  today: string;
  goals: Goal[];
  categories: Category[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [form, setForm] = useState(!editing);
  const [name, setName] = useState(editing?.name ?? "");
  const [start, setStart] = useState(editing?.start_date ?? today);
  const [end, setEnd] = useState(editing?.end_date ?? today);
  const [goalId, setGoalId] = useState(editing?.goal_id ?? "");
  const [lines, setLines] = useState<LineDraft[]>(
    editing ? editing.lines.filter((l) => l.id).map(draft) : [draft({ name: "Transport", amount: 0, category_id: null }), draft({ name: "Makan", amount: 0, category_id: null })],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cats = leafCategories(categories, "expense");
  const total = lines.reduce((a, l) => a + toInt(l.amount), 0);
  const set = (key: string, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const save = async () => {
    setBusy(true);
    setError(null);
    const body = {
      name, start_date: start, end_date: end < start ? start : end, goal_id: goalId || null,
      lines: lines.filter((l) => l.name.trim()).map((l) => ({ name: l.name, amount: toInt(l.amount), category_id: l.category_id || null })),
    };
    try {
      if (editing) {
        await api(`/finance/events/${editing.id}`, { method: "PATCH", body });
        onSaved("Acara disimpan");
      } else {
        await api("/finance/events", { method: "POST", body });
        onSaved(`Acara ${name.trim()} dibuat`);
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
      await api(`/finance/events/${editing.id}`, { method: "DELETE" });
      onSaved(`${editing.name} dihapus`);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={editing ? editing.name : "Acara baru"} onClose={onClose}>
      {editing && !form && (
        <>
          <div className="disp tn" style={{ display: "flex", alignItems: "baseline", gap: 6, letterSpacing: "-0.03em" }}>
            <span style={{ fontSize: 34, fontWeight: 800, color: editing.spent > editing.budget ? "var(--out-ink)" : undefined }}>{num(editing.spent)}</span>
            <span style={{ fontSize: 15, fontWeight: 700, color: "var(--muted)" }}>dari {num(editing.budget)}</span>
          </div>
          <p className="field-hint">
            {editing.goal_name ? `Dibayar dari tabungan ${editing.goal_name}, jadi tidak mengurangi Aman dipakai.`
              : editing.reserved > 0 ? `Rp${num(editing.reserved)} masih disisihkan dari Aman dipakai.` : "Tidak ada lagi yang disisihkan dari Aman dipakai."}
          </p>
          <ul className="ev-lines">
            {editing.lines.map((l) => {
              const over = l.amount > 0 && l.spent > l.amount;
              const pct = l.amount > 0 ? Math.min(100, (l.spent / l.amount) * 100) : l.spent > 0 ? 100 : 0;
              return (
                <li key={l.id ?? "other"}>
                  <span className="ev-line-name">{l.name}</span>
                  <span className="ev-line-amt tn" data-over={over}>{num(l.spent)}{l.id ? ` / ${num(l.amount)}` : ""}</span>
                  <span className="ev-line-bar"><span style={{ width: `${pct}%` }} data-over={over} /></span>
                </li>
              );
            })}
          </ul>
          <p className="field-hint">Catat pengeluaran seperti biasa, lalu pilih acara ini di form. Kategorinya menentukan masuk baris yang mana; yang tidak cocok masuk baris tanpa kategori.</p>
          <button className="ghost-btn" onClick={() => setForm(true)}>Ubah acara</button>
        </>
      )}

      {form && (
        <>
          <label className="field-label">Nama acara
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Mudik Lebaran, Trip Bandung…" />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="field-label">Mulai
              <input className="field" type="date" value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} />
            </label>
            <label className="field-label">Selesai
              <input className="field" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <label className="field-label">Dananya dari
            <select className="field" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">Uang bulanan (disisihkan dari Aman dipakai)</option>
              {goals.filter((g) => !g.archived).map((g) => <option key={g.id} value={g.id}>Tabungan {g.name} (Rp{num(g.saved)})</option>)}
            </select>
          </label>
          <div className="field-label">Rincian
            <div className="ev-edit">
              {lines.map((l, i) => (
                <div key={l.key} className="ev-edit-row">
                  <input className="field" aria-label={`Nama baris ${i + 1}`} value={l.name} maxLength={40} placeholder="Tiket, Oleh-oleh…" onChange={(e) => set(l.key, { name: e.target.value })} />
                  <input className="field tn" aria-label={`Nominal baris ${i + 1}`} inputMode="numeric" placeholder="0"
                    value={l.amount ? num(toInt(l.amount)) : ""} onChange={(e) => set(l.key, { amount: digitsOnly(e.target.value) })} />
                  <select className="field" aria-label={`Kategori baris ${i + 1}`} value={l.category_id} onChange={(e) => set(l.key, { category_id: e.target.value })}>
                    <option value="">Kategori lainnya</option>
                    {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" className="sheet-close" aria-label={`Hapus baris ${i + 1}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Close /></button>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button type="button" className="link-btn" onClick={() => setLines((ls) => [...ls, draft()])}>Tambah baris</button>
                <span className="tn" style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Total Rp{num(total)}</span>
              </div>
            </div>
          </div>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" onClick={save} disabled={busy || !name.trim() || !start}>{editing ? "Simpan" : "Buat acara"}</button>
          {editing && (
            confirmDelete ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ flex: 1, fontSize: 14 }}>Hapus acara ini? Pengeluarannya tetap ada dan kembali ke anggaran biasa.</span>
                <button className="chip" onClick={() => setConfirmDelete(false)}>Batal</button>
                <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>Hapus</button>
              </div>
            ) : (
              <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>Hapus acara</button>
            )
          )}
        </>
      )}
    </Sheet>
  );
}
