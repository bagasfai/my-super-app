// Transactions recorded with no signal wait here, in localStorage, until the server takes them.
// Each one keeps the Idempotency-Key it was made with, so a retry after a dropped reply is
// recorded once on the server.

import { ApiError } from "./api";

export interface OutboxItem {
  key: string;
  path: string;
  body: Record<string, unknown>;
  /** Shown in the ledger and the sync sheet while the item waits. */
  label: string;
  amount: number;
  kind: "expense" | "income";
  account_name: string;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  txn_date: string;
  queued_at: string;
  status: "pending" | "failed";
  error?: string;
}

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const KEY = "outbox:v1";
const listeners = new Set<() => void>();
const EMPTY: OutboxItem[] = [];
let cache: { raw: string | null; items: OutboxItem[] } = { raw: null, items: [] };

function store(): Store | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

export function readOutbox(s: Store | null = store()): OutboxItem[] {
  if (!s) return EMPTY;
  const raw = s.getItem(KEY);
  if (raw === cache.raw) return cache.items;
  let items: OutboxItem[] = [];
  try {
    const v = raw ? JSON.parse(raw) : [];
    if (Array.isArray(v)) items = v;
  } catch {
    items = [];
  }
  cache = { raw, items };
  return items;
}
function write(items: OutboxItem[], s: Store | null = store()) {
  if (!s) return;
  s.setItem(KEY, JSON.stringify(items));
  for (const l of listeners) l();
}

export function subscribeOutbox(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function enqueue(item: Omit<OutboxItem, "status" | "queued_at">, s: Store | null = store(), now = new Date()) {
  const items = readOutbox(s).filter((x) => x.key !== item.key);
  write([...items, { ...item, status: "pending", queued_at: now.toISOString() }], s);
}

export function discard(key: string, s: Store | null = store()) {
  write(readOutbox(s).filter((x) => x.key !== key), s);
}

/** Puts failed items back in line, for when the user asks to try them again. */
export function retryFailed(s: Store | null = store()) {
  write(readOutbox(s).map((x) => (x.status === "failed" ? { ...x, status: "pending" as const, error: undefined } : x)), s);
}

export type Outcome = "sent" | "stop" | { failed: string };

/** What a send error means for the queue: wait and retry, or park the item with a reason. */
export function outcomeOf(err: unknown): Outcome {
  if (!(err instanceof ApiError)) return "stop";
  if (err.status === 0 || err.status === 401 || err.status === 408 || err.status === 429 || err.status >= 500) return "stop";
  return { failed: Object.values(err.fields)[0] ?? err.message };
}

let running: Promise<number> | null = null;

/**
 * Sends pending items oldest first. Stops at the first item that cannot get through right now
 * (no signal, server down, signed out) so the order of the day's entries is kept.
 * Returns how many items the server took.
 */
export function flush(send: (item: OutboxItem) => Promise<unknown>, s: Store | null = store()): Promise<number> {
  if (running) return running;
  running = (async () => {
    let sent = 0;
    for (;;) {
      const next = readOutbox(s).find((x) => x.status === "pending");
      if (!next) break;
      let out: Outcome;
      try {
        await send(next);
        out = "sent";
      } catch (e) {
        out = outcomeOf(e);
      }
      if (out === "stop") break;
      const rest = readOutbox(s);
      if (out === "sent") {
        sent++;
        write(rest.filter((x) => x.key !== next.key), s);
      } else {
        write(rest.map((x) => (x.key === next.key ? { ...x, status: "failed" as const, error: out.failed } : x)), s);
      }
    }
    return sent;
  })().finally(() => {
    running = null;
  });
  return running;
}

export function pendingTotal(items: OutboxItem[]): number {
  return items.reduce((a, x) => a + (x.kind === "expense" ? -x.amount : 0), 0);
}
