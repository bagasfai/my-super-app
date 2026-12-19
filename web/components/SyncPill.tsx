"use client";

import { useState } from "react";
import { discard, retryFailed, type OutboxItem } from "@/lib/outbox";
import { requestSync, useOffline, useOutbox } from "@/lib/sync";
import { dayLabel, num, signed, toISODate } from "@/lib/format";
import { CloudOff, Sync } from "./Icons";
import { Sheet } from "./Sheet";
import { tr, useT } from "@/lib/i18n";

export function pillText(offline: boolean, items: OutboxItem[]): string | null {
  const failed = items.filter((x) => x.status === "failed").length;
  const waiting = items.length - failed;
  const t = tr().sync;
  if (failed) return t.failed(failed);
  if (waiting) return offline ? t.waiting(waiting) : t.sending(waiting);
  return offline ? t.offline : null;
}

export function SyncPill() {
  const t = useT();
  const offline = useOffline();
  const items = useOutbox();
  const [open, setOpen] = useState(false);
  const text = pillText(offline, items);
  if (!text) return null;
  const failed = items.some((x) => x.status === "failed");
  const tone = failed ? "sync-pill sync-failed" : offline ? "sync-pill sync-offline" : "sync-pill sync-busy";
  return (
    <>
      <button className={tone} onClick={() => setOpen(true)} aria-label={t.sync.openQueue(text)}>
        {offline && !failed ? <CloudOff /> : <Sync />}
        <span>{text}</span>
      </button>
      {open && <SyncSheet offline={offline} items={items} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SyncSheet({ offline, items, onClose }: { offline: boolean; items: OutboxItem[]; onClose: () => void }) {
  const t = useT();
  const today = toISODate(new Date());
  const failed = items.filter((x) => x.status === "failed");
  const lead = items.length === 0
    ? t.sync.leadEmpty
    : failed.length
      ? t.sync.leadFailed(failed.length)
      : offline
        ? t.sync.leadOffline
        : t.sync.leadSending;
  return (
    <Sheet title={t.sync.title} onClose={onClose}>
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
                    {x.status === "failed" ? t.sync.refused : t.sync.waitingTag}
                  </span>
                </div>
                {x.error && <div className="field-error">{x.error}</div>}
              </div>
              <div className="sync-item-end">
                <div className="row-amt tn">{signed(x.amount)}</div>
                {x.status === "failed" && (
                  <button className="link-btn" onClick={() => discard(x.key)} aria-label={t.sync.deleteItem(x.label, num(x.amount))}>{t.common.delete}</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && (
        <button className="sync-send" disabled={offline && !failed.length}
          onClick={() => { retryFailed(); requestSync(); }}>
          {offline && !failed.length ? t.sync.waitSignal : failed.length ? t.sync.sendAgain : t.sync.sendNow}
        </button>
      )}
    </Sheet>
  );
}
