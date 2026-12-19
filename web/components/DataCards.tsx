"use client";

import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { BillsFeed } from "@/lib/types";
import { keys, useBills, useBillsFeed } from "@/lib/queries";
import { toISODate } from "@/lib/format";
import { agoText, csvQuery, feedLinks, isPrivateHost, upcomingTiles, type CsvRange } from "@/lib/datafeed";

const noSubscribe = () => () => {};

/** Jadwal tagihan sebagai kalender langganan (Google Calendar, Kalender iPhone). */
export function CalendarFeedSection({ onToast }: { onToast: (msg: string) => void }) {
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
      setErr(e instanceof ApiError ? e.message : "Gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!links) return;
    try {
      await navigator.clipboard.writeText(links.https);
      onToast("Link disalin");
    } catch {
      setErr("Browser menolak menyalin. Tekan lama link-nya lalu salin manual.");
    }
  }

  return (
    <section id="kalender" aria-labelledby="h-cal" style={{ marginTop: 22, scrollMarginTop: 24 }}>
      <div className="quick-head">
        <h2 id="h-cal">Kalender tagihan</h2>
      </div>
      <p className="set-note">
        Jatuh tempo semua tagihan muncul di Google Calendar atau Kalender iPhone, dan ikut berubah kalau tagihannya diubah di sini.
        Yang sudah lunas diberi tanda ✓.
      </p>

      {tiles.length > 0 && (
        <ol className="cal-tiles" aria-label="Contoh yang akan muncul di kalender">
          {tiles.map((t) => (
            <li key={t.key} className="cal-tile">
              <span className="cal-tile-month">{t.month}</span>
              <span className="cal-tile-day disp tn">{t.day}</span>
              <span className="cal-tile-name">{t.name}</span>
              <span className="cal-tile-amt tn">{t.amount}</span>
            </li>
          ))}
        </ol>
      )}

      {feedQ.isSuccess && !feed?.path && (
        <div className="empty">
          <p>Belum ada link kalender. Link-nya rahasia: siapa pun yang punya bisa melihat jadwal tagihanmu, tapi tidak bisa mengubah apa-apa.</p>
          <button disabled={busy} onClick={() => run("POST", "Link kalender dibuat")}>Buat link kalender</button>
        </div>
      )}

      {links && feed && (
        <div className="cal-box">
          {local && (
            <p className="cal-warn" role="note">
              Aplikasinya masih jalan di laptop ({new URL(origin!).host}), jadi Google Calendar dan HP belum bisa mengambil link ini.
              Setelah aplikasinya online, buka halaman ini dari alamat barunya dan pakai link dari sana.
            </p>
          )}
          <label className="field-label">
            Link kalender
            <span className="cal-url">
              <input className="field tn" readOnly value={links.https} onFocus={(e) => e.currentTarget.select()} aria-describedby="cal-fetched" />
              <button className="chip" onClick={copy}>Salin</button>
            </span>
          </label>
          <div className="cal-add">
            <a className="pill-btn" href={links.google} target="_blank" rel="noreferrer">Tambah ke Google Calendar</a>
            <a className="pill-btn" href={links.webcal}>Tambah ke Kalender iPhone</a>
          </div>
          <p id="cal-fetched" className="field-hint">
            {feed.last_fetched_at && origin
              ? `Terakhir diambil kalender ${agoText(feed.last_fetched_at, new Date())}. Google Calendar memperbarui kira-kira tiap 12–24 jam, iPhone sesuai setelan Ambil Data.`
              : "Belum pernah diambil kalender mana pun."}
          </p>

          {confirm === null && (
            <div className="cal-manage">
              <button className="link-btn" onClick={() => setConfirm("rotate")}>Ganti link</button>
              <button className="link-btn tf-danger" onClick={() => setConfirm("off")}>Matikan link</button>
            </div>
          )}
          {confirm && (
            <div className="cal-confirm" role="group" aria-label="Konfirmasi">
              <p>
                {confirm === "rotate"
                  ? "Link lama langsung berhenti jalan. Kalender yang sudah langganan perlu ditambahkan lagi pakai link baru."
                  : "Kalender yang sudah langganan berhenti dapat jadwal baru. Kamu bisa buat link lagi kapan saja."}
              </p>
              <div className="cal-confirm-row">
                <button className="ghost-btn" disabled={busy} onClick={() => setConfirm(null)}>Batal</button>
                <button className="ghost-btn tf-danger" disabled={busy}
                  onClick={() => (confirm === "rotate" ? run("POST", "Link baru dibuat") : run("DELETE", "Link kalender dimatikan"))}>
                  {confirm === "rotate" ? "Ganti link" : "Matikan link"}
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

const RANGES: { id: CsvRange; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "this-year", label: "Tahun ini" },
  { id: "last-year", label: "Tahun lalu" },
];

/** Unduh semua data: zip lengkap untuk cadangan, atau transaksi saja untuk dibuka di Excel/Sheets. */
export function BackupSection() {
  const [range, setRange] = useState<CsvRange>("all");
  const today = useSyncExternalStore(noSubscribe, () => toISODate(new Date()), () => null);

  return (
    <section aria-labelledby="h-backup" style={{ marginTop: 22 }}>
      <div className="quick-head">
        <h2 id="h-backup">Backup data</h2>
      </div>
      <p className="set-note">
        Simpan salinan semua datamu sebagai file CSV: akun, transaksi, kategori, tag, anggaran, tagihan, cicilan, tabungan, acara, dan aturan.
      </p>
      <div className="backup">
        <div className="backup-item">
          <div>
            <h3>Backup lengkap</h3>
            <p>File .zip berisi satu CSV per jenis data, plus transaksi.csv yang gampang dibaca.</p>
          </div>
          <a className="primary-btn backup-btn" href="/api/v1/finance/export/backup.zip" download>Download backup</a>
        </div>
        <div className="backup-item">
          <div>
            <h3>Transaksi saja</h3>
            <p>Satu file CSV untuk dibuka di Excel atau Google Sheets.</p>
            <div className="tf-opts" role="group" aria-label="Rentang tanggal" style={{ marginTop: 10 }}>
              {RANGES.map((r) => (
                <button key={r.id} className="chip" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
              ))}
            </div>
          </div>
          <a className="pill-btn backup-btn" href={`/api/v1/finance/export/transactions.csv${today ? csvQuery(range, today) : ""}`} download>
            Download CSV
          </a>
        </div>
      </div>
    </section>
  );
}
