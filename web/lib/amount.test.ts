import { describe, expect, it } from "vitest";
import { digitsToAmount, pressKey } from "./amount";

describe("pressKey", () => {
  it("appends digits", () => expect(pressKey("12", "5")).toBe("125"));
  it("appends 000", () => expect(pressKey("35", "000")).toBe("35000"));
  it("ignores leading zeros", () => {
    expect(pressKey("", "0")).toBe("");
    expect(pressKey("", "000")).toBe("");
    expect(pressKey("", "7")).toBe("7");
  });
  it("caps at 12 digits", () => expect(pressKey("99999999999", "000")).toBe("999999999990"));
});

describe("digitsToAmount", () => {
  it("treats empty as zero", () => expect(digitsToAmount("")).toBe(0));
  it("parses digits", () => expect(digitsToAmount("35000")).toBe(35000));
});
