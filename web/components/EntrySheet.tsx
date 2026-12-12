"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, newKey } from "@/lib/api";
import { isOffline } from "@/lib/net";
import { enqueue } from "@/lib/outbox";
import type { Acara, Account, Category, Prefill, Template, Txn } from "@/lib/types";
import { eventsFor } from "@/lib/savings";
import { dayShort, num, shortDate } from "@/lib/format";
import { Sheet } from "./Sheet";
import { AmountDisplay, Keypad } from "./Keypad";
import { Calendar } from "./Calendar";
import { ChevronDown } from "./Icons";
import { swatch } from "./CategoryBadge";
import { accountSub, leafCategories } from "@/lib/categories";
import { MAX_PARTS, partWidths, splitProblem, withRemainder, type Part } from "@/lib/splits";
import { SPLIT_CHOICES, SPLIT_MAX, SPLIT_MIN, rupiahInput, splitSummary } from "@/lib/instalments";


type Kind = "expense" | "income";
type Picker = null | "date" | "cat" | "acc";

export function EntrySheet({ today, accounts, categories, favorites, defaultAccountId, editing, template, events = [], onClose, onSaved }: {
  today: string;
  accounts: Account[];
  categories: Category[];
  favorites: Category[];
  defaultAccountId: string | null;
  editing?: Txn;
  template?: Template & { use_account_id?: string | null };
  events?: Acara[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const active = accounts.filter((a) => !a.archived);
  const startAcc = template?.use_account_id ?? defaultAccountId;
  const [kind, setKind] = useState<Kind>(editing?.kind === "income" || template?.kind === "income" ? "income" : "expense");
  const [digits, setDigits] = useState(
    editing ? String(Math.abs(editing.amount)) : template?.default_amount ? String(template.default_amount) : "",
  );
  const [date, setDate] = useState(editing?.txn_date ?? today);
  const [catId, setCatId] = useState<string | null>(editing?.category_id ?? template?.category_id ?? favorites[0]?.id ?? null);
  const [accId, setAccId] = useState<string | null>(
    editing?.account_id ?? (startAcc && active.some((a) => a.id === startAcc) ? startAcc : active[0]?.id ?? null),
  );
  const [note, setNote] = useState(editing?.note ?? template?.note ?? template?.name ?? "");
  const [ruleName, setRuleName] = useState<string | null>(null);
  const catTouched = useRef(!!editing || !!template);
  const evPick = eventsFor(events, date);
  const [eventId, setEventId] = useState<string | null>(editing ? editing.event_id ?? null : evPick.covering?.id ?? null);
  const eventTouched = useRef(!!editing);
  useEffect(() => {
    if (!eventTouched.current) setEventId(eventsFor(events, date).covering?.id ?? null);
  }, [date, events]);
  const [split, setSplit] = useState(editing?.installment_count ?? 0);
  const [splitOther, setSplitOther] = useState(!!split && !(SPLIT_CHOICES as readonly number[]).includes(split));
  const [monthly, setMonthly] = useState(() => {
    const m = editing?.installment_monthly ?? 0;
    return editing?.installment_count && m === Math.trunc(Math.abs(editing.amount) / editing.installment_count) ? 0 : m;
  });
  const [fee, setFee] = useState(editing?.installment_fee ?? 0);
  const [parts, setParts] = useState<Part[] | null>(
    editing?.splits?.length ? editing.splits.map((x) => ({ catId: x.category_id, amount: Math.abs(x.amount) })) : null,
  );
  const [partPick, setPartPick] = useState<number | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [idemKey] = useState(newKey);

  const cats = useMemo(() => leafCategories(categories, kind), [categories, kind]);
  const cat = cats.find((c) => c.id === catId) ?? null;
  const acc = active.find((a) => a.id === accId) ?? null;
  const amount = parseInt(digits || "0", 10);
  const favs = kind === "expense" ? favorites : cats.slice(0, 3);
  const canSplit = kind === "expense" && acc?.kind === "credit_card" && !parts;
  const fullParts = parts ? withRemainder(amount, parts) : null;
  const splitCount = canSplit ? split : 0;
  const summary = splitCount ? splitSummary(amount, splitCount, date, monthly, fee) : null;
  const splitBody = { installment_count: splitCount, installment_monthly: splitCount ? monthly : 0, installment_fee: splitCount ? fee : 0 };

  useEffect(() => {
    if (catTouched.current || note.trim().length < 3) return;
    const ctl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await api<Prefill>("/finance/transactions/prefill", {
          method: "POST", signal: ctl.signal,
          body: { note, kind, account_id: accId, amount: parseInt(digits || "0", 10) },
        });
        if (catTouched.current) return;
        const fits = r.category_id && leafCategories(categories, kind).some((c) => c.id === r.category_id);
        if (fits) {
          setCatId(r.category_id);
          setRuleName(r.rule_name);
        } else {
          setRuleName(null);
        }
      } catch {
        /* a failed prefill just leaves the form as typed */
      }
    }, 350);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [note, kind, accId, digits, categories]);

  const pickCat = (id: string) => {
    catTouched.current = true;
    setRuleName(null);
    setCatId(id);
  };

  const startParts = () => {
    setParts([{ catId: catId, amount: 0 }, { catId: null, amount: 0 }]);
    setSplit(0);
    setPicker(null);
  };
  const setPart = (i: number, p: Partial<Part>) => setParts((ps) => ps && ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const addPart = () => setParts((ps) => {
    if (!ps || ps.length >= MAX_PARTS) return ps;
    const full = withRemainder(amount, ps);
    return [...full.slice(0, -1), { ...full[full.length - 1], amount: Math.max(0, full[full.length - 1].amount) }, { catId: null, amount: 0 }];
  });
  const removePart = (i: number) => setParts((ps) => (ps && ps.length > 2 ? ps.filter((_, j) => j !== i) : ps));
  const openCatPicker = (part: number | null) => {
    setPartPick(part);
    setPicker(picker === "cat" && partPick === part ? null : "cat");
  };

  const switchKind = (k: Kind) => {
    setParts(null);
    setKind(k);
    const list = leafCategories(categories, k);
    setCatId((k === "expense" ? favorites[0]?.id : list[0]?.id) ?? null);
  };

  const save = async () => {
    const partsProblem = parts ? splitProblem(amount, parts) : null;
    if (partsProblem) {
      setError(partsProblem);
      return;
    }
    const first = parts ? cats.find((c) => c.id === parts[0].catId) ?? null : cat;
    if (!(amount > 0) || !acc || !first) {
      setError(!acc ? "Pilih akun dulu." : !cat ? "Pilih kategori dulu." : "Isi nominalnya dulu.");
      return;
    }
    if (splitCount && (splitCount < SPLIT_MIN || splitCount > SPLIT_MAX)) {
      setError(`Cicilan ${SPLIT_MIN} sampai ${SPLIT_MAX} bulan.`);
      return;
    }
    if (summary?.tooLow) {
      setError(summary.line);
      return;
    }
    setSaving(true);
    setError(null);
    const signedAmount = kind === "expense" ? -amount : amount;
    const sign = kind === "expense" ? -1 : 1;
    const splits = fullParts ? fullParts.map((p) => ({ category_id: p.catId, amount: sign * p.amount })) : [];
    try {
      if (editing) {
        await api(`/finance/transactions/${editing.id}`, {
          method: "PATCH",
          body: {
            account_id: acc.id, txn_date: date, amount: signedAmount, category_id: first.id, note, splits,
            event_id: kind === "expense" ? eventId : null, ...splitBody,
          },
        });
        onSaved("Perubahan disimpan");
      } else {
        const body = {
          account_id: acc.id, txn_date: date, amount: signedAmount, kind, category_id: first.id, note, splits,
          event_id: kind === "expense" ? eventId : null, ...splitBody,
          ...(template ? { template_id: template.id, tag_ids: template.tag_ids } : {}),
        };
        const queue = () => {
          enqueue({
            key: idemKey, path: "/finance/transactions", body, amount: signedAmount, kind, txn_date: date,
            label: note.trim() || (fullParts ? `${first.name} + ${fullParts.length - 1} lainnya` : first.name),
            account_name: acc.name, category_id: first.id, category_name: first.name, category_color: first.color ?? null,
          });
          onSaved(`${kind === "income" ? "Pemasukan" : "Pengeluaran"} Rp${num(amount)} disimpan di HP, dikirim begitu ada sinyal`);
        };
        if (isOffline()) {
          queue();
          return;
        }
        try {
          await api("/finance/transactions", { method: "POST", idempotencyKey: idemKey, body });
        } catch (e) {
          if (e instanceof ApiError && e.status === 0) {
            queue();
            return;
          }
          throw e;
        }
        onSaved(kind === "income" ? `Pemasukan Rp${num(amount)} dicatat`
          : splitCount ? `Pengeluaran Rp${num(amount)} dicatat, dicicil ${splitCount} bulan` : `Pengeluaran Rp${num(amount)} dicatat`);
      }
    } catch (e) {
      setError(e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/finance/transactions/${editing.id}`, { method: "DELETE" });
      onSaved("Transaksi dihapus");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setSaving(false);
    }
  };

  const selects = [
    { key: "date" as const, label: "Tanggal", value: dayShort(date, today), warn: date !== today },
    parts
      ? { key: "cat" as const, label: "Kategori", value: `${parts.length} kategori` }
      : { key: "cat" as const, label: ruleName ? `Kategori (aturan ${ruleName})` : "Kategori", value: cat?.name ?? "Pilih", auto: ruleName && cat ? swatch(cat.color) : undefined },
    { key: "acc" as const, label: "Akun", value: acc?.name ?? "Pilih" },
  ];

  const title = editing ? "Ubah transaksi" : kind === "expense" ? "Catat pengeluaran" : "Catat pemasukan";

  return (
    <Sheet title={title} onClose={onClose}>
      <div style={{ display: "flex", gap: 6 }} role="group" aria-label="Jenis transaksi">
        {(["expense", "income"] as Kind[]).map((k) => (
          <button key={k} className="chip" aria-pressed={kind === k} onClick={() => switchKind(k)}
            style={{ background: kind === k ? (k === "expense" ? "var(--rose)" : "var(--pandan)") : "var(--field)" }}>
            {k === "expense" ? "Pengeluaran" : "Pemasukan"}
          </button>
        ))}
      </div>

      <AmountDisplay digits={digits} />

      {!parts && <div className="scroll" style={{ display: "flex", gap: 6, overflowX: "auto" }}>
        {favs.map((c) => (
          <button key={c.id} className="chip" aria-pressed={c.id === catId} onClick={() => pickCat(c.id)}
            style={{ background: c.id === catId ? swatch(c.color) : "var(--field)" }}>
            {c.name}
          </button>
        ))}
        <button className="chip chip-dashed" onClick={startParts} disabled={amount <= 0} title={amount <= 0 ? "Isi nominalnya dulu" : undefined}>Pecah</button>
      </div>}

      <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.3fr 0.85fr", gap: 6 }}>
        {selects.map((s) => (
          <button key={s.key + ("auto" in s && s.auto ? s.label : "")} className="select-btn" aria-expanded={picker === s.key}
            data-auto={"auto" in s && !!s.auto} style={"auto" in s && s.auto ? ({ "--fill-from": s.auto } as React.CSSProperties) : undefined}
            onClick={() => (s.key === "cat" ? openCatPicker(parts ? 0 : null) : setPicker(picker === s.key ? null : s.key))}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="lbl">{s.label}</span>
              <span className="val" style={{ color: s.warn ? "var(--out-ink)" : undefined }}>{s.value}</span>
            </span>
            <ChevronDown />
          </button>
        ))}
      </div>

      <input className="field" aria-label="Catatan" placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      {fullParts && (
        <div className="parts" role="group" aria-label="Pecah per kategori">
          <div className="parts-bar" aria-hidden="true">
            {partWidths(amount, fullParts).map((w, i) => {
              const c = cats.find((x) => x.id === fullParts[i].catId);
              return <span key={i} style={{ width: `${w}%`, background: c ? swatch(c.color) : "var(--hair)" }} />;
            })}
          </div>
          {fullParts.map((p, i) => {
            const c = cats.find((x) => x.id === p.catId);
            const last = i === fullParts.length - 1;
            return (
              <div key={i} className="part-row">
                <button type="button" className="part-cat" aria-expanded={picker === "cat" && partPick === i} onClick={() => openCatPicker(i)}>
                  <span className="part-dot" style={{ background: c ? swatch(c.color) : "transparent" }} />
                  <span className="part-name" data-empty={!c || undefined}>{c?.name ?? "Pilih kategori"}</span>
                  <ChevronDown />
                </button>
                {last ? (
                  <span className="part-rest tn" data-over={p.amount < 0 || undefined} aria-label={`Sisa untuk bagian ${i + 1}`}>
                    {p.amount < 0 ? `lebih ${num(-p.amount)}` : num(p.amount)}
                  </span>
                ) : (
                  <input className="field tn part-amt" inputMode="numeric" placeholder="0" aria-label={`Nominal bagian ${i + 1}`}
                    value={p.amount ? num(p.amount) : ""} onChange={(e) => setPart(i, { amount: rupiahInput(e.target.value) })} />
                )}
                {fullParts.length > 2 && (
                  <button type="button" className="part-x" aria-label={`Hapus bagian ${i + 1}`} onClick={() => removePart(i)}>×</button>
                )}
              </div>
            );
          })}
          <div className="parts-foot">
            {fullParts.length < MAX_PARTS && <button type="button" className="link-btn" onClick={addPart}>Tambah bagian</button>}
            <span className="parts-hint">Terakhir dapat sisanya</span>
            <button type="button" className="link-btn" onClick={() => { setParts(null); setPicker(null); }}>Batal pecah</button>
          </div>
        </div>
      )}
      {kind === "expense" && evPick.open.length > 0 && (
        <div className="ev-pick scroll" role="group" aria-label="Masuk acara">
          <span>Acara</span>
          {evPick.open.map((e) => (
            <button key={e.id} type="button" className="chip" aria-pressed={eventId === e.id}
              style={{ background: eventId === e.id ? "var(--gula)" : "var(--field)" }}
              onClick={() => { eventTouched.current = true; setEventId(eventId === e.id ? null : e.id); }}>
              {e.name}
            </button>
          ))}
        </div>
      )}
      {canSplit && (
        <div className="split-pick">
          <div className="ev-pick scroll" role="group" aria-label="Cicilan kartu">
            <span>Cicilan</span>
            <button type="button" className="chip" aria-pressed={splitCount === 0}
              style={{ background: splitCount === 0 ? "var(--ube)" : "var(--field)" }}
              onClick={() => { setSplit(0); setSplitOther(false); }}>
              Penuh
            </button>
            {SPLIT_CHOICES.map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={!splitOther && splitCount === n}
                style={{ background: !splitOther && splitCount === n ? "var(--ube)" : "var(--field)" }}
                onClick={() => { setSplit(n); setSplitOther(false); }}>
                {n}x
              </button>
            ))}
            <button type="button" className="chip" aria-pressed={splitOther}
              style={{ background: splitOther ? "var(--ube)" : "var(--field)" }}
              onClick={() => { setSplitOther(true); if (!splitCount || (SPLIT_CHOICES as readonly number[]).includes(splitCount)) setSplit(24); }}>
              Lainnya
            </button>
          </div>
          {splitOther && (
            <label className="split-other">
              <input className="field tn" type="number" inputMode="numeric" min={SPLIT_MIN} max={SPLIT_MAX} aria-label="Berapa kali cicilan"
                value={split || ""} onChange={(e) => setSplit(Math.min(SPLIT_MAX, Math.max(0, parseInt(e.target.value || "0", 10))))} />
              <span>kali, {SPLIT_MIN} sampai {SPLIT_MAX}</span>
            </label>
          )}
          {splitCount > 0 && (
            <>
              <div className="split-costs">
                <label>
                  <span>Tagihan per bulan</span>
                  <input className="field tn" inputMode="numeric" placeholder="Kosong = tanpa bunga"
                    value={monthly ? num(monthly) : ""} onChange={(e) => setMonthly(rupiahInput(e.target.value))} />
                </label>
                <label>
                  <span>Biaya admin</span>
                  <input className="field tn" inputMode="numeric" placeholder="0"
                    value={fee ? num(fee) : ""} onChange={(e) => setFee(rupiahInput(e.target.value))} />
                </label>
              </div>
              <p className="split-line tn" role="status" data-warn={summary?.tooLow || undefined}>
                {summary ? summary.line : "Isi nominalnya dulu untuk melihat cicilan per bulan."}
                {summary?.note && <span> {summary.note}</span>}
              </p>
            </>
          )}
        </div>
      )}
      <span className="sr-only" role="status">{ruleName && cat ? `Kategori ${cat.name} diisi dari aturan ${ruleName}` : ""}</span>

      {error && <div className="field-error" role="alert">{error}</div>}

      {picker ? (
        <div style={{ minHeight: 262, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>
              {picker === "date" ? "Pilih tanggal" : picker === "cat" ? (parts && partPick !== null ? `Kategori bagian ${partPick + 1}` : "Pilih kategori") : "Pilih akun"}
            </span>
            <button className="link-btn" onClick={() => setPicker(null)}>Kembali ke angka</button>
          </div>
          {picker === "date" && <Calendar value={date} today={today} onPick={(d) => { setDate(d); setPicker(null); }} />}
          {picker !== "date" && (
            <div className="scroll" style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column" }}>
              {(picker === "cat" ? cats : active).map((o, i) => {
                const on = o.id === (picker === "cat" ? (parts && partPick !== null ? parts[partPick]?.catId : catId) : accId);
                const dot = on ? "var(--ink)" : picker === "cat" ? swatch((o as Category).color) : "transparent";
                return (
                  <button key={o.id} onClick={() => {
                    if (picker === "cat" && parts && partPick !== null) setPart(partPick, { catId: o.id });
                    else if (picker === "cat") pickCat(o.id);
                    else setAccId(o.id);
                    setPicker(null);
                  }}
                    style={{ flex: "none", minHeight: 48, border: 0, borderTop: i ? "1px solid var(--hair)" : 0, background: "transparent", display: "flex", alignItems: "center", gap: 10, padding: "0 4px", textAlign: "left" }}>
                    <span style={{ width: 10, height: 10, borderRadius: 5, background: dot, flex: "none" }} />
                    <span style={{ flex: 1, fontSize: 15, fontWeight: on ? 800 : 500 }}>{o.name}</span>
                    {picker === "acc" && <span className="tn" style={{ fontSize: 13, color: "var(--muted)" }}>{accountSub(o as Account)}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <Keypad value={digits} onChange={setDigits} onSave={save} canSave={amount > 0} saving={saving} />
      )}

      {editing && (
        confirmDelete ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>Hapus transaksi {shortDate(editing.txn_date)} ini?</span>
            <button className="chip" onClick={() => setConfirmDelete(false)}>Batal</button>
            <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={saving}>Hapus</button>
          </div>
        ) : (
          <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>Hapus transaksi</button>
        )
      )}
    </Sheet>
  );
}

/** Transfers, opening balances and adjustments can't be edited, only removed and re-entered. */
export function ReadOnlySheet({ txn, onClose, onSaved }: { txn: Txn; onClose: () => void; onSaved: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = txn.kind === "transfer" ? "Transfer" : txn.kind === "opening" ? "Saldo awal" : "Koreksi saldo";
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/finance/transactions/${txn.id}`, { method: "DELETE" });
      onSaved(`${label} dihapus`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title={label} onClose={onClose}>
      <div className="disp tn" style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em" }}>Rp{num(txn.amount)}</div>
      <p style={{ margin: 0, fontSize: 15, color: "var(--muted)", lineHeight: 1.5 }}>
        {txn.kind === "transfer" ? `${txn.from_account_name} ke ${txn.account_name}` : txn.account_name}, {shortDate(txn.txn_date)}.
        {" "}{label} tidak bisa diubah. Hapus lalu catat ulang kalau ada yang salah
        {txn.kind === "transfer" ? "; biaya adminnya ikut terhapus." : "."}
      </p>
      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>
        Hapus {label.toLowerCase()}
      </button>
    </Sheet>
  );
}
