import { describe, expect, it } from "vitest";
import { partWidths, splitProblem, withRemainder } from "./splits";

describe("split parts", () => {
  const parts = [{ catId: "a", amount: 250_000 }, { catId: "b", amount: 0 }];
  it("gives the last part what is left", () => {
    expect(withRemainder(350_000, parts).map((p) => p.amount)).toEqual([250_000, 100_000]);
  });
  it("says what still blocks saving", () => {
    expect(splitProblem(350_000, parts)).toBeNull();
    expect(splitProblem(350_000, [{ catId: "a", amount: 0 }, { catId: "b", amount: 0 }])).toBe("Isi nominal tiap bagian dulu.");
    expect(splitProblem(350_000, [{ catId: "a", amount: 250_000 }, { catId: null, amount: 0 }])).toBe("Pilih kategori tiap bagian dulu.");
    expect(splitProblem(200_000, parts)).toBe("Bagian-bagiannya lebih Rp50.000 dari totalnya.");
  });
  it("sizes the bar from the total", () => {
    expect(partWidths(400_000, parts)).toEqual([62.5, 37.5]);
    expect(partWidths(0, parts)).toEqual([0, 0]);
  });
});
