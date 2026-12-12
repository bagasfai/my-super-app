"use client";

import { useState } from "react";
import { discard, retryFailed, type OutboxItem } from "@/lib/outbox";
import { requestSync, useOffline, useOutbox } from "@/lib/sync";
import { dayLabel, num, signed, toISODate } from "@/lib/format";
import { CloudOff, Sync } from "./Icons";
import { Sheet } from "./Sheet";

export function pillText(offline: boolean, items: OutboxItem[]): string | null {
  const failed = items.filter((x) => x.status === "failed").length;
  const waiting = items.length - failed;
  if (failed) return `${failed} gagal terkirim`;
  if (waiting) return offline ? `${waiting} belum terkirim` : `Mengirim ${waiting}`;
  return offline ? "Offline" : null;
}

export function SyncPill() {
  const offline = useOffline();
  const items = useOutbox();
  const [open, setOpen] = useState(false);
  const text = pillText(offline, items);
  if (!text) return null;
  const failed = items.some((x) => x.status === "failed");
  const tone = failed ? "sync-pill sync-failed" : offline ? "sync-pill sync-offline" : "sync-pill sync-busy";
  return (
    <>
      <button className={tone} onClick={() => setOpen(true)} aria-label={`${text}. Lihat antrean`}>
        {offline && !failed ? <CloudOff /> : <Sync />}
        <span>{text}</span>
      </button>
      {open && <SyncSheet offline={offline} items={items} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SyncSheet({ offline, items, onClose }: { offline: boolean; items: OutboxItem[]; onClose: () => void }) {
  const today = toISODate(new Date());
  const failed = items.filter((x) => x.status === "failed");
  const lead = items.length === 0
    ? "Tidak ada sinyal. Transaksi yang dicatat sekarang disimpan di HP dulu, lalu dikirim otomatis begitu tersambung."
    : failed.length
      ? `Server menolak ${failed.length} transaksi. Baca alasannya, lalu hapus atau coba kirim lagi.`
      : offline
        ? "Tersimpan di HP ini. Dikirim otomatis begitu ada sinyal, urut sesuai waktu dicatat."
        : "Lagi dikirim ke server.";
  return (
    <Sheet title="Antrean kirim" onClose={onClose}>
      <p className="sync-lead">{lead}</p>
      {items.length > 0 && (
        <ul className="sync-list">
          {items.map((x) => (
            <li key={x.key} className={x.status === "failed" ? "sync-item is-failed" : "sync-item"}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row-title">{x.label}</div>
                <div className="row-sub">
                  {dayLabel(x.txn_date, today)}, {x.account_name}
                  <span className={x.status === "failed" ? "row-wait is-failed" : "row-wait"}>
                    {x.status === "failed" ? "ditolak" : "menunggu"}
                  </span>
                </div>
                {x.error && <div className="field-error">{x.error}</div>}
              </div>
              <div className="sync-item-end">
                <div className="row-amt tn">{signed(x.amount)}</div>
                {x.status === "failed" && (
                  <button className="link-btn" onClick={() => discard(x.key)} aria-label={`Hapus ${x.label} Rp${num(x.amount)}`}>Hapus</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && (
        <button className="sync-send" disabled={offline && !failed.length}
          onClick={() => { retryFailed(); requestSync(); }}>
          {offline && !failed.length ? "Menunggu sinyal" : failed.length ? "Coba kirim lagi" : "Kirim sekarang"}
        </button>
      )}
    </Sheet>
  );
}
