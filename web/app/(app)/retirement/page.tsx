"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { dec, longToday, num } from "@/lib/format";
import { duration, monthYear, planFire, rpWords, type FirePlanResult } from "@/lib/fire";
import { keys, useFire, useGoals, useTags } from "@/lib/queries";
import type { FirePlan, FireView } from "@/lib/types";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { ChevronLeft } from "@/components/Icons";
import { Loading, SkelCards, SkelChart, SkelChips, SkelHero } from "@/components/Skeleton";
import { tr, useT } from "@/lib/i18n";

type Draft = Omit<FirePlan, "saved">;
type Mode = "when" | "need";

const EMERGENCY_MONTHS = 6;

function toDraft(p: FirePlan): Draft {
  return {
    age: p.age, target_age: p.target_age, return_pct: p.return_pct, inflation_pct: p.inflation_pct,
    monthly_contribution: p.monthly_contribution, monthly_spend: p.monthly_spend,
    exclude_tags: p.exclude_tags, emergency_goal_id: p.emergency_goal_id,
  };
}

export default function RetirementPage() {
  const t = useT();
  const qc = useQueryClient();
  const fireQ = useFire();
  const tags = useTags().data?.tags ?? [];
  const goals = useGoals().data?.goals.filter((g) => !g.archived) ?? [];
  const v = fireQ.data;

  const [edited, setDraft] = useState<Draft | null>(null);
  const [mode, setMode] = useState<Mode>("when");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [fields, setFields] = useState<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draft = edited ?? (v ? toDraft(v.plan) : null);

  function change(patch: Partial<Draft>, now = false) {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), now ? 0 : 700);
  }

  async function save(d: Draft) {
    if (d.age !== null && d.target_age <= d.age) {
      setFields({ target_age: t.fire.ageAfter });
      return;
    }
    setStatus("saving");
    try {
      const out = await api<FireView>("/finance/fire", { method: "PUT", body: d });
      qc.setQueryData(keys.fire, out);
      setFields({});
      setStatus("saved");
    } catch (e) {
      setStatus("error");
      if (e instanceof ApiError) setFields(e.fields);
    }
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const data = v?.data;
  const spend = draft?.monthly_spend ?? data?.avg_spend ?? 0;
  const contribution = draft?.monthly_contribution ?? data?.suggested_contribution ?? 0;
  const result = useMemo<FirePlanResult | null>(() => {
    if (!v || !draft || draft.age === null || spend <= 0) return null;
    return planFire({
      today: v.today, age: draft.age, targetAge: Math.max(draft.target_age, draft.age + 1),
      returnPct: draft.return_pct, inflationPct: draft.inflation_pct,
      monthlySpend: spend, contribution, invested: Math.max(data!.invested, 0),
    });
  }, [v, draft, spend, contribution, data]);

  return (
    <main className="screen no-fab" data-page="retirement">
      <header className="topbar">
        <div className="topbar-date">{v ? longToday(v.today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <div className="fire-titlebar">
        <Link href="/savings" className="icon-btn" aria-label={t.fire.back}><ChevronLeft /></Link>
        <h1 className="disp page-title">{t.fire.title}</h1>
        <span className="fire-status" role="status">
          {status === "saving" ? t.fire.saving : status === "saved" ? t.fire.saved : status === "error" ? t.fire.notSaved : ""}
        </span>
      </div>

      {fireQ.error && fireQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{fireQ.error.message}</span>
          <button className="chip" onClick={() => fireQ.refetch()}>{t.common.retry}</button>
        </div>
      )}

      {fireQ.isPending && (
        <div className="desk">
          <div className="desk-aside"><Loading><SkelChips n={2} /><SkelHero meter={false} /><SkelChart /></Loading></div>
          <div className="desk-main"><Loading><SkelCards n={3} /><SkelCards n={3} /></Loading></div>
        </div>
      )}
      {v && draft && data && (
        <div className="desk">
          <div className="desk-aside">
            <section className="fire-hero" aria-live="polite">
              <div className="fire-mode" role="group" aria-label={t.fire.calc}>
                <button className="chip" aria-pressed={mode === "when"} onClick={() => setMode("when")}>{t.fire.when}</button>
                <button className="chip" aria-pressed={mode === "need"} onClick={() => setMode("need")}>{t.fire.atAge(draft.target_age)}</button>
              </div>
              <Headline mode={mode} draft={draft} result={result} spend={spend} contribution={contribution} />
            </section>
            {result && <Trajectory result={result} targetAge={draft.target_age} mode={mode} />}
            {result && (
              <p className="fire-foot">
                {t.fire.foot1(num(result.target))}{t.fire.foot2}
              </p>
            )}
          </div>

          <div className="desk-main">
            <section className="fire-sec" aria-labelledby="h-you">
              <h2 id="h-you" className="disp">{t.fire.you}</h2>
              <div className="fire-grid">
                <label className="field-label">{t.fire.ageNow}
                  <input className="field tn" inputMode="numeric" value={draft.age ?? ""} placeholder="28"
                    aria-invalid={!!fields.age}
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); change({ age: Number.isNaN(n) ? null : n }); }} />
                  {fields.age && <span className="field-error">{fields.age}</span>}
                </label>
                <label className="field-label">{t.fire.retireAt}
                  <input className="field tn" inputMode="numeric" value={draft.target_age || ""} placeholder="45"
                    aria-invalid={!!fields.target_age}
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); change({ target_age: Number.isNaN(n) ? 0 : n }); }} />
                  {fields.target_age && <span className="field-error">{fields.target_age}</span>}
                </label>
              </div>
            </section>

            <section className="fire-sec" aria-labelledby="h-month">
              <h2 id="h-month" className="disp">{t.fire.perMonth}</h2>
              <div className="fire-grid">
                <MoneyInput label={t.fire.spending} value={draft.monthly_spend} fallback={data.avg_spend}
                  error={fields.monthly_spend}
                  hint={data.days > 0
                    ? t.fire.spendHint(data.days, num(data.avg_spend))
                    : t.fire.noTxn}
                  onChange={(n) => change({ monthly_spend: n })} />
                <MoneyInput label={t.fire.contribution} value={draft.monthly_contribution} fallback={data.suggested_contribution}
                  error={fields.monthly_contribution}
                  hint={t.fire.contribHint(num(data.suggested_contribution))}
                  onChange={(n) => change({ monthly_contribution: n })} />
              </div>
              {data.days > 0 && data.days < 90 && (
                <p className="fire-note">{t.fire.fewDays(data.days)}</p>
              )}
              {tags.length > 0 && (
                <div className="report-filter fire-tags" role="group" aria-label={t.fire.skipTags}>
                  <span>{t.fire.without}</span>
                  {tags.map((tg) => {
                    const on = draft.exclude_tags.includes(tg.id);
                    return (
                      <button key={tg.id} className="chip" aria-pressed={on}
                        onClick={() => change({ exclude_tags: on ? draft.exclude_tags.filter((x) => x !== tg.id) : [...draft.exclude_tags, tg.id] }, true)}>
                        #{tg.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="fire-sec" aria-labelledby="h-assume">
              <h2 id="h-assume" className="disp">{t.fire.assume}</h2>
              <Slider label={t.fire.returnPct} value={draft.return_pct} min={0} max={15} step={0.5}
                onChange={(n) => change({ return_pct: n })} />
              <Slider label={t.fire.inflation} value={draft.inflation_pct} min={0} max={10} step={0.5}
                onChange={(n) => change({ inflation_pct: n })} />
              <p className="fire-note">{t.fire.notAdvice}</p>
            </section>

            <Waterfall v={v} draft={draft} spend={spend} goals={goals.map((g) => ({ id: g.id, name: g.name }))}
              onGoal={(id) => change({ emergency_goal_id: id }, true)} />
          </div>
        </div>
      )}
    </main>
  );
}

function Headline({ mode, draft, result, spend, contribution }: {
  mode: Mode; draft: Draft; result: FirePlanResult | null; spend: number; contribution: number;
}) {
  const t = useT();
  if (draft.age === null) {
    return <><p className="fire-say disp">{t.fire.fillAge}</p><p className="fire-sub">{t.fire.fillAgeSub}</p></>;
  }
  if (spend <= 0 || !result) {
    return <><p className="fire-say disp">{t.fire.fillSpend}</p><p className="fire-sub">{t.fire.fillSpendSub}</p></>;
  }
  if (mode === "need") {
    const diff = result.required - contribution;
    if (result.required === 0) {
      return <><p className="fire-say disp">{t.fire.noMore(draft.target_age)}</p>
        <p className="fire-sub">{t.fire.noMoreSub}</p></>;
    }
    return (
      <>
        <p className="fire-say disp">{t.fire.needPre}<span className="tn">Rp{num(result.required)}</span>{t.fire.needPost(draft.target_age)}</p>
        <p className="fire-sub tn">
          {Math.abs(diff) < 1000 ? t.fire.same
            : diff > 0 ? t.fire.more(num(diff)) : t.fire.less(num(diff))}
        </p>
      </>
    );
  }
  if (result.months === 0) {
    return <><p className="fire-say disp">{t.fire.already}</p>
      <p className="fire-sub">{t.fire.alreadySub}</p></>;
  }
  if (result.months === null) {
    return <><p className="fire-say disp">{t.fire.notReach}</p>
      <p className="fire-sub">{t.fire.notReachSub(draft.target_age)}</p></>;
  }
  return (
    <>
      <p className="fire-say disp">{t.fire.canPre}<span className="tn">{result.fireAge}</span>{t.fire.canPost}</p>
      <p className="fire-sub tn">
        {t.fire.canSub(monthYear(result.fireDate!), duration(result.months), rpWords(result.nominalTarget!))}
      </p>
    </>
  );
}

function bigRp(n: number): string {
  const f = tr().fire;
  if (n >= 1e9) return f.bil(dec(n / 1e9));
  if (n >= 1e6) return f.mil(String(Math.round(n / 1e6)));
  return n > 0 ? f.k(String(Math.round(n / 1e3))) : "0";
}

/** The pile by age as a rising hill; it is done where it meets the dashed FIRE line. */
function Trajectory({ result, targetAge, mode }: { result: FirePlanResult; targetAge: number; mode: Mode }) {
  const t = useT();
  const W = 400, H = 200, L = 44, B = 24, T = 14;
  const s = result.series;
  const a0 = s[0].age, a1 = s[s.length - 1].age;
  const top = Math.max(result.target * 1.15, ...s.map((p) => p.value)) || 1;
  const yMax = Math.min(top, result.target * 2.2) || 1;
  const x = (age: number) => L + ((age - a0) / Math.max(a1 - a0, 1)) * (W - L - 6);
  const y = (val: number) => T + (1 - Math.min(val, yMax) / yMax) * (H - T - B);
  const line = s.map((p, i) => `${i ? "L" : "M"}${x(p.age).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(a1).toFixed(1)},${H - B} L${x(a0).toFixed(1)},${H - B} Z`;
  const fireX = result.months !== null && result.months > 0 ? x(a0 + result.months / 12) : null;
  const step = a1 - a0 > 24 ? 10 : 5;
  const ticks: number[] = [];
  for (let a = Math.ceil(a0 / step) * step; a <= a1; a += step) ticks.push(a);
  const showTarget = targetAge > a0 && targetAge <= a1;

  return (
    <figure className="fire-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={t.fire.chartAria(num(s[0].value), a0, num(s[s.length - 1].value), a1, num(result.target))}>
        <line x1={L} x2={W - 6} y1={H - B} y2={H - B} className="fc-axis" />
        {[0.5, 1].map((f) => (
          <text key={f} x={L - 6} y={y(yMax * f) + 4} textAnchor="end" className="fc-tick tn">{bigRp(yMax * f)}</text>
        ))}
        {ticks.map((a) => (
          <text key={a} x={x(a)} y={H - 6} textAnchor="middle" className="fc-tick tn">{a}</text>
        ))}
        <path d={area} className="fc-area" />
        <path d={line} className="fc-line" />
        <line x1={L} x2={W - 6} y1={y(result.target)} y2={y(result.target)} className="fc-fire" />
        <text x={L + 4} y={y(result.target) - 7} className="fc-label">{t.fire.fireNum}</text>
        {showTarget && (
          <line x1={x(targetAge)} x2={x(targetAge)} y1={T} y2={H - B} className={mode === "need" ? "fc-target on" : "fc-target"} />
        )}
        {fireX !== null && (
          <g>
            <circle cx={fireX} cy={y(result.target)} r={7} className="fc-dot" />
            <text x={fireX} y={y(result.target) + 22} textAnchor="middle" className="fc-label">{result.fireAge}</text>
          </g>
        )}
      </svg>
      <figcaption className="fire-legend">
        <span><i className="lg-area" aria-hidden="true" />{t.fire.investments}</span>
        <span><i className="lg-fire" aria-hidden="true" />{t.fire.fireNum}</span>
        {showTarget && <span><i className="lg-target" aria-hidden="true" />{t.fire.age(targetAge)}</span>}
      </figcaption>
    </figure>
  );
}

function MoneyInput({ label, value, fallback, hint, error, onChange }: {
  label: string; value: number | null; fallback: number; hint: string; error?: string; onChange: (n: number | null) => void;
}) {
  return (
    <label className="field-label">{label}
      <span className="fire-money">
        <span aria-hidden="true">Rp</span>
        <input className="field tn" inputMode="numeric" value={value === null ? "" : num(value)} placeholder={num(fallback)}
          aria-invalid={!!error}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 13); onChange(d ? parseInt(d, 10) : null); }} />
      </span>
      {error ? <span className="field-error">{error}</span> : <span className="field-hint">{hint}</span>}
    </label>
  );
}

function Slider({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="fire-slider">
      <span className="fire-slider-head"><span>{label}</span><output className="tn disp">{dec(value)}%</output></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ "--p": `${pct}%` } as React.CSSProperties}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

/** Where spare money goes, in order: debt first, then a cushion, then the FIRE pile. */
function Waterfall({ v, draft, spend, goals, onGoal }: {
  v: FireView; draft: Draft; spend: number; goals: { id: string; name: string }[]; onGoal: (id: string | null) => void;
}) {
  const t = useT();
  const d = v.data;
  const cushion = spend * EMERGENCY_MONTHS;
  const em = d.emergency;
  const emDone = !!em && em.saved >= cushion && cushion > 0;
  const steps = [
    { key: "debt", done: d.debt === 0, title: t.fire.payDebt, body: d.debt === 0
      ? t.fire.noDebt
      : t.fire.debtLeft(num(d.debt), d.debts.map((a) => a.name).join(", ")) },
    { key: "em", done: emDone, title: t.fire.emergency, body: null },
    { key: "inv", done: false, title: t.fire.invest, body: null },
  ];
  return (
    <section className="fire-sec" aria-labelledby="h-flow">
      <h2 id="h-flow" className="disp">{t.fire.order}</h2>
      <ol className="fire-flow">
        {steps.map((st, i) => (
          <li key={st.key} data-done={st.done}>
            <span className="ff-n disp" aria-hidden="true">{st.done ? "✓" : i + 1}</span>
            <div className="ff-body">
              <h3>{st.title}{st.done && <span className="sr-only">{t.fire.done}</span>}</h3>
              {st.key === "debt" && <p>{st.body}</p>}
              {st.key === "em" && (
                <>
                  <p className="tn">
                    {t.fire.emTarget(EMERGENCY_MONTHS, num(cushion))}
                    {em ? `${t.fire.emIn(em.name, num(em.saved))}${emDone ? t.fire.emSafe : t.fire.emShort(num(cushion - em.saved))}` : ""}
                  </p>
                  {goals.length > 0 ? (
                    <label className="field-label ff-pick">{t.fire.emGoal}
                      <select className="field" value={draft.emergency_goal_id ?? ""} onChange={(e) => onGoal(e.target.value || null)}>
                        <option value="">{t.fire.notPicked}</option>
                        {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <p><Link href="/savings" className="ff-link">{t.fire.makeEm}</Link></p>
                  )}
                </>
              )}
              {st.key === "inv" && (
                d.investments.length > 0 ? (
                  <>
                    <p className="tn">{t.fire.nowInv(num(d.invested))}</p>
                    <ul className="ff-accounts">
                      {d.investments.map((a) => <li key={a.id}><span>{a.name}</span><span className="tn">{num(a.balance)}</span></li>)}
                    </ul>
                    <p><Link href="/wallet" className="ff-link">{t.fire.updateBal}</Link></p>
                  </>
                ) : (
                  <>
                    <p>{t.fire.noInv}</p>
                    <p><Link href="/wallet" className="ff-link">{t.fire.addInv}</Link></p>
                  </>
                )
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
