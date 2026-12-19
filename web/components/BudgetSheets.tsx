"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Budget, BudgetLine, BudgetPlan, Category, Tag } from "@/lib/types";
import { num } from "@/lib/format";
import { Sheet } from "./Sheet";
import { useT } from "@/lib/i18n";

const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="switch-row">
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="switch-label">{label}</span>
        <span className="switch-hint">{hint}</span>
      </span>
      <span className="switch" aria-hidden="true"><span /></span>
    </button>
  );
}

/** Add or edit one budget line: its allowance, which categories and tags feed it, and how it behaves. */
export function LineSheet({ planId, periodId, line, plan, categories, tags, onClose, onSaved }: {
  planId: string;
  /** Set for the current period, so a Rutin line can be marked paid in it. */
  periodId?: string;
  line?: BudgetLine & { settled?: boolean };
  plan?: BudgetPlan;
  categories: Category[];
  tags: Tag[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(line?.name ?? "");
  const [amount, setAmount] = useState(line ? String(line.amount || "") : "");
  const [routine, setRoutine] = useState(line?.reserve_remaining ?? false);
  const [rollover, setRollover] = useState(line?.rollover ?? false);
  const [settled, setSettled] = useState(line?.settled ?? false);
  const [cats, setCats] = useState<string[]>(line?.category_ids ?? []);
  const [tagIds, setTagIds] = useState<string[]>(line?.tag_ids ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const takenBy = new Map<string, string>();
  for (const other of plan?.lines ?? []) {
    if (other.id === line?.id) continue;
    for (const c of other.category_ids) takenBy.set(c, other.name);
    for (const t of other.tag_ids) takenBy.set(t, other.name);
  }
  const expense = categories.filter((c) => c.kind === "expense" && !c.archived);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      name, amount: parseInt(amount || "0", 10), reserve_remaining: routine, rollover,
      category_ids: cats, tag_ids: tagIds,
    };
    try {
      if (line) await api(`/finance/budget-lines/${line.id}`, { method: "PATCH", body });
      else await api(`/finance/budget-plans/${planId}/lines`, { method: "POST", body });
      const paidNow = line && periodId && settled !== !!line.settled;
      if (paidNow) await api(`/finance/periods/${periodId}/settled-lines/${line.id}`, { method: settled ? "PUT" : "DELETE" });
      onSaved(paidNow && settled ? t.budget.markedPaid(name.trim()) : line ? t.budget.saved(name.trim()) : t.budget.added(name.trim()));
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!line) return;
    setBusy(true);
    try {
      await api(`/finance/budget-lines/${line.id}`, { method: "DELETE" });
      onSaved(t.budget.deleted(line.name));
    } catch (err) {
      setError(firstError(err));
      setBusy(false);
    }
  };

  const chip = (id: string, label: string, on: boolean, onClick: () => void, color: string) => {
    const owner = takenBy.get(id);
    return (
      <button type="button" key={id} className="chip" aria-pressed={on} disabled={!!owner} onClick={onClick}
        title={owner ? t.budget.alreadyIn(owner) : undefined}
        style={{ background: on ? `var(--${color})` : "var(--field)", opacity: owner ? 0.45 : 1 }}>
        {label}{owner && owner !== label ? t.budget.inOwner(owner) : ""}
      </button>
    );
  };

  return (
    <Sheet title={line ? line.name : t.budget.newLine} onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">{t.budget.name}
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.budget.namePh} required maxLength={40} />
        </label>
        <label className="field-label">{t.budget.allowance}
          <input className="field tn" inputMode="numeric" value={amount ? num(parseInt(amount, 10)) : ""} onChange={(e) => setAmount(digitsOnly(e.target.value))} placeholder="0" />
        </label>

        <div className="field-label" role="group" aria-label={t.budget.catsGroup}>{t.budget.catsLabel}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {expense.flatMap((c) => [
              chip(c.id, c.children?.length ? t.budget.all(c.name) : c.name, cats.includes(c.id), () => toggle(cats, setCats, c.id), c.color ?? "ube"),
              ...(c.children ?? []).filter((ch) => !ch.archived && (!ch.system_key || ch.system_key === "admin_fee"))
                .map((ch) => chip(ch.id, `${c.name} › ${ch.name}`, cats.includes(ch.id), () => toggle(cats, setCats, ch.id), ch.color ?? c.color ?? "ube")),
            ])}
          </div>
        </div>

        {tags.length > 0 && (
          <div className="field-label" role="group" aria-label="Tag">{t.budget.tagsLabel}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {tags.map((tg) => chip(tg.id, `#${tg.name}`, tagIds.includes(tg.id), () => toggle(tagIds, setTagIds, tg.id), tg.color ?? "sky"))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Toggle on={routine} onChange={setRoutine} label={t.budget.routineLabel}
            hint={t.budget.routineHint} />
          <Toggle on={rollover} onChange={setRollover} label={t.budget.rollover}
            hint={t.budget.rolloverHint} />
          {line && periodId && routine && (
            <Toggle on={settled} onChange={setSettled} label={t.budget.settledLabel} hint={t.budget.settledHint} />
          )}
        </div>

        {error && <div className="field-error" role="alert">{error}</div>}
        <button className="primary-btn" type="submit" disabled={busy || !name.trim()}>{busy ? t.common.saving : line ? t.common.save : t.budget.addLine}</button>

        {line && (
          confirmDelete ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ flex: 1, fontSize: 14 }}>{t.budget.confirmDelete(line.name)}</span>
              <button type="button" className="chip" onClick={() => setConfirmDelete(false)}>{t.common.cancel}</button>
              <button type="button" className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>{t.common.delete}</button>
            </div>
          ) : (
            <button type="button" className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>{t.budget.deleteLine}</button>
          )
        )}
      </form>
    </Sheet>
  );
}

/** "Atur": pick the plan this period uses, make one the default, or start a new plan. */
export function PlanSheet({ budget, onClose, onSaved }: { budget: Budget; onClose: () => void; onSaved: (msg: string) => void }) {
  const t = useT();
  const [creating, setCreating] = useState(budget.plans.length === 0);
  const [name, setName] = useState(budget.plans.length === 0 ? t.budget.defaultName : "");
  const [copy, setCopy] = useState(budget.plan != null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const pickPlan = (p: BudgetPlan) =>
    run(() => api(`/finance/periods/${budget.period_id}`, { method: "PATCH", body: { plan_id: p.id } }), t.budget.periodUses(p.name));
  const makeDefault = (p: BudgetPlan) =>
    run(() => api(`/finance/budget-plans/${p.id}`, { method: "PATCH", body: { is_default: true } }), t.budget.nowDefault(p.name));
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const p = await api<BudgetPlan>("/finance/budget-plans", {
        method: "POST", body: { name, copy_from: copy && budget.plan ? budget.plan.id : null },
      });
      if (budget.plan) await api(`/finance/periods/${budget.period_id}`, { method: "PATCH", body: { plan_id: p.id } });
    }, t.budget.planMade(name.trim()));
  };

  return (
    <Sheet title={t.budget.plansTitle} onClose={onClose}>
      {budget.plans.length > 0 && (
        <div role="radiogroup" aria-label={t.budget.planForPeriod} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {budget.plans.map((p) => {
            const active = budget.plan?.id === p.id;
            return (
              <div key={p.id} className="plan-row" data-active={active}>
                <button type="button" role="radio" aria-checked={active} disabled={busy || active} onClick={() => pickPlan(p)} className="plan-pick">
                  <span className="plan-dot" aria-hidden="true" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="plan-name">{p.name}</span>
                    <span className="plan-sub tn">{t.budget.linesAllowance(p.lines.length, num(p.total))}</span>
                  </span>
                </button>
                {p.is_default
                  ? <span className="plan-tag">{t.budget.default}</span>
                  : <button type="button" className="link-btn plan-tag" disabled={busy} onClick={() => makeDefault(p)}>{t.budget.makeDefault}</button>}
              </div>
            );
          })}
          <p style={{ margin: "4px 2px 0", fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
            {t.budget.onlyThisPeriod}
          </p>
        </div>
      )}

      {creating ? (
        <form onSubmit={create} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: budget.plans.length ? 8 : 0 }}>
          <label className="field-label">{t.budget.newPlanName}
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.budget.newPlanPh} required maxLength={40} autoFocus />
          </label>
          {budget.plan && (
            <Toggle on={copy} onChange={setCopy} label={t.budget.copyFrom(budget.plan.name)} hint={t.budget.copyHint} />
          )}
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" type="submit" disabled={busy || !name.trim()}>{busy ? t.common.saving : t.budget.makePlan}</button>
        </form>
      ) : (
        <>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button type="button" className="ghost-btn" style={{ alignSelf: "center", marginTop: 4 }} onClick={() => setCreating(true)}>{t.budget.newPlan}</button>
        </>
      )}
    </Sheet>
  );
}
