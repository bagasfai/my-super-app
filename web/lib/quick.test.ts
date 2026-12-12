import { describe, expect, it } from "vitest";
import { clock, daysText, parseClock, whenText } from "./quick";

describe("clock", () => {
  it("writes minutes as a dotted time", () => {
    expect(clock(0)).toBe("00.00");
    expect(clock(11 * 60 + 5)).toBe("11.05");
  });
  it("parses dotted, coloned and bare hours", () => {
    expect(parseClock("11.30")).toBe(690);
    expect(parseClock("7:05")).toBe(425);
    expect(parseClock("14")).toBe(840);
    expect(parseClock("24.00")).toBeNull();
    expect(parseClock("siang")).toBeNull();
  });
});

describe("daysText", () => {
  it("names the common sets", () => {
    expect(daysText(127)).toBe("Tiap hari");
    expect(daysText(0b0011111)).toBe("Sen–Jum");
    expect(daysText(0b1100000)).toBe("Sab–Min");
    expect(daysText(0b0000101)).toBe("Sen, Rab");
  });
});

describe("whenText", () => {
  it("joins the window and days", () => {
    expect(whenText(null, null, 127)).toBe("Kapan saja");
    expect(whenText(660, 840, 127)).toBe("11.00–14.00");
    expect(whenText(660, 840, 0b0011111)).toBe("11.00–14.00, Sen–Jum");
    expect(whenText(null, null, 0b1100000)).toBe("Sab–Min");
  });
});

import { trackSpans } from "./quick";
describe("trackSpans", () => {
  it("fills the day when there is no window", () => {
    expect(trackSpans(null, null)).toEqual([{ left: 0, width: 100 }]);
  });
  it("splits a window that wraps past midnight", () => {
    expect(trackSpans(720, 1080)).toEqual([{ left: 50, width: 25 }]);
    expect(trackSpans(1260, 120)).toEqual([{ left: 87.5, width: 12.5 }, { left: 0, width: (120 / 1440) * 100 }]);
  });
});
