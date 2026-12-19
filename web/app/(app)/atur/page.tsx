"use client";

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
import { RuleSheet, TemplateSheet } from "@/components/QuickSheets";
import { swatch } from "@/components/CategoryBadge";
import { BackupSection, CalendarFeedSection } from "@/components/DataCards";

type SheetState = null | { tpl: Template | null } | { rule: Rule | null };

export default function AturPage() {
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
    <main className="screen no-fab" data-page="atur">
      <header className="topbar">
        <div className="topbar-date">Atur</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">Atur & backup</h1>

      {error && error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{error.message}</span>
          <button className="chip" onClick={() => { tplQ.refetch(); ruleQ.refetch(); }}>Coba lagi</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          <section aria-labelledby="h-tpl" style={{ marginTop: 14 }}>
            <div className="quick-head">
              <h2 id="h-tpl">Catat cepat</h2>
              <button className="link-btn" onClick={() => setSheet({ tpl: null })}>Tambah</button>
            </div>
            <p className="set-note">
              Muncul di Transaksi pada jamnya, sekali tap langsung tercatat. Yang sudah dipakai hari ini disembunyikan sampai besok.
            </p>
            {tplQ.isSuccess && tpls.length === 0 && (
              <div className="empty"><p>Belum ada. Mulai dari yang paling sering, misalnya makan siang atau kopi pagi.</p></div>
            )}
            {tpls.length > 0 && (
              <div className="day">
                <div className="day-axis" aria-hidden="true">
                  {["00", "06", "12", "18", "24"].map((h) => <span key={h}>{h}</span>)}
                </div>
                <ul className="day-list">
                  {tpls.map((t) => {
                    const color = swatch(cat(t.category_id)?.color);
                    const when = t.window_start !== null && t.window_end !== null ? `${clock(t.window_start)}–${clock(t.window_end)}` : "Kapan saja";
                    const meta = [when, daysText(t.weekdays) === "Tiap hari" ? null : daysText(t.weekdays), accName(t.account_id), t.active ? null : "disembunyikan"].filter(Boolean).join(", ");
                    return (
                      <li key={t.id}>
                        <button className="day-row" data-off={!t.active} onClick={() => setSheet({ tpl: t })}
                          aria-label={`${t.name}, ${t.default_amount !== null ? `Rp${num(t.default_amount)}` : "isi nominal"}, ${meta}`}>
                          <span className="day-name">{t.name}</span>
                          <span className={t.default_amount !== null ? "day-amt tn" : "day-amt day-ask"}>{t.default_amount !== null ? num(t.default_amount) : "Isi nominal"}</span>
                          <span className="day-track" aria-hidden="true">
                            {trackSpans(t.window_start, t.window_end).map((sp, k) => (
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
              <h2 id="h-rule">Isi kategori otomatis</h2>
              <button className="link-btn" onClick={() => setSheet({ rule: null })}>Tambah</button>
            </div>
            <p className="set-note">
              Waktu mencatat, kata di catatan memilihkan kategorinya. Aturan paling atas menang kalau ada yang sama-sama cocok.
            </p>
            {ruleQ.isSuccess && rules.length === 0 && (
              <div className="empty"><p>Belum ada. Contoh: catatan berisi “grab” jadi Transport.</p></div>
            )}
            <ul className="auto-list">
              {rules.map((r) => {
                const c = cat(r.fill.category_id);
                return (
                  <li key={r.id}>
                    <button className="auto-row" data-off={!r.active} onClick={() => setSheet({ rule: r })}>
                      <span className="auto-word">“{r.match.note_contains}”</span>
                      <span className="auto-to">jadi</span>
                      <span className="auto-cat" style={{ background: swatch(c?.color) }}>{c?.name ?? "Tag"}</span>
                      <span className="auto-meta">
                        {[r.match.account_id ? `Hanya dari ${accName(r.match.account_id) ?? "akun"}` : null, r.active ? null : "Nonaktif"].filter(Boolean).join(", ")}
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
