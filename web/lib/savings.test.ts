import { describe, expect, it } from "vitest";
import { eventRange, eventWhen, eventsFor, goalBar, goalPlan, goalStatus } from "./savings";
import type { Acara } from "./types";

const goal = { target_amount: 10_000_000, saved: 2_500_000, due_this_period: 500_000, per_period: 1_000_000, reached: false, archived: false, target_date: "2027-06-30" };

describe("goals", () => {
  it("sizes the lapis bar from the target", () => {
    expect(goalBar(goal)).toEqual({ saved: 25, due: 5 });
    expect(goalBar({ ...goal, saved: 12_000_000 })).toEqual({ saved: 100, due: 0 });
    expect(goalBar({ ...goal, saved: -700_000 }).saved).toBe(0);
  });
  it("says where the period stands", () => {
    expect(goalStatus(goal)).toBe("Periode ini kurang Rp500.000");
    expect(goalStatus({ ...goal, due_this_period: 0 })).toBe("Periode ini sudah disisihkan");
    expect(goalStatus({ ...goal, per_period: 0, due_this_period: 0 })).toBeNull();
    expect(goalStatus({ ...goal, reached: true })).toBe("Sudah tercapai");
  });
  it("writes the plan", () => {
    expect(goalPlan(goal)).toBe("Rp1.000.000 tiap gajian, target Juni 2027");
    expect(goalPlan({ per_period: 0, target_date: null })).toBe("Tanpa jadwal");
  });
});

const ev = (start: string, end: string, status: Acara["status"], days: number) =>
  ({ start_date: start, end_date: end, status, days }) as Acara;

describe("events", () => {
  it("writes the date range", () => {
    expect(eventRange(ev("2026-12-19", "2026-12-21", "upcoming", 3))).toBe("19–21 Des");
    expect(eventRange(ev("2026-12-28", "2027-01-02", "upcoming", 6))).toBe("28 Des – 2 Jan");
    expect(eventRange(ev("2026-12-19", "2026-12-19", "upcoming", 1))).toBe("19 Des");
  });
  it("counts from today", () => {
    expect(eventWhen(ev("2026-12-19", "2026-12-21", "upcoming", 3), "2026-12-12")).toBe("Mulai 7 hari lagi, 3 hari");
    expect(eventWhen(ev("2026-12-13", "2026-12-13", "upcoming", 1), "2026-12-12")).toBe("Mulai besok");
    expect(eventWhen(ev("2026-12-11", "2026-12-14", "ongoing", 4), "2026-12-12")).toBe("Hari ke-2 dari 4");
  });
  it("puts the event covering the date first", () => {
    const a = { ...ev("2027-03-15", "2027-03-25", "upcoming", 11), id: "a" };
    const b = { ...ev("2026-12-11", "2026-12-14", "ongoing", 4), id: "b" };
    const old = { ...ev("2026-10-01", "2026-10-02", "done", 2), id: "c" };
    const r = eventsFor([a, b, old], "2026-12-12");
    expect(r.covering?.id).toBe("b");
    expect(r.open.map((e) => e.id)).toEqual(["b", "a"]);
  });
});
