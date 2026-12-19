import { describe, expect, it } from "vitest";
import { all } from "./dict";

const shape = (v: unknown): unknown => {
  if (typeof v === "function") return "fn";
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]).sort());
  return typeof v;
};

describe("dictionaries", () => {
  it.each(Object.keys(all))("%s has the same keys in English and Indonesian", (name) => {
    const s = all[name as keyof typeof all] as unknown as { en: unknown; id: unknown };
    expect(shape(s.id)).toEqual(shape(s.en));
  });
});
