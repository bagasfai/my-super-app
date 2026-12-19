import { describe, expect, it } from "vitest";
import type { Category } from "./types";
import { isAhead, lineColor, paceOf } from "./budget";

describe("paceOf", () => {
  it("counts today as a day that has started", () => {
    expect(paceOf("2026-11-30", "2026-12-27", "2026-12-11")).toEqual({ day: 12, days: 28, pace: 12 / 28 });
  });
  it("is full once the period is over", () => {
    expect(paceOf("2026-10-28", "2026-11-29", "2026-12-11").pace).toBe(1);
  });
});

describe("isAhead", () => {
  it("flags a line spending faster than time", () => expect(isAhead({ allowance: 1000, rollover_in: 0, spent: 600 }, 0.5)).toBe(true));
  it("allows a 5 point margin", () => expect(isAhead({ allowance: 1000, rollover_in: 0, spent: 540 }, 0.5)).toBe(false));
  it("counts the rollover as budget", () => expect(isAhead({ allowance: 1000, rollover_in: 1000, spent: 600 }, 0.5)).toBe(false));
  it("flags any spending on an empty line", () => expect(isAhead({ allowance: 0, rollover_in: 0, spent: 1 }, 0.5)).toBe(true));
});

describe("lineColor", () => {
  const cats: Category[] = [
    { id: "a", parent_id: null, name: "Makan", kind: "expense", system_key: null, icon: null, color: "rose", archived: false,
      children: [{ id: "a1", parent_id: "a", name: "Kopi", kind: "expense", system_key: null, icon: null, color: null, archived: false }] },
  ];
  it("uses the category colour", () => expect(lineColor({ category_ids: ["a"] }, 0, cats)).toBe("rose"));
  it("lets a child inherit its parent's colour", () => expect(lineColor({ category_ids: ["a1"] }, 0, cats)).toBe("rose"));
  it("falls back to the palette", () => expect(lineColor({ category_ids: [] }, 1, cats)).toBe("pandan"));
});
