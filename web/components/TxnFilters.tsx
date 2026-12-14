"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Account, Category, Tag } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import { num } from "@/lib/format";
import { keys } from "@/lib/queries";
import {
  conditionCount, cycleTag, emptyFilter, isEmptyFilter, sameFilter, tagState,
  type SavedFilter, type TxnFilter, type TxnKind, type TxnTotals,
} from "@/lib/filters";
import { Close, Funnel, Search } from "./Icons";
import { Sheet } from "./Sheet";

const kindLabel: Record<Exclude<TxnKind, "">, string> = { expense: "Keluar", income: "Masuk", transfer: "Transfer" };

type Lookup = { accounts: Account[]; categories: Category[]; tags: Tag[] };

function categoryName(categories: Category[], id: string) {
  for (const c of categories) {
    if (c.id === id) return c.name;
    for (const ch of c.children ?? []) if (ch.id === id) return ch.name;
  }
  return "Kategori";
}

/** The conditions now applied, each removable on its own. */
function activeChips(f: TxnFilter, l: Lookup): { key: string; label: string; clear: (f: TxnFilter) => TxnFilter; without?: boolean }[] {
  const out: { key: string; label: string; clear: (f: TxnFilter) => TxnFilter; without?: boolean }[] = [];
  if (f.scope === "all") out.push({ key: "scope", label: "Semua waktu", clear: (x) => ({ ...x, scope: "period" }) });
  if (f.kind) out.push({ key: "kind", label: kindLabel[f.kind], clear: (x) => ({ ...x, kind: "" }) });
  if (f.account_id) {
    const a = l.accounts.find((x) => x.id === f.account_id);
    out.push({ key: "acc", label: a?.name ?? "Wallet", clear: (x) => ({ ...x, account_id: null }) });
  }
  if (f.category_id) out.push({ key: "cat", label: categoryName(l.categories, f.category_id), clear: (x) => ({ ...x, category_id: null }) });
  const tagName = (id: string) => l.tags.find((t) => t.id === id)?.name ?? "tag";
  for (const id of f.tag_ids) out.push({ key: `t${id}`, label: `#${tagName(id)}`, clear: (x) => ({ ...x, tag_ids: x.tag_ids.filter((y) => y !== id) }) });
  for (const id of f.exclude_tag_ids) {
    out.push({ key: `x${id}`, label: `tanpa #${tagName(id)}`, without: true, clear: (x) => ({ ...x, exclude_tag_ids: x.exclude_tag_ids.filter((y) => y !== id) }) });
  }
  return out;
}

export function FilterBar({ filter, onChange, saved, totals, loading, lookup, onOpenSheet }: {
  filter: TxnFilter;
  onChange: (f: TxnFilter) => void;
  saved: SavedFilter[];
  totals: TxnTotals | undefined;
  loading: boolean;
  lookup: Lookup;
  onOpenSheet: () => void;
}) {
  // The box answers each keystroke; the list follows a beat later so typing "kopi" is one request, not four.
  const [text, setText] = useState(filter.q);
  const [lastQ, setLastQ] = useState(filter.q);
  if (filter.q !== lastQ) {
    setLastQ(filter.q);
    setText(filter.q);
  }
  useEffect(() => {
    if (text === filter.q) return;
    const t = setTimeout(() => onChange({ ...filter, q: text }), 300);
    return () => clearTimeout(t);
  }, [text, filter, onChange]);

  const openSheet = () => {
    if (text !== filter.q) onChange({ ...filter, q: text });
    onOpenSheet();
  };

  const count = conditionCount(filter);
  const chips = activeChips(filter, lookup);
  const active = !isEmptyFilter(filter);
  const current = saved.find((s) => sameFilter(s.params, filter));

  return (
    <div className="tf">
      <div className="tf-row">
        <label className="tf-search">
          <Search />
          <input type="search" aria-label="Cari transaksi" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="search"
            placeholder="Cari catatan, kategori, wallet, nominal" maxLength={60} />
          {text && (
            <button type="button" className="tf-x" aria-label="Hapus pencarian" onClick={() => { setText(""); onChange({ ...filter, q: "" }); }}>
              <Close />
            </button>
          )}
        </label>
        <button type="button" className="tf-open" onClick={openSheet} aria-label={count ? `Filter, ${count} aktif` : "Filter"}>
          <Funnel />
          <span className="tf-open-label">Filter</span>
          {count > 0 && <b className="tn">{count}</b>}
        </button>
      </div>

      {saved.length > 0 && (
        <div className="tf-saved scroll" role="group" aria-label="Filter tersimpan">
          <button type="button" className="chip" aria-pressed={!active} onClick={() => onChange(emptyFilter)}>Semua</button>
          {saved.map((s) => (
            <button key={s.id} type="button" className="chip" aria-pressed={current?.id === s.id} onClick={() => onChange(s.params)}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      {chips.length > 0 && (
        <ul className="tf-chips" aria-label="Filter aktif">
          {chips.map((c) => (
            <li key={c.key} data-without={c.without || undefined}>
              <span>{c.label}</span>
              <button type="button" aria-label={`Lepas ${c.label}`} onClick={() => onChange(c.clear(filter))}><Close /></button>
            </li>
          ))}
        </ul>
      )}

      {active && (
        <p className="tf-sum tn" aria-live="polite" data-loading={loading || undefined}>
          {totals
            ? totals.count === 0
              ? "Tidak ada transaksi yang cocok."
              : <span>{totals.count} transaksi. Keluar <b>Rp{num(totals.out)}</b>, masuk <b>Rp{num(totals.in)}</b>.</span>
            : "Mencari…"}
          {totals && totals.count > 0 && !current && (
            <button type="button" className="link-btn" onClick={openSheet}>Simpan filter ini</button>
          )}
        </p>
      )}
    </div>
  );
}

function CategorySelect({ categories, value, onChange }: { categories: Category[]; value: string | null; onChange: (v: string | null) => void }) {
  const groups = categories.filter((c) => !c.archived && !c.system_key);
  return (
    <select className="field" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Semua kategori</option>
      {groups.map((c) => (
        <optgroup key={c.id} label={c.name}>
          <option value={c.id}>Semua {c.name}</option>
          {(c.children ?? []).filter((ch) => !ch.archived).map((ch) => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export function FilterSheet({ filter, saved, lookup, onApply, onClose }: {
  filter: TxnFilter;
  saved: SavedFilter[];
  lookup: Lookup;
  onApply: (f: TxnFilter) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(filter);
  const current = useMemo(() => saved.find((s) => sameFilter(s.params, filter)), [saved, filter]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<TxnFilter>) => setDraft((d) => ({ ...d, ...p }));
  const accounts = lookup.accounts.filter((a) => !a.archived);

  const run = async (fn: () => Promise<unknown>, after: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: keys.savedFilters });
      after();
    } catch (e) {
      setError(e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(
    () => api<SavedFilter>("/finance/saved-filters", { method: "POST", body: { name: name.trim(), params: draft } }),
    () => onApply(draft),
  );
  const update = () => current && run(
    () => api<SavedFilter>(`/finance/saved-filters/${current.id}`, { method: "PATCH", body: { name: current.name, params: draft } }),
    () => onApply(draft),
  );
  const remove = () => current && run(
    () => api(`/finance/saved-filters/${current.id}`, { method: "DELETE" }),
    () => onApply(filter),
  );

  const emptyDraft = isEmptyFilter(draft);
  const changed = current && !sameFilter(current.params, draft);

  return (
    <Sheet title="Filter transaksi" onClose={onClose}>
      <fieldset className="tf-group">
        <legend>Waktu</legend>
        <div className="tf-opts">
          <button type="button" className="chip" aria-pressed={draft.scope === "period"} onClick={() => set({ scope: "period" })}>Periode yang dibuka</button>
          <button type="button" className="chip" aria-pressed={draft.scope === "all"} onClick={() => set({ scope: "all" })}>Semua waktu</button>
        </div>
      </fieldset>

      <fieldset className="tf-group">
        <legend>Jenis</legend>
        <div className="tf-opts">
          {(["", "expense", "income", "transfer"] as TxnKind[]).map((k) => (
            <button key={k || "all"} type="button" className="chip" aria-pressed={draft.kind === k} onClick={() => set({ kind: k })}>
              {k ? kindLabel[k] : "Semua"}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="tf-two">
        <label className="field-label">Wallet
          <select className="field" value={draft.account_id ?? ""} onChange={(e) => set({ account_id: e.target.value || null })}>
            <option value="">Semua wallet</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="field-label">Kategori
          <CategorySelect categories={lookup.categories} value={draft.category_id} onChange={(v) => set({ category_id: v })} />
        </label>
      </div>

      {lookup.tags.length > 0 && (
        <fieldset className="tf-group">
          <legend>Tag</legend>
          <p className="field-hint">Ketuk sekali untuk yang punya tag itu, ketuk lagi untuk mengecualikannya.</p>
          <div className="tf-opts">
            {lookup.tags.map((t) => {
              const st = tagState(draft, t.id);
              return (
                <button key={t.id} type="button" className="tf-tag" data-state={st} onClick={() => setDraft((d) => cycleTag(d, t.id))}
                  aria-label={`#${t.name}: ${st === "with" ? "hanya yang punya" : st === "without" ? "dikecualikan" : "tidak dipakai"}`}>
                  <i aria-hidden="true">{st === "with" ? "+" : st === "without" ? "−" : "#"}</i><span className="tf-tag-name">{t.name}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {error && <p className="field-error" role="alert">{error}</p>}

      <div className="tf-actions">
        <button type="button" className="ghost-btn" onClick={() => setDraft({ ...emptyFilter, q: draft.q })}>Kosongkan</button>
        <button type="button" className="primary-btn" onClick={() => onApply(draft)}>Tampilkan</button>
      </div>

      <div className="tf-save">
        {current ? (
          <>
            <p className="field-hint">Ini filter tersimpan <b>{current.name}</b>.</p>
            <div className="tf-opts">
              {changed && !emptyDraft && <button type="button" className="chip" disabled={busy} onClick={update}>Perbarui {current.name}</button>}
              <button type="button" className="chip tf-danger" disabled={busy} onClick={remove}>Hapus {current.name}</button>
            </div>
          </>
        ) : (
          <label className="field-label">Simpan sebagai filter
            <div className="tf-row">
              <input className="field" value={name} maxLength={40} placeholder="Misalnya: Tanpa date" onChange={(e) => setName(e.target.value)} />
              <button type="button" className="chip" style={{ height: 48 }} disabled={busy || emptyDraft || !name.trim()} onClick={save}>Simpan</button>
            </div>
          </label>
        )}
      </div>
    </Sheet>
  );
}
