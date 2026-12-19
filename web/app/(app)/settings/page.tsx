"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Category, Rule, Template } from "@/lib/types";
import { num } from "@/lib/format";
import { clock, daysText, trackSpans } from "@/lib/quick";
import { keys, useAccounts, useCategories, useRules, useTemplates } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { InstallCard } from "@/components/InstallCard";
import { Toast } from "@/components/Toast";
import { LangSwitch } from "@/components/LangSwitch";
import { RuleSheet, TemplateSheet } from "@/components/QuickSheets";
import { swatch } from "@/components/CategoryBadge";
import { ChevronRight } from "@/components/Icons";
import { Loading, SkelCards } from "@/components/Skeleton";
import { BackupSection, CalendarFeedSection } from "@/components/DataCards";
import { tr, useT } from "@/lib/i18n";

function catCount(tree: Category[]) {
  const t = tr().settings;
  if (tree.length === 0) return t.catEmpty;
  const n = (k: string) => tree.filter((c) => c.kind === k).reduce((s, c) => s + (c.children?.length || 1), 0);
  return t.catCount(n("expense"), n("income"));
}

type SheetState = null | { tpl: Template | null } | { rule: Rule | null };

export default function SettingsPage() {
  const t = useT();
  const qc = useQueryClient();
  const tplQ = useTemplates();
  const ruleQ = useRules();
  const accounts = useAccounts().data?.accounts ?? [];
  const categories = useCategories().data?.categories ?? [];
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);

  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    for (const k of [keys.templates, keys.rules, keys.home]) qc.invalidateQueries({ queryKey: k });
  }, [qc]);

  const cat = (id: string | undefined): Category | undefined => {
    for (const c of categories) {
      if (c.id === id) return c;
      const ch = c.children?.find((x) => x.id === id);
      if (ch) return { ...ch, color: ch.color ?? c.color };
    }
    return undefined;
  };
  const accName = (id: string | null | undefined) => accounts.find((a) => a.id === id)?.name;
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => { const d = new Date(); setNow(d.getHours() * 60 + d.getMinutes()); };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  const tpls = tplQ.data ?? [];
  const rules = ruleQ.data ?? [];
  const error = tplQ.error ?? ruleQ.error;

  return (
    <main className="screen no-fab" data-page="settings">
      <header className="topbar">
        <div className="topbar-date">{t.settings.top}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">{t.settings.title}</h1>

      {error && error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{error.message}</span>
          <button className="chip" onClick={() => { tplQ.refetch(); ruleQ.refetch(); }}>{t.common.retry}</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          <section aria-labelledby="h-lang" style={{ marginTop: 14 }}>
            <div className="quick-head">
              <h2 id="h-lang">{t.settings.language}</h2>
            </div>
            <p className="set-note">{t.settings.languageNote}</p>
            <div className="lang-row"><LangSwitch persist /></div>
          </section>
          <Link href="/category" className="fire-link" style={{ marginTop: 18 }} data-testid="category-link">
            <span style={{ flex: 1 }}>
              <b>{t.settings.categories}</b>
              <small>{catCount(categories)}</small>
            </span>
            <ChevronRight />
          </Link>
          <section aria-labelledby="h-tpl" style={{ marginTop: 18 }}>
            <div className="quick-head">
              <h2 id="h-tpl">{t.settings.quick}</h2>
              <button className="link-btn" onClick={() => setSheet({ tpl: null })}>{t.settings.add}</button>
            </div>
            <p className="set-note">
              {t.settings.quickNote}
            </p>
            {tplQ.isPending && <Loading><SkelCards n={3} head={false} /></Loading>}
            {tplQ.isSuccess && tpls.length === 0 && (
              <div className="empty"><p>{t.settings.quickEmpty}</p></div>
            )}
            {tpls.length > 0 && (
              <div className="day">
                <div className="day-axis" aria-hidden="true">
                  {["00", "06", "12", "18", "24"].map((h) => <span key={h}>{h}</span>)}
                </div>
                <ul className="day-list">
                  {tpls.map((tp) => {
                    const color = swatch(cat(tp.category_id)?.color);
                    const when = tp.window_start !== null && tp.window_end !== null ? `${clock(tp.window_start)}–${clock(tp.window_end)}` : tr().libq.anytime;
                    const meta = [when, tp.weekdays === 127 ? null : daysText(tp.weekdays), accName(tp.account_id), tp.active ? null : t.settings.hidden].filter(Boolean).join(", ");
                    return (
                      <li key={tp.id}>
                        <button className="day-row" data-off={!tp.active} onClick={() => setSheet({ tpl: tp })}
                          aria-label={`${tp.name}, ${tp.default_amount !== null ? `Rp${num(tp.default_amount)}` : t.settings.fillAmountLower}, ${meta}`}>
                          <span className="day-name">{tp.name}</span>
                          <span className={tp.default_amount !== null ? "day-amt tn" : "day-amt day-ask"}>{tp.default_amount !== null ? num(tp.default_amount) : t.settings.fillAmount}</span>
                          <span className="day-track" aria-hidden="true">
                            {trackSpans(tp.window_start, tp.window_end).map((sp, k) => (
                              <span key={k} className="day-span" style={{ left: `${sp.left}%`, width: `${sp.width}%`, background: color }} />
                            ))}
                            {now !== null && <span className="day-now" style={{ left: `${(now / 1440) * 100}%` }} />}
                          </span>
                          <span className="day-meta">{meta}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
          <CalendarFeedSection onToast={setToast} />
        </div>
        <div className="desk-main">
          <section aria-labelledby="h-rule" style={{ marginTop: 14 }}>
            <div className="quick-head">
              <h2 id="h-rule">{t.settings.rules}</h2>
              <button className="link-btn" onClick={() => setSheet({ rule: null })}>{t.settings.add}</button>
            </div>
            <p className="set-note">
              {t.settings.rulesNote}
            </p>
            {ruleQ.isPending && <Loading><SkelCards n={3} head={false} /></Loading>}
            {ruleQ.isSuccess && rules.length === 0 && (
              <div className="empty"><p>{t.settings.rulesEmpty}</p></div>
            )}
            <ul className="auto-list">
              {rules.map((r) => {
                const c = cat(r.fill.category_id);
                return (
                  <li key={r.id}>
                    <button className="auto-row" data-off={!r.active} onClick={() => setSheet({ rule: r })}>
                      <span className="auto-word">“{r.match.note_contains}”</span>
                      <span className="auto-to">{t.settings.becomes}</span>
                      <span className="auto-cat" style={{ background: swatch(c?.color) }}>{c?.name ?? "Tag"}</span>
                      <span className="auto-meta">
                        {[r.match.account_id ? t.settings.onlyFrom(accName(r.match.account_id) ?? t.settings.account) : null, r.active ? null : t.settings.inactive].filter(Boolean).join(", ")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <BackupSection />
          <InstallCard />
        </div>
      </div>

      {sheet && "tpl" in sheet && (
        <TemplateSheet editing={sheet.tpl ?? undefined} accounts={accounts} categories={categories} onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {sheet && "rule" in sheet && (
        <RuleSheet editing={sheet.rule ?? undefined} accounts={accounts} categories={categories} onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}
