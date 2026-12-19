"use client";

import { useState } from "react";
import type { Report, ReportCategory } from "@/lib/types";
import { monthShort, longToday, num, parseDate, periodLabel, shortDate, toISODate } from "@/lib/format";
import { linePath, niceMax, shortRp, versusNormal } from "@/lib/reports";
import { useReport, useTags } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { ChevronLeft, ChevronRight } from "@/components/Icons";
import { Loading, SkelChart, SkelHero, SkelRows } from "@/components/Skeleton";
import { tr, useT } from "@/lib/i18n";

export default function ReportsPage() {
  const t = useT();
  const [around, setAround] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const reportQ = useReport(around, hidden);
  const tags = useTags().data?.tags ?? [];
  const r = reportQ.data;
  const per = r?.period;
  const hasHistory = !!r && r.normal_periods > 0;
  const empty = !!r && r.expense === 0 && r.income === 0 && r.cash_flow.length <= 1;

  return (
    <main className="screen no-fab">
      <header className="topbar">
        <div className="topbar-date">{r ? longToday(r.today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">{t.reports.title}</h1>

      {reportQ.error && reportQ.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{reportQ.error.message}</span>
          <button className="chip" onClick={() => reportQ.refetch()}>{t.common.retry}</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {reportQ.isPending && <Loading><SkelHero /><SkelChart /></Loading>}
          {per && r && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px 0" }}>
              <button className="icon-btn" aria-label={t.common.prevPeriod} disabled={!per.prev} onClick={() => per.prev && setAround(per.prev)}><ChevronLeft /></button>
              <div style={{ flex: 1, textAlign: "center" }}>
                <div className="disp tn" style={{ fontSize: 17, fontWeight: 700 }}>{periodLabel(per.start, per.end)}</div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  {per.is_current ? t.reports.dayOf(r.day, r.days) : t.reports.finished}
                </div>
              </div>
              <button className="icon-btn" aria-label={t.common.nextPeriod} disabled={!per.next} onClick={() => per.next && setAround(per.is_current ? null : per.next)}><ChevronRight /></button>
            </div>
          )}

          {tags.length > 0 && (
            <div className="report-filter" role="group" aria-label={t.reports.hideTags}>
              <span>{t.reports.without}</span>
              {tags.map((tg) => {
                const on = hidden.includes(tg.id);
                return (
                  <button key={tg.id} className="chip" aria-pressed={on}
                    onClick={() => setHidden(on ? hidden.filter((x) => x !== tg.id) : [...hidden, tg.id])}
                    style={on ? { background: "var(--ink)", color: "var(--sheet)" } : undefined}>
                    #{tg.name}
                  </button>
                );
              })}
            </div>
          )}

          {empty && (
            <div className="empty">
              <p>{t.reports.empty}</p>
            </div>
          )}

          {r && !empty && (
            <section style={{ padding: "14px 20px 0" }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
                {per?.is_current ? t.reports.spentToDay(r.day) : t.reports.spentPeriod}
              </h2>
              <div className="disp tn" style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 4, letterSpacing: "-0.035em", lineHeight: 1 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>Rp</span>
                <span style={{ fontSize: "clamp(40px, 13vw, 56px)", fontWeight: 800 }}>{num(r.expense)}</span>
              </div>
              <p className="tn" style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.45, color: "var(--muted)" }}>
                {hasHistory
                  ? <>{t.reports.usually(!per?.is_current, num(r.normal_to_date), versusNormal(r.expense, r.normal_to_date))}{t.reports.basedOn(r.normal_periods)}</>
                  : t.reports.noHistory}
              </p>
              <PaceChart r={r} />
            </section>
          )}

          {r && r.cash_flow.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{t.reports.cashFlow}</h2>
              </div>
              <CashFlow points={r.cash_flow} selected={per?.start} />
            </section>
          )}

        </div>
        <div className="desk-main">
          {reportQ.isPending && <Loading><SkelRows n={7} /></Loading>}
          {r && r.categories.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{t.reports.whereMoney}</h2>
                {hasHistory && <span style={{ fontSize: 13 }}>{t.reports.lineIsUsual}</span>}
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
                <h2 className="disp">{t.reports.biggest}</h2>
              </div>
              <ol className="top-list">
                {r.top.map((it) => (
                  <li key={`${it.id}-${it.line}-${it.slice_no ?? 0}`}>
                    <span className="top-dot" style={{ background: `var(--${it.category_color ?? "ube"})` }} aria-hidden="true" />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="line-name" style={{ display: "block" }}>{topTitle(it)}</span>
                      <span className="line-sub">{[it.line === "fee" ? null : it.slice_of ? t.reports.slice(it.line === "interest" ? t.reports.interestN : t.reports.instalmentN, it.slice_no ?? 0, it.slice_of) : null, it.line === "purchase" ? it.category_name : null, it.account_name, shortDate(it.txn_date)].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="tn line-left">{num(it.amount)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {r && r.income_sources.length > 0 && (
            <section style={{ marginTop: 14 }}>
              <div className="stick-head" style={{ padding: "16px 20px 8px" }}>
                <h2 className="disp">{t.reports.income}</h2>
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
  const t = useT();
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
        <span><i className="key-solid" />{t.reports.thisPeriod}</span>
        {normal.length > 0 && <span><i className="key-dash" />{t.reports.usualKey}</span>}
      </div>
      <div style={{ position: "relative" }}>
        <svg viewBox={`-2 -8 ${W + 4} ${H + 30}`} width="100%" role="img" onPointerMove={onMove} onPointerLeave={() => setHover(null)}
          aria-label={t.reports.paceAria(r.day, num(r.expense), normal.length ? num(r.normal_to_date) : null)}>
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
          {at <= today && <span>{t.reports.tipNow(num(r.curve[at]))}</span>}
          {normal[at] !== undefined && <span>{t.reports.tipUsual(num(normal[at]))}</span>}
        </div>}
      </div>
    </figure>
  );
}

function CategoryRow({ c, max, total, showNormal }: { c: ReportCategory; max: number; total: number; showNormal: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const share = total > 0 ? Math.round((c.amount / total) * 100) : 0;
  const color = `var(--${c.color ?? "ube"})`;
  const kids = c.children ?? [];
  const sub = showNormal
    ? c.normal > 0 ? t.reports.usualV(num(c.normal)) : t.reports.noUsual
    : t.reports.share(share);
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
  const t = useT();
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.income, p.expense)), 1));
  const ch = 120;
  const slot = W / points.length;
  const bw = Math.min(18, slot / 3);
  const net = points.filter((p) => !p.partial).map((p) => p.income - p.expense);
  return (
    <figure style={{ margin: 0, padding: "4px 20px 0" }}>
      <div className="pace-legend" aria-hidden="true">
        <span><i className="key-in" />{t.reports.in}</span>
        <span><i className="key-out" />{t.reports.out}</span>
      </div>
      <svg viewBox={`-2 -18 ${W + 4} ${ch + 38}`} width="100%" role="img"
        aria-label={t.reports.cfAria(points.length)}>
        <line x1={0} x2={W} y1={ch} y2={ch} className="pace-axis" />
        <line x1={0} x2={W} y1={0} y2={0} className="pace-grid" />
        <text x={0} y={-4} className="pace-tick">{shortRp(max)}</text>
        {points.map((p, i) => {
          const cx = slot * i + slot / 2;
          const hi = (p.income / max) * ch;
          const he = (p.expense / max) * ch;
          const d = parseDate(p.start);
          const label = `${monthShort(d.getMonth())}${p.partial ? "*" : ""}`;
          return (
            <g key={p.start} opacity={selected && p.start !== selected ? 0.55 : 1}>
              <title>{t.reports.cfTitle(periodLabel(p.start, p.end), num(p.income), num(p.expense))}</title>
              <rect x={cx - bw - 1} y={ch - hi + 1} width={bw} height={Math.max(0, hi - 1)} rx={4} className="cf-in" />
              <rect x={cx + 1} y={ch - he} width={bw} height={he} rx={4} className="cf-out" />
              <text x={cx} y={ch + 17} textAnchor="middle" className="pace-tick" style={{ fontWeight: p.start === selected ? 800 : 600 }}>{label}</text>
            </g>
          );
        })}
      </svg>
      {net.length > 0 && (
        <p className="tn" style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)", lineHeight: 1.45 }}>
          {t.reports.avg(net.reduce((a, b) => a + b, 0) >= 0, num(net.reduce((a, b) => a + b, 0) / net.length), net.length)}
          {points.some((p) => p.partial) && t.reports.partial}
        </p>
      )}
      <details className="cf-table">
        <summary>{t.reports.seeNumbers}</summary>
        <table className="tn">
          <thead><tr><th scope="col">{t.reports.period}</th><th scope="col">{t.reports.in}</th><th scope="col">{t.reports.out}</th><th scope="col">{t.reports.left}</th></tr></thead>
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

function topTitle(it: Report["top"][number]): string {
  const name = it.note || it.merchant_name || (it.line === "purchase" ? it.category_name : null) || tr().reports.noNote;
  if (it.line === "interest") return tr().reports.interest(name);
  if (it.line === "fee") return tr().reports.fee(name);
  return name;
}
