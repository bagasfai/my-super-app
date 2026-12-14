import { describe, expect, it } from "vitest";
import { conditionCount, cycleTag, emptyFilter, filterQuery, isEmptyFilter, normalize, sameFilter, tagState } from "./filters";

describe("cycleTag", () => {
  it("goes off, with, without, off", () => {
    let f = cycleTag(emptyFilter, "a");
    expect(tagState(f, "a")).toBe("with");
    f = cycleTag(f, "a");
    expect(tagState(f, "a")).toBe("without");
    expect(f.tag_ids).toEqual([]);
    f = cycleTag(f, "a");
    expect(tagState(f, "a")).toBe("off");
    expect(f.exclude_tag_ids).toEqual([]);
  });
});

describe("filterQuery", () => {
  it("uses the period unless scope is all, and sorts tags", () => {
    const f = { ...emptyFilter, q: " kopi ", tag_ids: ["b", "a"], exclude_tag_ids: ["c"], kind: "expense" as const };
    expect(filterQuery(f, "2026-11-28").toString()).toBe("period=2026-11-28&q=kopi&kind=expense&tags=a%2Cb&exclude_tags=c");
    expect(filterQuery({ ...f, scope: "all" }, "2026-11-28").has("period")).toBe(false);
  });
});

describe("helpers", () => {
  it("counts conditions and spots an empty filter", () => {
    expect(isEmptyFilter(emptyFilter)).toBe(true);
    expect(isEmptyFilter({ ...emptyFilter, scope: "all" })).toBe(true);
    expect(isEmptyFilter({ ...emptyFilter, q: "  " })).toBe(true);
    expect(conditionCount({ ...emptyFilter, account_id: "x", exclude_tag_ids: ["t"], scope: "all" })).toBe(3);
  });
  it("compares filters regardless of tag order", () => {
    expect(sameFilter({ ...emptyFilter, tag_ids: ["a", "b"] }, { ...emptyFilter, tag_ids: ["b", "a"] })).toBe(true);
    expect(sameFilter(emptyFilter, { ...emptyFilter, scope: "all" })).toBe(false);
  });
  it("fills missing fields of a saved filter", () => {
    expect(normalize({ kind: "income" })).toEqual({ ...emptyFilter, kind: "income" });
  });
});
