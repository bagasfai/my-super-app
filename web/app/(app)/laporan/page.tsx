"use client";

import { useState } from "react";
import type { Report, ReportCategory } from "@/lib/types";
import { MONTHS, longToday, num, parseDate, periodLabel, shortDate, toISODate } from "@/lib/format";
import { linePath, niceMax, shortRp, versusNormal } from "@/lib/reports";
import { useReport, useTags } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { ChevronLeft, ChevronRight } from "@/components/Icons";

export default function LaporanPage() {
  const [around, setAround] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const reportQ = useReport(around, hidden);
  const tags = useTags().data?.tags ?? [];
  const r = reportQ.data;
  const per = r?.period;
  const hasHistory = !!r && r.normal_periods > 0;
  const empty = !!r && r.expense === 0 && r.income === 0 && r.cash_flow.length <= 1;

  return (
    <main className="screen" style={{ paddingBottom: 110 }}>
      <header className="topbar">
        <div className="topbar-date">{r ? longToday(r.today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">Laporan</h1>

      {reportQ.error && reportQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{reportQ.error.message}</span>
          <button className="chip" onClick={() => reportQ.refetch()}>Coba lagi</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {per && r && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px 0" }}>
              <button className="icon-btn" aria-label="Periode sebelumnya" disabled={!per.prev} onClick={() => per.prev && setAround(per.prev)}><ChevronLeft /></button>
              <div style={{ flex: 1, textAlign: "center" }}>
                <div className="disp tn" style={{ fontSize: 17, fontWeight: 700 }}>{periodLabel(per.start, per.end)}</div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  {per.is_current ? `Periode ini, hari ke-${r.day} dari ${r.days}` : "Sudah selesai"}
                </div>
              </div>
              <button className="icon-btn" aria-label="Periode berikutnya" disabled={!per.next} onClick={() => per.next && setAround(per.is_current ? null : per.next)}><ChevronRight /></button>
            </div>
          )}

          {tags.length > 0 && (
            <div className="report-filter" role="group" aria-label="Sembunyikan tag">
              <span>Tanpa</span>
              {tags.map((t) => {
                const on = hidden.includes(t.id);
                return (
                  <button key={t.id} className="chip" aria-pressed={on}
                    onClick={() => setHidden(on ? hidden.filter((x) => x !== t.id) : [...hidden, t.id])}
                    style={on ? { background: "var(--ink)", color: "var(--sheet)" } : undefined}>
                    #{t.name}
                  </button>
                );
              })}
            </div>
          )}

          {empty && (
            <div className="empty">
              <p>Belum ada pemasukan atau pengeluaran di periode ini. Laporan terisi begitu transaksi pertama dicatat.</p>
            </div>
          )}

          {r && !empty && (
            <section style={{ padding: "14px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
                {per?.is_current ? `Keluar sampai hari ke-${r.day}` : "Keluar selama periode ini"}
              </h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>Rp</span>
                <span style={{ fontSize: 56, fontWeight: 800 }}>{num(r.expense)}</span>
              </div>
              <p className="tn" style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                {hasHistory
                  ? <>Biasanya {per?.is_current ? "sampai hari ini" : "satu periode penuh"} {num(r.normal_to_date)}, jadi {versusNormal(r.expense, r.normal_to_date)}.
                    {" "}Dihitung dari {r.normal_periods} periode sebelumnya.</>
                  : "Belum ada periode lengkap sebelumnya buat dibandingkan. Garis biasanya muncul setelah satu periode penuh tercatat."}
              </p>
              <PaceChart r={r} />
            </section>
          )}

          {r && r.cash_flow.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">Arus kas per periode</h2>
              </div>
              <CashFlow points={r.cash_flow} selected={per?.start} />
            </section>
          )}

        </div>
        <div className="desk-main">
          {r && r.categories.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">Ke mana uangnya</h2>
                {hasHistory && <span style={{ fontSize: 13 }}>garis = biasanya</span>}
              </div>
              <ul className="bill-list">
                {r.categories.map((c) => (
                  <li key={c.id ?? "none"}>
                    <CategoryRow c={c} max={Math.max(...r.categories.map((x) => Math.max(x.amount, x.normal)))} total={r.expense} showNormal={hasHistory} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r && r.top.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">Pengeluaran terbesar</h2>
              </div>
              <ol className="top-list">
                {r.top.map((t) => (
                  <li key={`${t.id}-${t.line}-${t.slice_no ?? 0}`}>
                    <span className="top-dot" style={{ background: `var(--${t.category_color ?? "ube"})` }} aria-hidden="true" />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="line-name" style={{ display: "block" }}>{topTitle(t)}</span>
                      <span className="line-sub">{[t.line === "fee" ? null : t.slice_of ? `${t.line === "interest" ? "Bunga cicilan" : "Cicilan"} ${t.slice_no} dari ${t.slice_of}` : null, t.line === "purchase" ? t.category_name : null, t.account_name, shortDate(t.txn_date)].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="tn line-left">{num(t.amount)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {r && r.income_sources.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">Pemasukan</h2>
                <span className="tn">{num(r.income)}</span>
              </div>
              <ul className="top-list">
                {r.income_sources.map((c) => (
                  <li key={c.id ?? "none"}>
                    <span className="top-dot" style={{ background: `var(--${c.color ?? "pandan"})` }} aria-hidden="true" />
                    <span className="line-name" style={{ flex: 1 }}>{c.name}</span>
                    <span className="tn line-left">{num(c.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

const W = 340;
const H = 150;

/** Running spending this period against the usual running spending, day by day. */
function PaceChart({ r }: { r: Report }) {
  const [hover, setHover] = useState<number | null>(null);
  const normal = r.normal_curve ?? [];
  const max = niceMax(Math.max(r.curve.at(-1) ?? 0, normal.at(-1) ?? 0));
  const x = (i: number) => (r.days <= 1 ? 0 : (i / (r.days - 1)) * W);
  const y = (v: number) => H - (v / max) * H;
  const today = r.curve.length - 1;
  const start = parseDate(r.period.start);
  const dateAt = (i: number) => { const d = new Date(start); d.setDate(d.getDate() + i); return toISODate(d); };
  const at = hover ?? 0;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (r.days - 1));
    setHover(Math.max(0, Math.min(r.days - 1, i)));
  };

  return (
    <figure className="pace" style={{ margin: "16px 0 0" }}>
      <div className="pace-legend" aria-hidden="true">
        <span><i className="key-solid" />Periode ini</span>
        {normal.length > 0 && <span><i className="key-dash" />Biasanya</span>}
      </div>
      <div style={{ position: "relative" }}>
        <svg viewBox={`-2 -8 ${W + 4} ${H + 30}`} width="100%" role="img" onPointerMove={onMove} onPointerLeave={() => setHover(null)}
          aria-label={`Grafik pengeluaran berjalan. Sampai hari ke-${r.day} keluar ${num(r.expense)}${normal.length ? `, biasanya ${num(r.normal_to_date)}` : ""}.`}>
          {[0.5, 1].map((f) => (
            <g key={f}>
              <line x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} className="pace-grid" />
              <text x={W} y={y(max * f) - 4} textAnchor="end" className="pace-tick">{shortRp(max * f)}</text>
            </g>
          ))}
          <line x1={0} x2={W} y1={H} y2={H} className="pace-axis" />
          {normal.length > 0 && <path d={linePath(normal, r.days, max, W, H)} className="pace-normal" />}
          <path d={linePath(r.curve, r.days, max, W, H)} className="pace-line" />
          {today >= 0 && <circle cx={x(today)} cy={y(r.curve[today])} r={5} className="pace-dot" />}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} className="pace-cross" />}
          <text x={0} y={H + 18} className="pace-tick">{shortDate(r.period.start)}</text>
          <text x={W} y={H + 18} textAnchor="end" className="pace-tick">{shortDate(r.period.end)}</text>
        </svg>
        {hover !== null && <div className="pace-tip tn" style={{ left: `${Math.min(70, Math.max(0, (x(at) / W) * 100 - 15))}%` }}>
          <b>{shortDate(dateAt(at))}</b>
          {at <= today && <span>Periode ini {num(r.curve[at])}</span>}
          {normal[at] !== undefined && <span>Biasanya {num(normal[at])}</span>}
        </div>}
      </div>
    </figure>
  );
}

function CategoryRow({ c, max, total, showNormal }: { c: ReportCategory; max: number; total: number; showNormal: boolean }) {
  const [open, setOpen] = useState(false);
  const share = total > 0 ? Math.round((c.amount / total) * 100) : 0;
  const color = `var(--${c.color ?? "ube"})`;
  const kids = c.children ?? [];
  const sub = showNormal
    ? c.normal > 0 ? `biasanya ${num(c.normal)}` : "biasanya belum ada"
    : `${share}% dari pengeluaran`;
  return (
    <div className="cat-row" data-open={open}>
      <button className="cat-head" onClick={() => kids.length && setOpen(!open)} aria-expanded={kids.length ? open : undefined}
        disabled={!kids.length} style={{ cursor: kids.length ? "pointer" : "default" }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="line-name" style={{ display: "block" }}>{c.name}</span>
          <span className="line-sub">{sub}</span>
        </span>
        <span className="tn line-left">{num(c.amount)}</span>
      </button>
      <div className="cat-track" aria-hidden="true">
        <div className="cat-fill" style={{ width: `${((c.amount / max) * 100).toFixed(1)}%`, background: color }} />
        {showNormal && c.normal > 0 && <div className="line-pace" style={{ left: `${((c.normal / max) * 100).toFixed(1)}%` }} />}
      </div>
      {open && kids.length > 0 && (
        <ul className="cat-kids">
          {kids.map((k) => (
            <li key={k.id ?? "none"}><span>{k.name}</span><span className="tn">{num(k.amount)}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Income and spending per period, side by side. Income is an outline, spending is solid, so the
 * pair reads apart without relying on colour. */
function CashFlow({ points, selected }: { points: Report["cash_flow"]; selected?: string }) {
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.income, p.expense)), 1));
  const ch = 120;
  const slot = W / points.length;
  const bw = Math.min(18, slot / 3);
  const net = points.filter((p) => !p.partial).map((p) => p.income - p.expense);
  return (
    <figure style={{ margin: 0, padding: "4px 20px 0" }}>
      <div className="pace-legend" aria-hidden="true">
        <span><i className="key-in" />Masuk</span>
        <span><i className="key-out" />Keluar</span>
      </div>
      <svg viewBox={`-2 -18 ${W + 4} ${ch + 38}`} width="100%" role="img"
        aria-label={`Arus kas ${points.length} periode terakhir. Rincian ada di tabel di bawah grafik.`}>
        <line x1={0} x2={W} y1={ch} y2={ch} className="pace-axis" />
        <line x1={0} x2={W} y1={0} y2={0} className="pace-grid" />
        <text x={0} y={-4} className="pace-tick">{shortRp(max)}</text>
        {points.map((p, i) => {
          const cx = slot * i + slot / 2;
          const hi = (p.income / max) * ch;
          const he = (p.expense / max) * ch;
          const d = parseDate(p.start);
          const label = `${MONTHS[d.getMonth()]}${p.partial ? "*" : ""}`;
          return (
            <g key={p.start} opacity={selected && p.start !== selected ? 0.55 : 1}>
              <title>{`${periodLabel(p.start, p.end)}: masuk ${num(p.income)}, keluar ${num(p.expense)}`}</title>
              <rect x={cx - bw - 1} y={ch - hi + 1} width={bw} height={Math.max(0, hi - 1)} rx={4} className="cf-in" />
              <rect x={cx + 1} y={ch - he} width={bw} height={he} rx={4} className="cf-out" />
              <text x={cx} y={ch + 17} textAnchor="middle" className="pace-tick" style={{ fontWeight: p.start === selected ? 800 : 600 }}>{label}</text>
            </g>
          );
        })}
      </svg>
      {net.length > 0 && (
        <p className="tn" style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)", lineHeight: 1.45 }}>
          Rata-rata {net.reduce((a, b) => a + b, 0) >= 0 ? "sisa" : "tekor"} {num(net.reduce((a, b) => a + b, 0) / net.length)} per periode, dari {net.length} periode lengkap.
          {points.some((p) => p.partial) && " Tanda * berarti periodenya belum lengkap."}
        </p>
      )}
      <details className="cf-table">
        <summary>Lihat angkanya</summary>
        <table className="tn">
          <thead><tr><th scope="col">Periode</th><th scope="col">Masuk</th><th scope="col">Keluar</th><th scope="col">Sisa</th></tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.start}>
                <th scope="row">{periodLabel(p.start, p.end)}</th>
                <td>{num(p.income)}</td>
                <td>{num(p.expense)}</td>
                <td>{p.income - p.expense < 0 ? "−" : ""}{num(p.income - p.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function topTitle(t: Report["top"][number]): string {
  const name = t.note || t.merchant_name || (t.line === "purchase" ? t.category_name : null) || "Tanpa catatan";
  if (t.line === "interest") return `Bunga ${name}`;
  if (t.line === "fee") return `Biaya admin ${name}`;
  return name;
}
