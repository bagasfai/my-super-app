import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dayLabel, dayShort, daysBetween, longToday, num, parseDate, periodLabel, signed, toISODate } from "./format";
import { setLang } from "./i18n/lang";

describe("num", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1000, "1.000"],
    [1234567, "1.234.567"],
    [-25000, "25.000"],
    [1499.6, "1.500"],
  ])("%d -> %s", (n, want) => expect(num(n)).toBe(want));
});

describe("signed", () => {
  it("uses a real minus sign for money out", () => expect(signed(-25000)).toBe("−25.000"));
  it("adds a plus for money in", () => expect(signed(8500000)).toBe("+8.500.000"));
});

describe("dates", () => {
  it("round-trips an ISO date without time-zone drift", () => {
    for (const s of ["2026-01-01", "2026-12-31", "2028-02-29"]) expect(toISODate(parseDate(s))).toBe(s);
  });

  it.each([
    ["2026-12-11", "2026-12-11", 0],
    ["2026-12-10", "2026-12-11", 1],
    ["2026-11-28", "2026-12-11", 13],
    ["2026-12-31", "2027-01-01", 1],
  ])("daysBetween(%s, %s) = %d", (a, b, want) => expect(daysBetween(a, b)).toBe(want));

  it("labels ledger days relative to today", () => {
    expect(dayLabel("2026-12-11", "2026-12-11")).toBe("Hari ini");
    expect(dayLabel("2026-12-10", "2026-12-11")).toBe("Kemarin, Kamis 10 Des");
    expect(dayLabel("2026-12-07", "2026-12-11")).toBe("Senin, 7 Des");
  });

  it("shortens picker dates", () => {
    expect(dayShort("2026-12-11", "2026-12-11")).toBe("Hari ini");
    expect(dayShort("2026-12-10", "2026-12-11")).toBe("Kemarin");
    expect(dayShort("2026-11-30", "2026-12-11")).toBe("30 Nov");
  });

  it("formats headers", () => {
    expect(longToday("2026-12-11")).toBe("Jumat, 11 Desember");
    expect(periodLabel("2026-11-30", "2026-12-27")).toBe("30 Nov – 27 Des");
  });
});

describe("in English", () => {
  beforeEach(() => setLang("en"));
  afterEach(() => setLang("id"));

  it("groups thousands with commas", () => {
    expect(num(1234567)).toBe("1,234,567");
    expect(signed(-25000)).toBe("−25,000");
  });

  it("puts the month before the day", () => {
    expect(dayLabel("2026-12-11", "2026-12-11")).toBe("Today");
    expect(dayLabel("2026-12-10", "2026-12-11")).toBe("Yesterday, Thursday Dec 10");
    expect(dayShort("2026-11-30", "2026-12-11")).toBe("Nov 30");
    expect(longToday("2026-12-11")).toBe("Friday, December 11");
    expect(periodLabel("2026-11-30", "2026-12-27")).toBe("Nov 30 – Dec 27");
  });
});
