import { describe, expect, it } from "vitest";
import { addMonths, duration, rpWords, fireNumber, monthsToFire, planFire, realMonthlyRate, requiredMonthly } from "./fire";

describe("realMonthlyRate", () => {
  it("is zero when return equals inflation", () => {
    expect(realMonthlyRate(4, 4)).toBeCloseTo(0, 12);
  });
  it("compounds back to the real yearly rate", () => {
    const r = realMonthlyRate(8, 3.5);
    expect(Math.pow(1 + r, 12)).toBeCloseTo(1.08 / 1.035, 10);
  });
});

describe("fireNumber", () => {
  it("is 25 years of spending", () => {
    expect(fireNumber(10_000_000)).toBe(3_000_000_000);
  });
  it("never goes below zero", () => {
    expect(fireNumber(-5)).toBe(0);
  });
});

describe("monthsToFire", () => {
  it("is 0 when the pile is already big enough", () => {
    expect(monthsToFire(500, 0, 0, 400)).toBe(0);
  });
  it("counts straight saving with no growth", () => {
    expect(monthsToFire(0, 100, 0, 1_000)).toBe(10);
  });
  it("is null when nothing ever grows", () => {
    expect(monthsToFire(0, 0, 0, 1_000)).toBeNull();
  });
  it("gets there sooner with growth", () => {
    const flat = monthsToFire(0, 1_000_000, 0, 300_000_000)!;
    const grown = monthsToFire(0, 1_000_000, realMonthlyRate(8, 3), 300_000_000)!;
    expect(grown).toBeLessThan(flat);
  });
});

describe("requiredMonthly", () => {
  it("splits evenly with no growth, rounded up to a thousand", () => {
    expect(requiredMonthly(0, 1_000_000, 0, 3)).toBe(334_000);
  });
  it("is 0 when the current pile grows there alone", () => {
    expect(requiredMonthly(1_000_000, 1_100_000, 0.01, 12)).toBe(0);
  });
  it("matches monthsToFire: saving that much gets there in time", () => {
    const rate = realMonthlyRate(9, 3.5);
    const need = requiredMonthly(50_000_000, 2_400_000_000, rate, 20 * 12);
    expect(monthsToFire(50_000_000, need, rate, 2_400_000_000)).toBeLessThanOrEqual(240);
    expect(monthsToFire(50_000_000, need - 5_000, rate, 2_400_000_000)).toBeGreaterThan(239);
  });
});

describe("addMonths and duration", () => {
  it("moves to the first of the month, across years", () => {
    expect(addMonths("2026-12-19", 3)).toBe("2027-03-01");
  });
  it("reads years and months", () => {
    expect(duration(220)).toBe("18 tahun 4 bulan");
    expect(duration(7)).toBe("7 bulan");
    expect(duration(24)).toBe("2 tahun");
  });
});

describe("planFire", () => {
  const base = {
    today: "2026-12-19", age: 28, targetAge: 45, returnPct: 8, inflationPct: 3.5,
    monthlySpend: 8_000_000, contribution: 5_000_000, invested: 20_000_000,
  };

  it("puts the target, date and age together", () => {
    const p = planFire(base);
    expect(p.target).toBe(2_400_000_000);
    expect(p.months).not.toBeNull();
    expect(p.fireAge).toBe(Math.floor(28 + p.months! / 12));
    expect(p.fireDate).toBe(addMonths("2026-12-19", p.months!));
    expect(p.nominalTarget!).toBeGreaterThan(p.target);
  });

  it("starts the series at today's pile and age", () => {
    const p = planFire(base);
    expect(p.series[0]).toEqual({ age: 28, value: 20_000_000 });
    expect(p.series.at(-1)!.age).toBeGreaterThanOrEqual(45);
  });

  it("has no date when it never gets there", () => {
    const p = planFire({ ...base, contribution: 0, invested: 0 });
    expect(p.months).toBeNull();
    expect(p.fireDate).toBeNull();
    expect(p.required).toBeGreaterThan(0);
  });

  it("asks for more each month when the target age is sooner", () => {
    expect(planFire({ ...base, targetAge: 40 }).required).toBeGreaterThan(planFire(base).required);
  });
});

describe("rpWords", () => {
  it("rounds big figures to words", () => {
    expect(rpWords(4_640_533_862)).toBe("Rp4,6 miliar");
    expect(rpWords(850_400_000)).toBe("Rp850 juta");
    expect(rpWords(12_500)).toBe("Rp12.500");
  });
});
