import type { Account, Category } from "./types";
import { num } from "./format";
import { tr } from "@/lib/i18n";

export type EntryKind = "expense" | "income";

/** Leaf categories of one kind, children shown as "Grup › Anak" so the list stays flat. */
export function leafCategories(tree: Category[], kind: EntryKind): Category[] {
  const out: Category[] = [];
  for (const c of tree) {
    if (c.kind !== kind) continue;
    if (c.children?.length) {
      for (const ch of c.children) if (!ch.system_key || ch.system_key === "admin_fee") out.push({ ...ch, name: `${c.name} › ${ch.name}`, color: ch.color ?? c.color, icon: ch.icon ?? c.icon });
    } else if (!c.system_key || c.system_key === "salary") out.push(c);
  }
  return out;
}

export function accountSub(a: Account) {
  if (a.available_limit != null) return tr().ledger.limitLeft(num(a.available_limit));
  return (a.balance < 0 ? "−" : "") + num(a.balance);
}
