import { describe, expect, it } from "vitest";
import { linePath, niceMax, shortRp, versusNormal } from "./reports";

describe("niceMax", () => {
  it("rounds up to 1, 2, 2.5 or 5 times a power of ten", () => {
    expect(niceMax(695_000)).toBe(1_000_000);
    expect(niceMax(1_140_000)).toBe(2_000_000);
    expect(niceMax(2_100_000)).toBe(2_500_000);
    expect(niceMax(0)).toBe(1);
  });
});

describe("linePath", () => {
  it("maps day index to x and value to a flipped y", () => {
    expect(linePath([0, 50, 100], 3, 100, 200, 100)).toBe("M0.0,100.0 L100.0,50.0 L200.0,0.0");
    expect(linePath([], 3, 100, 200, 100)).toBe("");
  });
});

describe("text", () => {
  it("compares with the usual amount", () => {
    expect(versusNormal(695_000, 50_000)).toBe("645.000 lebih banyak dari biasanya");
    expect(versusNormal(400_000, 500_000)).toBe("100.000 lebih sedikit dari biasanya");
    expect(versusNormal(500_500, 500_000)).toBe("sama seperti biasanya");
  });
  it("shortens axis ticks", () => {
    expect(shortRp(1_500_000)).toBe("1,5 jt");
    expect(shortRp(750_000)).toBe("750 rb");
  });
});
