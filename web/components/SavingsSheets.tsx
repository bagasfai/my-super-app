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
import { useT } from "@/lib/i18n";

const firstError = (e: unknown) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : String(e));
const digitsOnly = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
const toInt = (v: string) => parseInt(v || "0", 10);
const COLORS = ["ube", "sky", "pandan", "gula", "rose"] as const;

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
  const t = useT();
  const { saved, due } = goalBar(g);
  return (
    <div className="gbar" style={{ height, ["--g" as string]: swatch(g.color) }} role="img"
      aria-label={t.goalsheet.savedAria(Math.round(saved), Math.round(due))}>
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
  const t = useT();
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
        onSaved(archived ? t.goalsheet.archivedT(editing.name) : archived === false ? t.goalsheet.restored(editing.name) : t.goalsheet.saved);
      } else {
        await api("/finance/goals", { method: "POST", body });
        onSaved(t.goalsheet.created(name.trim()));
      }
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const acc = holders.find((a) => a.id === accId);
  return (
    <Sheet title={editing ? t.goalsheet.edit : t.goalsheet.new} onClose={onClose}>
      <label className="field-label">{t.goalsheet.forWhat}
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t.goalsheet.forWhatPh} />
      </label>
      <div className="field-label" role="radiogroup" aria-label={t.goalsheet.color}>{t.goalsheet.color}
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={t.common.colors[c]}
              style={{ background: swatch(c) }} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <MoneyField label={t.goalsheet.target} value={target} onChange={setTarget} />
      <label className="field-label">{t.goalsheet.keptIn}
        <select className="field" value={accId} onChange={(e) => setAccId(e.target.value)} disabled={!!editing && editing.saved !== 0}>
          <option value="">{t.goalsheet.pickAccount}</option>
          {holders.map((a) => <option key={a.id} value={a.id}>{t.goalsheet.balanceOf(a.name, num(a.balance))}</option>)}
        </select>
        {editing && editing.saved !== 0 && <span className="field-hint">{t.goalsheet.lockedAcc}</span>}
      </label>
      {!editing && (
        <MoneyField label={t.goalsheet.already} value={saved} onChange={setSaved} placeholder={t.goalsheet.alreadyPh}
          hint={acc ? <span className="field-hint">{t.goalsheet.takenFrom(acc.name)}</span> : undefined} />
      )}
      <label className="field-label">{t.goalsheet.targetDate}
        <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <MoneyField label={t.goalsheet.perPayday} value={per} onChange={setPer} placeholder={t.goalsheet.optional}
        hint={
          editing && editing.suggested_per_period > 0 && editing.suggested_per_period !== toInt(per) ? (
            <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setPer(String(editing.suggested_per_period))}>
              {t.goalsheet.onTime(num(editing.suggested_per_period))}
            </button>
          ) : <span className="field-hint">{t.goalsheet.heldBack}</span>
        } />
      {error && <div className="field-error" role="alert">{error}</div>}
      <button className="primary-btn" onClick={() => save()} disabled={busy || !name.trim() || !toInt(target) || !accId}>
        {editing ? t.common.save : t.goalsheet.create}
      </button>
      {editing && (
        editing.archived ? (
          <button className="link-btn" style={{ alignSelf: "center" }} onClick={() => save(false)} disabled={busy}>{t.goalsheet.useAgain}</button>
        ) : confirmArchive ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1, fontSize: 14 }}>{t.goalsheet.confirmArchive(editing.account_name)}</span>
            <button className="chip" onClick={() => setConfirmArchive(false)}>{t.common.cancel}</button>
            <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={() => save(true)} disabled={busy}>{t.goalsheet.archive}</button>
          </div>
        ) : (
          <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmArchive(true)}>{t.goalsheet.archiveGoal}</button>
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
  const t = useT();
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
      onSaved(dir === "in" ? t.goalsheet.putIn(num(toInt(amount)), goal.name) : t.goalsheet.takeOut(num(toInt(amount)), goal.name));
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const undo = async (a: Allocation) => {
    setBusy(true);
    try {
      await api(`/finance/goals/${goal.id}/allocations/${a.id}`, { method: "DELETE" });
      onSaved(a.amount > 0 ? t.goalsheet.undoIn : t.goalsheet.undoOut);
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  const verb = dir === "in" ? t.goalsheet.setAside : t.goalsheet.take;
  return (
    <Sheet title={goal.name} onClose={onClose}>
      <div>
        <div className="disp tn" style={{ display: "flex", alignItems: "baseline", gap: 6, letterSpacing: "-0.03em" }}>
          <span style={{ fontSize: 34, fontWeight: 800, color: goal.saved < 0 ? "var(--out-ink)" : undefined }}>{goal.saved < 0 ? "−" : ""}{num(goal.saved)}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: "var(--muted)" }}>{t.goalsheet.of(num(goal.target_amount))}</span>
        </div>
        <div style={{ marginTop: 10 }}><GoalBar g={goal} /></div>
        <p className="field-hint" style={{ marginTop: 8 }}>{t.goalsheet.keptAt(goalPlan(goal), goal.account_name)}</p>
      </div>

      {!goal.archived && (
        <>
          <div className="kind-tabs" role="radiogroup" aria-label={t.goalsheet.direction}>
            <button type="button" role="radio" aria-checked={dir === "in"} onClick={() => switchDir("in")}>{t.goalsheet.setAside}</button>
            <button type="button" role="radio" aria-checked={dir === "out"} onClick={() => switchDir("out")}>{t.goalsheet.take}</button>
          </div>
          <MoneyField label={t.goalsheet.amount} value={amount} onChange={setAmount} />
          <label className="field-label">{dir === "in" ? t.goalsheet.moneyFrom : t.goalsheet.moneyTo}
            <select className="field" value={accId} onChange={(e) => setAccId(e.target.value)}>
              {others.map((a) => <option key={a.id} value={a.id}>{dir === "in" ? t.goalsheet.moveFrom(a.name) : t.goalsheet.moveTo(a.name)}</option>)}
              <option value="">{dir === "in" ? t.goalsheet.alreadyIn(goal.account_name) : t.goalsheet.leaveIn(goal.account_name)}</option>
            </select>
            <span className="field-hint">
              {accId
                ? t.goalsheet.asTransfer((dir === "in" ? goal.account_name : others.find((a) => a.id === accId)?.name) ?? "")
                : dir === "in" ? t.goalsheet.markOnly : t.goalsheet.unmarkOnly}
            </span>
          </label>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" onClick={submit} disabled={busy || !toInt(amount)}>
            {toInt(amount) ? `${verb} Rp${num(toInt(amount))}` : verb}
          </button>
        </>
      )}

      <section aria-label={t.goalsheet.history}>
        <h3 className="sheet-sub">{t.goalsheet.history}</h3>
        {hist === null && <p className="field-hint">{t.goalsheet.loading}</p>}
        {hist?.length === 0 && <p className="field-hint">{t.goalsheet.none}</p>}
        <ul className="hist">
          {hist?.map((a) => (
            <li key={a.id}>
              <span className="hist-date tn">{shortDate(a.date)}</span>
              <span className="hist-what">{a.note ?? `${a.amount > 0 ? t.goalsheet.putInH : t.goalsheet.takenH}${a.moved ? "" : t.goalsheet.noTransfer}`}</span>
              <span className="hist-amt tn" data-dir={a.amount > 0 ? "in" : "out"}>{a.amount > 0 ? "+" : "−"}{num(a.amount)}</span>
              {!a.from_event && <button className="link-btn" onClick={() => undo(a)} disabled={busy} aria-label={t.goalsheet.undoAria(a.note ?? "", shortDate(a.date))}>{t.goalsheet.undo}</button>}
            </li>
          ))}
        </ul>
      </section>
      <button className="link-btn" style={{ alignSelf: "center" }} onClick={onEdit}>{t.goalsheet.edit}</button>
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
  const t = useT();
  const [form, setForm] = useState(!editing);
  const [name, setName] = useState(editing?.name ?? "");
  const [start, setStart] = useState(editing?.start_date ?? today);
  const [end, setEnd] = useState(editing?.end_date ?? today);
  const [goalId, setGoalId] = useState(editing?.goal_id ?? "");
  const [lines, setLines] = useState<LineDraft[]>(
    editing ? editing.lines.filter((l) => l.id).map(draft) : t.eventsheet.defaultLines.map((name) => draft({ name, amount: 0, category_id: null })),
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
        onSaved(t.eventsheet.saved);
      } else {
        await api("/finance/events", { method: "POST", body });
        onSaved(t.eventsheet.created(name.trim()));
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
      onSaved(t.eventsheet.deleted(editing.name));
    } catch (e) {
      setError(firstError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={editing ? editing.name : t.eventsheet.new} onClose={onClose}>
      {editing && !form && (
        <>
          <div className="disp tn" style={{ display: "flex", alignItems: "baseline", gap: 6, letterSpacing: "-0.03em" }}>
            <span style={{ fontSize: 34, fontWeight: 800, color: editing.spent > editing.budget ? "var(--out-ink)" : undefined }}>{num(editing.spent)}</span>
            <span style={{ fontSize: 15, fontWeight: 700, color: "var(--muted)" }}>{t.eventsheet.of(num(editing.budget))}</span>
          </div>
          <p className="field-hint">
            {editing.goal_name ? t.eventsheet.fromGoal(editing.goal_name)
              : editing.reserved > 0 ? t.eventsheet.reserved(num(editing.reserved)) : t.eventsheet.noReserve}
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
          <p className="field-hint">{t.eventsheet.howTo}</p>
          <button className="ghost-btn" onClick={() => setForm(true)}>{t.eventsheet.edit}</button>
        </>
      )}

      {form && (
        <>
          <label className="field-label">{t.eventsheet.name}
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t.eventsheet.namePh} />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="field-label">{t.eventsheet.start}
              <input className="field" type="date" value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} />
            </label>
            <label className="field-label">{t.eventsheet.end}
              <input className="field" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <label className="field-label">{t.eventsheet.fundFrom}
            <select className="field" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">{t.eventsheet.monthly}</option>
              {goals.filter((g) => !g.archived).map((g) => <option key={g.id} value={g.id}>{t.eventsheet.goal(g.name, num(g.saved))}</option>)}
            </select>
          </label>
          <div className="field-label">{t.eventsheet.lines}
            <div className="ev-edit">
              {lines.map((l, i) => (
                <div key={l.key} className="ev-edit-row">
                  <input className="field" aria-label={t.eventsheet.lineName(i + 1)} value={l.name} maxLength={40} placeholder={t.eventsheet.linePh} onChange={(e) => set(l.key, { name: e.target.value })} />
                  <input className="field tn" aria-label={t.eventsheet.lineAmount(i + 1)} inputMode="numeric" placeholder="0"
                    value={l.amount ? num(toInt(l.amount)) : ""} onChange={(e) => set(l.key, { amount: digitsOnly(e.target.value) })} />
                  <select className="field" aria-label={t.eventsheet.lineCat(i + 1)} value={l.category_id} onChange={(e) => set(l.key, { category_id: e.target.value })}>
                    <option value="">{t.eventsheet.otherCat}</option>
                    {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" className="sheet-close" aria-label={t.eventsheet.lineDel(i + 1)} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Close /></button>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button type="button" className="link-btn" onClick={() => setLines((ls) => [...ls, draft()])}>{t.eventsheet.addLine}</button>
                <span className="tn" style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{t.eventsheet.total(num(total))}</span>
              </div>
            </div>
          </div>
          {error && <div className="field-error" role="alert">{error}</div>}
          <button className="primary-btn" onClick={save} disabled={busy || !name.trim() || !start}>{editing ? t.common.save : t.eventsheet.create}</button>
          {editing && (
            confirmDelete ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ flex: 1, fontSize: 14 }}>{t.eventsheet.confirmDelete}</span>
                <button className="chip" onClick={() => setConfirmDelete(false)}>{t.common.cancel}</button>
                <button className="chip" style={{ background: "var(--rose)", color: "var(--on-pastel)" }} onClick={remove} disabled={busy}>{t.common.delete}</button>
              </div>
            ) : (
              <button className="link-btn" style={{ alignSelf: "center", color: "var(--out-ink)" }} onClick={() => setConfirmDelete(true)}>{t.eventsheet.deleteEvent}</button>
            )
          )}
        </>
      )}
    </Sheet>
  );
}
