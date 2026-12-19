"use client";

import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { BillsFeed } from "@/lib/types";
import { keys, useBills, useBillsFeed } from "@/lib/queries";
import { toISODate } from "@/lib/format";
import { agoText, csvQuery, feedLinks, isPrivateHost, upcomingTiles, type CsvRange } from "@/lib/datafeed";
import { useT } from "@/lib/i18n";

const noSubscribe = () => () => {};

/** Jadwal tagihan sebagai kalender langganan (Google Calendar, Kalender iPhone). */
export function CalendarFeedSection({ onToast }: { onToast: (msg: string) => void }) {
  const t = useT();
  const qc = useQueryClient();
  const feedQ = useBillsFeed();
  const bills = useBills().data;
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "rotate" | "off">(null);
  const [err, setErr] = useState<string | null>(null);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => null);

  const feed = feedQ.data;
  const links = feed?.path && origin ? feedLinks(origin, feed.path) : null;
  const local = origin ? isPrivateHost(new URL(origin).hostname) : false;
  const tiles = bills ? upcomingTiles(bills.occurrences, bills.today) : [];

  async function run(method: "POST" | "DELETE", done: string) {
    setBusy(true);
    setErr(null);
    try {
      const next = await api<BillsFeed | undefined>("/finance/calendar-feed", { method });
      qc.setQueryData(keys.billsFeed, next ?? { path: null, created_at: null, last_fetched_at: null });
      setConfirm(null);
      onToast(done);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.data.failed);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!links) return;
    try {
      await navigator.clipboard.writeText(links.https);
      onToast(t.data.copied);
    } catch {
      setErr(t.data.copyBlocked);
    }
  }

  return (
    <section id="calendar" aria-labelledby="h-cal" style={{ marginTop: 22, scrollMarginTop: 24 }}>
      <div className="quick-head">
        <h2 id="h-cal">{t.data.calTitle}</h2>
      </div>
      <p className="set-note">
        {t.data.calNote}
      </p>

      {tiles.length > 0 && (
        <ol className="cal-tiles" aria-label={t.data.tilesAria}>
          {tiles.map((tl) => (
            <li key={tl.key} className="cal-tile">
              <span className="cal-tile-month">{tl.month}</span>
              <span className="cal-tile-day disp tn">{tl.day}</span>
              <span className="cal-tile-name">{tl.name}</span>
              <span className="cal-tile-amt tn">{tl.amount}</span>
            </li>
          ))}
        </ol>
      )}

      {feedQ.isSuccess && !feed?.path && (
        <div className="empty">
          <p>{t.data.noLink}</p>
          <button disabled={busy} onClick={() => run("POST", t.data.linkMade)}>{t.data.makeLink}</button>
        </div>
      )}

      {links && feed && (
        <div className="cal-box">
          {local && (
            <p className="cal-warn" role="note">
              {t.data.local(new URL(origin!).host)}
            </p>
          )}
          <label className="field-label">
            {t.data.link}
            <span className="cal-url">
              <input className="field tn" readOnly value={links.https} onFocus={(e) => e.currentTarget.select()} aria-describedby="cal-fetched" />
              <button className="chip" onClick={copy}>{t.data.copy}</button>
            </span>
          </label>
          <div className="cal-add">
            <a className="pill-btn" href={links.google} target="_blank" rel="noreferrer">{t.data.toGoogle}</a>
            <a className="pill-btn" href={links.webcal}>{t.data.toIphone}</a>
          </div>
          <p id="cal-fetched" className="field-hint">
            {feed.last_fetched_at && origin
              ? t.data.fetched(agoText(feed.last_fetched_at, new Date()))
              : t.data.never}
          </p>

          {confirm === null && (
            <div className="cal-manage">
              <button className="link-btn" onClick={() => setConfirm("rotate")}>{t.data.rotate}</button>
              <button className="link-btn tf-danger" onClick={() => setConfirm("off")}>{t.data.off}</button>
            </div>
          )}
          {confirm && (
            <div className="cal-confirm" role="group" aria-label={t.data.confirm}>
              <p>
                {confirm === "rotate"
                  ? t.data.rotateWarn
                  : t.data.offWarn}
              </p>
              <div className="cal-confirm-row">
                <button className="ghost-btn" disabled={busy} onClick={() => setConfirm(null)}>{t.common.cancel}</button>
                <button className="ghost-btn tf-danger" disabled={busy}
                  onClick={() => (confirm === "rotate" ? run("POST", t.data.newLink) : run("DELETE", t.data.linkOff))}>
                  {confirm === "rotate" ? t.data.rotate : t.data.off}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {(err || (feedQ.error && feedQ.error.status !== 401)) && (
        <p className="field-error" role="alert" style={{ margin: "8px 20px 0" }}>{err ?? feedQ.error?.message}</p>
      )}
    </section>
  );
}

const RANGES: CsvRange[] = ["all", "this-year", "last-year"];

/** Unduh semua data: zip lengkap untuk cadangan, atau transaksi saja untuk dibuka di Excel/Sheets. */
export function BackupSection() {
  const t = useT();
  const [range, setRange] = useState<CsvRange>("all");
  const today = useSyncExternalStore(noSubscribe, () => toISODate(new Date()), () => null);

  return (
    <section aria-labelledby="h-backup" style={{ marginTop: 22 }}>
      <div className="quick-head">
        <h2 id="h-backup">{t.data.backup}</h2>
      </div>
      <p className="set-note">
        {t.data.backupNote}
      </p>
      <div className="backup">
        <div className="backup-item">
          <div>
            <h3>{t.data.full}</h3>
            <p>{t.data.fullNote}</p>
          </div>
          <a className="primary-btn backup-btn" href="/api/v1/finance/export/backup.zip" download>{t.data.downloadBackup}</a>
        </div>
        <div className="backup-item">
          <div>
            <h3>{t.data.txnOnly}</h3>
            <p>{t.data.txnNote}</p>
            <div className="tf-opts" role="group" aria-label={t.data.range} style={{ marginTop: 10 }}>
              {RANGES.map((r) => (
                <button key={r} className="chip" aria-pressed={range === r} onClick={() => setRange(r)}>{t.data.ranges[r]}</button>
              ))}
            </div>
          </div>
          <a className="pill-btn backup-btn" href={`/api/v1/finance/export/transactions.csv${today ? csvQuery(range, today) : ""}`} download>
            {t.data.downloadCsv}
          </a>
        </div>
      </div>
    </section>
  );
}
