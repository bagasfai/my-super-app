import { describe, expect, it } from "vitest";
import { dueText, groupOccurrences, ruleText, runwayPos } from "./bills";
import type { Occurrence } from "./types";

const occ = (p: Partial<Occurrence>): Occurrence => ({
  bill_id: "b", name: "Kost", kind: "fixed", due_date: "2026-12-20", amount: 100, estimate: false, status: "due",
  paid_on: null, paid_amount: 0, transaction_id: null, account_id: null, card_account_id: null, before_payday: true, ...p,
});

describe("groupOccurrences", () => {
  it("puts overdue first and drops empty groups", () => {
    const g = groupOccurrences([occ({ status: "overdue" }), occ({ before_payday: false }), occ({})]);
    expect(g.map((x) => [x.key, x.items.length])).toEqual([["overdue", 1], ["before", 1], ["after", 1]]);
    expect(groupOccurrences([occ({})]).map((x) => x.key)).toEqual(["before"]);
  });
});

describe("runwayPos", () => {
  it("maps dates between today and payday to 0..1", () => {
    expect(runwayPos("2026-12-12", "2026-12-12", "2026-12-28")).toBe(0);
    expect(runwayPos("2026-12-20", "2026-12-12", "2026-12-28")).toBe(0.5);
    expect(runwayPos("2026-12-01", "2026-12-12", "2026-12-28")).toBe(0);
    expect(runwayPos("2027-01-05", "2026-12-12", "2026-12-28")).toBe(1);
  });
});

describe("text", () => {
  it("describes the rule and the due date", () => {
    expect(ruleText({ frequency: "monthly", due_day: 5, due_month: null })).toBe("Tiap tgl 5");
    expect(ruleText({ frequency: "monthly", due_day: 31, due_month: null })).toBe("Tiap akhir bulan");
    expect(ruleText({ frequency: "yearly", due_day: 20, due_month: 3 })).toBe("Tiap 20 Maret");
    expect(dueText(occ({ status: "overdue", due_date: "2026-12-02" }), "2026-12-12")).toBe("Lewat 10 hari");
    expect(dueText(occ({ due_date: "2026-12-13" }), "2026-12-12")).toBe("Besok");
    expect(dueText(occ({ due_date: "2026-12-20" }), "2026-12-12")).toBe("8 hari lagi");
  });
});
