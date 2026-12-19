import { describe, expect, it } from "vitest";
import { agoText, csvQuery, feedLinks, isPrivateHost, upcomingTiles } from "./datafeed";
import type { Occurrence } from "./types";

describe("feedLinks", () => {
  it("builds the subscribe links from the app origin", () => {
    const l = feedLinks("https://uang.example.com/", "/api/v1/cal/abc.ics");
    expect(l.https).toBe("https://uang.example.com/api/v1/cal/abc.ics");
    expect(l.webcal).toBe("webcal://uang.example.com/api/v1/cal/abc.ics");
    expect(l.google).toBe("https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fuang.example.com%2Fapi%2Fv1%2Fcal%2Fabc.ics");
  });
});

describe("isPrivateHost", () => {
  it.each([["localhost", true], ["127.0.0.1", true], ["192.168.1.9", true], ["10.0.0.2", true], ["172.20.1.1", true],
    ["laptop.local", true], ["[::1]", true], ["172.40.1.1", false], ["uang.example.com", false], ["8.8.8.8", false]])("%s -> %s", (h, want) => {
    expect(isPrivateHost(h)).toBe(want);
  });
});

const occ = (p: Partial<Occurrence>): Occurrence => ({
  bill_id: "b", name: "Kost", kind: "fixed", due_date: "2026-12-20", amount: 1500000, estimate: false, status: "due",
  paid_on: null, paid_amount: 0, transaction_id: null, account_id: null, card_account_id: null, before_payday: true, ...p,
});

describe("upcomingTiles", () => {
  it("keeps the next unpaid ones and labels estimates", () => {
    const tiles = upcomingTiles([
      occ({ due_date: "2026-12-01", status: "overdue" }),
      occ({ due_date: "2026-12-05", status: "paid" }),
      occ({ bill_id: "k", name: "Internet", due_date: "2026-12-15", amount: 350000 }),
      occ({ bill_id: "c", name: "Mandiri", due_date: "2027-01-02", amount: 0, estimate: true }),
      occ({ bill_id: "d", name: "Mandiri", due_date: "2027-01-03", amount: 120000, estimate: true }),
      occ({ bill_id: "e", due_date: "2027-01-04" }),
    ], "2026-12-14");
    expect(tiles.map((t) => [t.day, t.month, t.name, t.amount])).toEqual([
      [15, "Des", "Internet", "Rp350.000"], [2, "Jan", "Mandiri", "menyusul"], [3, "Jan", "Mandiri", "±Rp120.000"],
    ]);
  });
});

describe("csvQuery", () => {
  it("turns a range into from/to", () => {
    expect(csvQuery("all", "2026-12-14")).toBe("");
    expect(csvQuery("this-year", "2026-12-14")).toBe("?from=2026-01-01&to=2026-12-31");
    expect(csvQuery("last-year", "2026-12-14")).toBe("?from=2025-01-01&to=2025-12-31");
  });
});

describe("agoText", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  it.each([["2026-12-14T09:59:30Z", "baru saja"], ["2026-12-14T09:25:00Z", "35 menit lalu"],
    ["2026-12-14T07:00:00Z", "3 jam lalu"], ["2026-12-12T09:00:00Z", "2 hari lalu"]])("%s", (iso, want) => {
    expect(agoText(iso, now)).toBe(want);
  });
});
