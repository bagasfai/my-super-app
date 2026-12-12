// Whether the server can be reached. navigator.onLine alone says "online" on wifi with no
// internet, so a failed fetch also counts as offline until a later request gets through.

type Listener = () => void;

let reachable = true;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

export function markReachable(ok: boolean) {
  if (reachable === ok) return;
  reachable = ok;
  emit();
}

export function isOffline(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return !reachable;
}

export function subscribeNet(cb: Listener): () => void {
  listeners.add(cb);
  const on = () => { reachable = true; cb(); };
  window.addEventListener("online", on);
  window.addEventListener("offline", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("online", on);
    window.removeEventListener("offline", cb);
  };
}

/** Asks the server directly, past the service worker cache. */
export async function probe(): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/healthz", { cache: "no-store" });
    markReachable(res.ok);
    return res.ok;
  } catch {
    markReachable(false);
    return false;
  }
}
