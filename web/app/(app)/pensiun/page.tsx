"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { longToday, num } from "@/lib/format";
import { duration, monthYear, planFire, rpWords, type FirePlanResult } from "@/lib/fire";
import { keys, useFire, useGoals, useTags } from "@/lib/queries";
import type { FirePlan, FireView } from "@/lib/types";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { ChevronLeft } from "@/components/Icons";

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

export default function PensiunPage() {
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
      setFields({ target_age: "Umur pensiun harus lebih dari umur sekarang" });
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
    <main className="screen no-fab" data-page="pensiun">
      <header className="topbar">
        <div className="topbar-date">{v ? longToday(v.today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <div className="fire-titlebar">
        <Link href="/tabungan" className="icon-btn" aria-label="Kembali ke Tabungan"><ChevronLeft /></Link>
        <h1 className="disp page-title">Pensiun dini</h1>
        <span className="fire-status" role="status">
          {status === "saving" ? "Menyimpan…" : status === "saved" ? "Tersimpan" : status === "error" ? "Belum tersimpan" : ""}
        </span>
      </div>

      {fireQ.error && fireQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{fireQ.error.message}</span>
          <button className="chip" onClick={() => fireQ.refetch()}>Coba lagi</button>
        </div>
      )}

      {v && draft && data && (
        <div className="desk">
          <div className="desk-aside">
            <section className="fire-hero" aria-live="polite">
              <div className="fire-mode" role="group" aria-label="Hitung">
                <button className="chip" aria-pressed={mode === "when"} onClick={() => setMode("when")}>Kapan bisa pensiun</button>
                <button className="chip" aria-pressed={mode === "need"} onClick={() => setMode("need")}>Pensiun umur {draft.target_age}</button>
              </div>
              <Headline mode={mode} draft={draft} result={result} spend={spend} contribution={contribution} />
            </section>
            {result && <Trajectory result={result} targetAge={draft.target_age} mode={mode} />}
            {result && (
              <p className="fire-foot">
                Angka FIRE Rp{num(result.target)}: pengeluaran setahun dikali 25, jadi kamu bisa ambil 4% setahun.
                Semua angka dalam nilai uang hari ini, setoran dianggap naik ikut inflasi.
              </p>
            )}
          </div>

          <div className="desk-main">
            <section className="fire-sec" aria-labelledby="h-you">
              <h2 id="h-you" className="disp">Kamu</h2>
              <div className="fire-grid">
                <label className="field-label">Umur sekarang
                  <input className="field tn" inputMode="numeric" value={draft.age ?? ""} placeholder="28"
                    aria-invalid={!!fields.age}
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); change({ age: Number.isNaN(n) ? null : n }); }} />
                  {fields.age && <span className="field-error">{fields.age}</span>}
                </label>
                <label className="field-label">Mau pensiun umur
                  <input className="field tn" inputMode="numeric" value={draft.target_age || ""} placeholder="45"
                    aria-invalid={!!fields.target_age}
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); change({ target_age: Number.isNaN(n) ? 0 : n }); }} />
                  {fields.target_age && <span className="field-error">{fields.target_age}</span>}
                </label>
              </div>
            </section>

            <section className="fire-sec" aria-labelledby="h-month">
              <h2 id="h-month" className="disp">Uang per bulan</h2>
              <div className="fire-grid">
                <MoneyInput label="Pengeluaran" value={draft.monthly_spend} fallback={data.avg_spend}
                  error={fields.monthly_spend}
                  hint={data.days > 0
                    ? `Kosongkan untuk pakai rata-rata ${data.days} hari terakhir: Rp${num(data.avg_spend)}.`
                    : "Belum ada transaksi, isi perkiraan sendiri."}
                  onChange={(n) => change({ monthly_spend: n })} />
                <MoneyInput label="Setoran investasi" value={draft.monthly_contribution} fallback={data.suggested_contribution}
                  error={fields.monthly_contribution}
                  hint={`Kosongkan untuk pakai sisa rata-rata (masuk dikurangi keluar): Rp${num(data.suggested_contribution)}.`}
                  onChange={(n) => change({ monthly_contribution: n })} />
              </div>
              {data.days > 0 && data.days < 90 && (
                <p className="fire-note">Datanya baru {data.days} hari, jadi rata-ratanya belum mewakili pengeluaran tahunan seperti asuransi atau mudik.</p>
              )}
              {tags.length > 0 && (
                <div className="report-filter fire-tags" role="group" aria-label="Jangan hitung tag">
                  <span>Tanpa</span>
                  {tags.map((t) => {
                    const on = draft.exclude_tags.includes(t.id);
                    return (
                      <button key={t.id} className="chip" aria-pressed={on}
                        onClick={() => change({ exclude_tags: on ? draft.exclude_tags.filter((x) => x !== t.id) : [...draft.exclude_tags, t.id] }, true)}>
                        #{t.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="fire-sec" aria-labelledby="h-assume">
              <h2 id="h-assume" className="disp">Asumsi</h2>
              <Slider label="Imbal hasil investasi per tahun" value={draft.return_pct} min={0} max={15} step={0.5}
                onChange={(n) => change({ return_pct: n })} />
              <Slider label="Inflasi per tahun" value={draft.inflation_pct} min={0} max={10} step={0.5}
                onChange={(n) => change({ inflation_pct: n })} />
              <p className="fire-note">Ini cuma perkiraan, bukan saran investasi. Coba geser buat lihat skenario yang lebih jelek.</p>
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
  if (draft.age === null) {
    return <><p className="fire-say disp">Isi umur kamu dulu.</p><p className="fire-sub">Kolomnya ada di bagian Kamu.</p></>;
  }
  if (spend <= 0 || !result) {
    return <><p className="fire-say disp">Isi pengeluaran per bulan dulu.</p><p className="fire-sub">Angka FIRE dihitung dari situ.</p></>;
  }
  if (mode === "need") {
    const diff = result.required - contribution;
    if (result.required === 0) {
      return <><p className="fire-say disp">Tanpa setor lagi pun cukup di umur {draft.target_age}.</p>
        <p className="fire-sub">Investasi yang ada sekarang tumbuh sendiri sampai angka FIRE.</p></>;
    }
    return (
      <>
        <p className="fire-say disp">Setor <span className="tn">Rp{num(result.required)}</span> sebulan buat pensiun umur {draft.target_age}.</p>
        <p className="fire-sub tn">
          {Math.abs(diff) < 1000 ? "Pas dengan setoranmu sekarang."
            : diff > 0 ? `Rp${num(diff)} lebih banyak dari setoranmu sekarang.` : `Rp${num(diff)} lebih sedikit dari setoranmu sekarang.`}
        </p>
      </>
    );
  }
  if (result.months === 0) {
    return <><p className="fire-say disp">Investasimu sudah cukup buat pensiun.</p>
      <p className="fire-sub">Sudah lewat 25 kali pengeluaran setahun.</p></>;
  }
  if (result.months === null) {
    return <><p className="fire-say disp">Dengan setoran segini belum sampai.</p>
      <p className="fire-sub">Naikkan setoran atau lihat berapa yang dibutuhkan di Pensiun umur {draft.target_age}.</p></>;
  }
  return (
    <>
      <p className="fire-say disp">Bisa berhenti kerja di umur <span className="tn">{result.fireAge}</span>.</p>
      <p className="fire-sub tn">
        {monthYear(result.fireDate!)}, {duration(result.months)} lagi. Di tahun itu angkanya sekitar {rpWords(result.nominalTarget!)}.
      </p>
    </>
  );
}

function bigRp(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} jt`;
  return n > 0 ? `${Math.round(n / 1e3)} rb` : "0";
}

/** The pile by age as a rising hill; it is done where it meets the dashed FIRE line. */
function Trajectory({ result, targetAge, mode }: { result: FirePlanResult; targetAge: number; mode: Mode }) {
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
        aria-label={`Investasi naik dari Rp${num(s[0].value)} di umur ${a0} sampai Rp${num(s[s.length - 1].value)} di umur ${a1}. Angka FIRE Rp${num(result.target)}.`}>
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
        <text x={L + 4} y={y(result.target) - 7} className="fc-label">Angka FIRE</text>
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
        <span><i className="lg-area" aria-hidden="true" />Investasi</span>
        <span><i className="lg-fire" aria-hidden="true" />Angka FIRE</span>
        {showTarget && <span><i className="lg-target" aria-hidden="true" />Umur {targetAge}</span>}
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
      <span className="fire-slider-head"><span>{label}</span><output className="tn disp">{value.toLocaleString("id-ID")}%</output></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ "--p": `${pct}%` } as React.CSSProperties}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

/** Where spare money goes, in order: debt first, then a cushion, then the FIRE pile. */
function Waterfall({ v, draft, spend, goals, onGoal }: {
  v: FireView; draft: Draft; spend: number; goals: { id: string; name: string }[]; onGoal: (id: string | null) => void;
}) {
  const d = v.data;
  const cushion = spend * EMERGENCY_MONTHS;
  const em = d.emergency;
  const emDone = !!em && em.saved >= cushion && cushion > 0;
  const steps = [
    { key: "debt", done: d.debt === 0, title: "Lunasi utang", body: d.debt === 0
      ? "Tidak ada utang tercatat."
      : `Masih Rp${num(d.debt)}: ${d.debts.map((a) => a.name).join(", ")}. Bunga utang biasanya lebih besar dari imbal hasil investasi.` },
    { key: "em", done: emDone, title: "Dana darurat", body: null },
    { key: "inv", done: false, title: "Investasi", body: null },
  ];
  return (
    <section className="fire-sec" aria-labelledby="h-flow">
      <h2 id="h-flow" className="disp">Urutan uang sisa</h2>
      <ol className="fire-flow">
        {steps.map((st, i) => (
          <li key={st.key} data-done={st.done}>
            <span className="ff-n disp" aria-hidden="true">{st.done ? "✓" : i + 1}</span>
            <div className="ff-body">
              <h3>{st.title}{st.done && <span className="sr-only"> (beres)</span>}</h3>
              {st.key === "debt" && <p>{st.body}</p>}
              {st.key === "em" && (
                <>
                  <p className="tn">
                    Target {EMERGENCY_MONTHS} bulan pengeluaran: Rp{num(cushion)}.
                    {em ? ` Di ${em.name} sudah Rp${num(em.saved)}${emDone ? ", aman." : `, kurang Rp${num(cushion - em.saved)}.`}` : ""}
                  </p>
                  {goals.length > 0 ? (
                    <label className="field-label ff-pick">Tabungan dana darurat
                      <select className="field" value={draft.emergency_goal_id ?? ""} onChange={(e) => onGoal(e.target.value || null)}>
                        <option value="">Belum dipilih</option>
                        {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <p><Link href="/tabungan" className="ff-link">Bikin tabungan dana darurat</Link></p>
                  )}
                </>
              )}
              {st.key === "inv" && (
                d.investments.length > 0 ? (
                  <>
                    <p className="tn">Sekarang Rp{num(d.invested)}. Saldo diperbarui manual dari Wallet tiap kali kamu cek aplikasi investasinya.</p>
                    <ul className="ff-accounts">
                      {d.investments.map((a) => <li key={a.id}><span>{a.name}</span><span className="tn">{num(a.balance)}</span></li>)}
                    </ul>
                    <p><Link href="/wallet" className="ff-link">Perbarui saldo di Wallet</Link></p>
                  </>
                ) : (
                  <>
                    <p>Belum ada akun jenis Investasi, jadi hitungan mulai dari nol.</p>
                    <p><Link href="/wallet" className="ff-link">Tambah akun Investasi di Wallet</Link></p>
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
