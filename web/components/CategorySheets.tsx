"use client";

import { useState } from "react";
import type { Category } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import { Sheet } from "./Sheet";
import { Glyph, iconGroups } from "./Icons";
import { swatch } from "./CategoryBadge";
import { useT } from "@/lib/i18n";

type Kind = "expense" | "income";

export const palette = ["rose", "gula", "sky", "pandan", "ube"];

const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));

export function CategorySheet({ editing, kind: initialKind, parentId, groups, onClose, onSaved }: {
  editing?: Category;
  kind: Kind;
  parentId?: string | null;
  groups: Category[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const t = useT();
  const parent = groups.find((g) => g.id === (editing?.parent_id ?? parentId));
  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<Kind>(editing?.kind ?? initialKind);
  const [group, setGroup] = useState<string>(editing?.parent_id ?? parentId ?? "");
  const [color, setColor] = useState(editing?.color ?? parent?.color ?? (initialKind === "income" ? "pandan" : "rose"));
  const [icon, setIcon] = useState(editing?.icon ?? (initialKind === "income" ? "banknote" : "shapes"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const kindGroups = groups.filter((g) => g.kind === kind && !g.archived);
  const system = !!editing?.system_key;
  const hasChildren = !!editing?.children?.some((c) => !c.archived);
  const iconLabel = t.icons.names[icon];

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await api(`/finance/categories/${editing.id}`, { method: "PATCH", body: { name: name.trim(), icon, color } });
        onSaved(t.category.saved(name.trim()));
      } else {
        await api("/finance/categories", {
          method: "POST",
          body: { name: name.trim(), kind, icon, color, parent_id: group || null, sort_order: 999 },
        });
        onSaved(t.category.added(name.trim()));
      }
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ archived: boolean }>(`/finance/categories/${editing.id}`, { method: "DELETE" });
      onSaved(r.archived ? t.category.archivedT(editing.name) : t.category.deleted(editing.name));
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <Sheet title={editing ? t.category.edit : t.category.new} onClose={onClose}>
      <div className="cat-preview">
        <span className="cat-preview-badge" style={{ background: swatch(color) }}>
          <Glyph key={icon} name={icon} size={30} />
        </span>
        <span className="cat-preview-text">
          <b>{name.trim() || t.category.namePh}</b>
          <small>{[t.category.kind[kind], kindGroups.find((g) => g.id === group)?.name].filter(Boolean).join(t.category.inGroup)}</small>
        </span>
      </div>

      <label className="field-label">{t.category.name}
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
          placeholder={kind === "expense" ? t.category.phExpense : t.category.phIncome} autoFocus={!editing} />
      </label>

      {!editing && (
        <>
          <div className="field-label">{t.category.type}
            <div className="kind-tabs" role="radiogroup" aria-label={t.category.type}>
              {(["expense", "income"] as Kind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k}
                  onClick={() => { setKind(k); setGroup(""); }}>
                  {t.category.kind[k]}
                </button>
              ))}
            </div>
          </div>
          {kindGroups.length > 0 && (
            <label className="field-label">{t.category.group}
              <select className="field" value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">{t.category.noGroup}</option>
                {kindGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}

      <div className="field-label" id="lbl-color">{t.category.color}
        <div className="swatches" role="radiogroup" aria-labelledby="lbl-color">
          {palette.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={color === p} aria-label={t.common.colors[p]}
              style={{ background: swatch(p) }} onClick={() => setColor(p)} />
          ))}
        </div>
      </div>

      <div className="field-label" id="lbl-icon">
        <span>{t.category.icon}{iconLabel ? <span className="icon-now">: {iconLabel}</span> : null}</span>
        <div className="icon-grid" role="radiogroup" aria-labelledby="lbl-icon">
          {iconGroups.map((g) => (
            <div key={g.key} className="icon-group">
              <span className="icon-group-label">{t.icons.groups[g.key]}</span>
              <div className="icon-cells">
                {g.icons.map(({ key, Icon }) => (
                  <button key={key} type="button" role="radio" aria-checked={icon === key} aria-label={t.icons.names[key]} title={t.icons.names[key]}
                    className="icon-cell" style={icon === key ? { background: swatch(color) } : undefined}
                    onClick={() => setIcon(key)}>
                    <Icon size={20} strokeWidth={2} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" onClick={save} disabled={busy || !name.trim()}>
        {editing ? t.category.save : t.category.addCat}
      </button>

      {editing && !system && (
        hasChildren ? (
          <p className="set-note" style={{ margin: 0, textAlign: "center" }}>
            {t.category.hasKids}
          </p>
        ) : confirmDelete ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>
              {t.category.confirmDelete(editing.name)}
            </span>
            <button className="chip" onClick={() => setConfirmDelete(false)}>{t.common.cancel}</button>
            <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>{t.common.delete}</button>
          </div>
        ) : (
          <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>
            {t.category.deleteCat}
          </button>
        )
      )}
      {system && (
        <p className="set-note" style={{ margin: 0, textAlign: "center" }}>
          {t.category.systemNote}
        </p>
      )}
    </Sheet>
  );
}
