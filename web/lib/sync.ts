"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { isOffline, probe, subscribeNet } from "./net";
import { flush, readOutbox, subscribeOutbox, type OutboxItem } from "./outbox";
import { refreshAfterMoneyChange } from "./queries";
import "./install";

const noItems: OutboxItem[] = [];

export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(subscribeOutbox, () => readOutbox(), () => noItems);
}

export function useOffline(): boolean {
  return useSyncExternalStore(subscribeNet, isOffline, () => false);
}

/** Asks the engine to try sending now, for the "Kirim sekarang" button. */
export function requestSync() {
  window.dispatchEvent(new Event("outbox:sync"));
}

const sendItem = (x: OutboxItem) => api(x.path, { method: "POST", body: x.body, idempotencyKey: x.key });

/** Sends queued transactions whenever the server can be reached, and keeps the app's data fresh after. */
export function SyncEngine() {
  const qc = useQueryClient();
  const offline = useOffline();
  const items = useOutbox();
  const wasOffline = useRef(false);
  const pending = items.some((x) => x.status === "pending");

  useEffect(() => {
    // Send the queue before refetching: a list fetched while a queued entry is still on its way
    // would show the entry twice, once from the server and once from the queue.
    if (wasOffline.current && !offline) void flush(sendItem).finally(() => qc.invalidateQueries());
    wasOffline.current = offline;
  }, [offline, qc]);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (isOffline() && !(await probe())) return;
      if (stopped || !readOutbox().some((x) => x.status === "pending")) return;
      const sent = await flush(sendItem);
      if (sent > 0) refreshAfterMoneyChange(qc);
    };
    tick();
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", tick);
    window.addEventListener("outbox:sync", tick);
    const id = pending || offline ? setInterval(tick, 15_000) : undefined;
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", tick);
      window.removeEventListener("outbox:sync", tick);
    };
  }, [pending, offline, qc]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);

  return null;
}
