import { describe, expect, it } from "vitest";
import { groupDays } from "@/components/Ledger";
import type { Txn } from "@/lib/types";
import type { OutboxItem } from "@/lib/outbox";

const t = (id: string, txn_date: string) => ({ id, txn_date }) as Txn;
const p = (key: string, txn_date: string) => ({ key, txn_date }) as OutboxItem;

describe("groupDays", () => {
  it("puts waiting entries on top of their own day, and makes a day for them when needed", () => {
    const days = groupDays([t("1", "2026-12-12"), t("2", "2026-12-10")], [p("a", "2026-12-11"), p("b", "2026-12-12"), p("c", "2026-12-13")]);
    expect(days.map((d) => d.date)).toEqual(["2026-12-13", "2026-12-12", "2026-12-11", "2026-12-10"]);
    expect(days[1].waiting.map((x) => x.key)).toEqual(["b"]);
    expect(days[1].items.map((x) => x.id)).toEqual(["1"]);
  });
  it("keeps the newest waiting entry first within a day", () => {
    const days = groupDays([], [p("a", "2026-12-12"), p("b", "2026-12-12")]);
    expect(days[0].waiting.map((x) => x.key)).toEqual(["b", "a"]);
  });
});
