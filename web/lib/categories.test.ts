import { describe, expect, it } from "vitest";
import type { Account, Category } from "./types";
import { accountSub, leafCategories } from "./categories";

function cat(over: Partial<Category>): Category {
  return { id: over.name ?? "x", parent_id: null, name: "x", kind: "expense", system_key: null, icon: null, color: null, archived: false, ...over };
}

const tree: Category[] = [
  cat({ name: "Makan & Minum", color: "rose" }),
  cat({
    name: "Keuangan",
    color: "gula",
    children: [
      cat({ name: "Biaya admin", system_key: "admin_fee" }),
      cat({ name: "Bunga", system_key: "interest" }),
      cat({ name: "Koreksi saldo", system_key: "balance_adjustment" }),
      cat({ name: "Asuransi", color: "sky" }),
    ],
  }),
  cat({ name: "Gaji", kind: "income", system_key: "salary" }),
  cat({ name: "Bonus", kind: "income" }),
];

describe("leafCategories", () => {
  it("flattens children as Grup › Anak and hides system rows except admin fee", () => {
    expect(leafCategories(tree, "expense").map((c) => c.name)).toEqual([
      "Makan & Minum",
      "Keuangan › Biaya admin",
      "Keuangan › Asuransi",
    ]);
  });

  it("inherits the parent colour when a child has none", () => {
    const leaves = leafCategories(tree, "expense");
    expect(leaves.find((c) => c.name.endsWith("Biaya admin"))?.color).toBe("gula");
    expect(leaves.find((c) => c.name.endsWith("Asuransi"))?.color).toBe("sky");
  });

  it("keeps salary for income", () => {
    expect(leafCategories(tree, "income").map((c) => c.name)).toEqual(["Gaji", "Bonus"]);
  });
});

describe("accountSub", () => {
  const base: Account = {
    id: "a", name: "BCA", kind: "bank", is_liability: false, is_spendable: true, credit_limit: null, available_limit: null,
    statement_day: null, due_day: null, sort_order: 0, archived: false, balance: 2100000, last_used: null,
  };
  it("shows the balance", () => expect(accountSub(base)).toBe("2.100.000"));
  it("shows a minus for a negative balance", () => expect(accountSub({ ...base, balance: -5000 })).toBe("−5.000"));
  it("shows the remaining limit for credit", () =>
    expect(accountSub({ ...base, kind: "credit_card", balance: -245000, available_limit: 3755000 })).toBe("sisa limit 3.755.000"));
});
