import { describe, expect, it } from "vitest";
import { rupiahInput, sliceAmounts, splitSummary } from "./instalments";

describe("card instalments", () => {
  it("spreads evenly and puts the remainder last", () => {
    expect(sliceAmounts(3_000_000, 6)).toEqual([500_000, 500_000, 500_000, 500_000, 500_000, 500_000]);
    expect(sliceAmounts(1_000_000, 3)).toEqual([333_333, 333_333, 333_334]);
  });
  it("describes an interest-free split", () => {
    expect(splitSummary(3_000_000, 6, "2026-12-12")).toEqual({
      line: "Rp500.000 per bulan, Des 2026 sampai Mei 2027", note: "Tanpa bunga.", tooLow: false,
    });
    expect(splitSummary(1_000_000, 3, "2027-01-31")?.line).toBe("Rp333.333 per bulan (terakhir Rp333.334), Jan 2027 sampai Mar 2027");
    expect(splitSummary(1, 3, "2026-12-12")).toBeNull();
  });
  it("splits the bank's monthly bill into principal and interest", () => {
    expect(splitSummary(3_000_000, 6, "2026-12-12", 545_000, 50_000)).toEqual({
      line: "Rp545.000 per bulan, Des 2026 sampai Mei 2027",
      note: "Pokok 500.000 + bunga 45.000, total bunga Rp270.000, biaya admin Rp50.000 di bulan pertama.",
      tooLow: false,
    });
    expect(splitSummary(3_000_000, 6, "2026-12-12", 400_000)?.tooLow).toBe(true);
  });
  it("reads digits out of a rupiah field", () => {
    expect(rupiahInput("545.000")).toBe(545_000);
    expect(rupiahInput("")).toBe(0);
  });
});
