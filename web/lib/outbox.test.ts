import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { discard, enqueue, flush, outcomeOf, pendingTotal, readOutbox, retryFailed, type Store } from "./outbox";

function mem(): Store {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const item = (key: string, amount = -25_000) => ({
  key, path: "/finance/transactions", body: { amount }, label: "Makan siang", amount, kind: "expense" as const,
  account_name: "Tunai", category_id: "c1", category_name: "Makan", category_color: "gula", txn_date: "2026-12-12",
});

let s: Store;
beforeEach(() => {
  s = mem();
  (globalThis as { window?: unknown }).window ??= { addEventListener() {}, removeEventListener() {} };
});

describe("outbox", () => {
  it("keeps items in the order they were recorded", () => {
    enqueue(item("a"), s);
    enqueue(item("b"), s);
    expect(readOutbox(s).map((x) => x.key)).toEqual(["a", "b"]);
    expect(readOutbox(s)[0].status).toBe("pending");
  });

  it("does not queue the same key twice", () => {
    enqueue(item("a"), s);
    enqueue(item("a", -30_000), s);
    expect(readOutbox(s)).toHaveLength(1);
    expect(readOutbox(s)[0].amount).toBe(-30_000);
  });

  it("sends everything and empties the queue", async () => {
    enqueue(item("a"), s);
    enqueue(item("b"), s);
    const sent: string[] = [];
    expect(await flush(async (x) => { sent.push(x.key); }, s)).toBe(2);
    expect(sent).toEqual(["a", "b"]);
    expect(readOutbox(s)).toEqual([]);
  });

  it("stops at the first item with no signal and keeps the rest", async () => {
    enqueue(item("a"), s);
    enqueue(item("b"), s);
    const n = await flush(async () => { throw new ApiError(0, "offline", "x"); }, s);
    expect(n).toBe(0);
    expect(readOutbox(s).map((x) => x.status)).toEqual(["pending", "pending"]);
  });

  it("parks an item the server refuses and moves on", async () => {
    enqueue(item("a"), s);
    enqueue(item("b"), s);
    const n = await flush(async (x) => {
      if (x.key === "a") throw new ApiError(422, "validation", "Data tidak valid", { account_id: "Akun sudah diarsipkan" });
    }, s);
    expect(n).toBe(1);
    expect(readOutbox(s)).toMatchObject([{ key: "a", status: "failed", error: "Akun sudah diarsipkan" }]);
    retryFailed(s);
    expect(readOutbox(s)[0].status).toBe("pending");
    expect(readOutbox(s)[0].error).toBeUndefined();
    discard("a", s);
    expect(readOutbox(s)).toEqual([]);
  });

  it("waits on server trouble and expired sessions", () => {
    for (const st of [0, 401, 429, 500, 503]) expect(outcomeOf(new ApiError(st, "x", "m"))).toBe("stop");
    expect(outcomeOf(new ApiError(404, "not_found", "Akun tidak ditemukan"))).toEqual({ failed: "Akun tidak ditemukan" });
  });

  it("totals what is still to be spent", () => {
    expect(pendingTotal([{ ...item("a"), status: "pending", queued_at: "" }, { ...item("b", 50_000), kind: "income", status: "pending", queued_at: "" }])).toBe(25_000);
  });
});
