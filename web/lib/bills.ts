import type { Bill, Occurrence } from "./types";
import { dayMonth, monthFull, daysBetween } from "./format";
import { tr } from "@/lib/i18n";

export type BillGroup = { key: "overdue" | "before" | "after"; label: string; items: Occurrence[] };

/** Splits occurrences into what is late, what falls before payday, and what comes after it. */
export function groupOccurrences(occ: Occurrence[]): BillGroup[] {
  const groups: BillGroup[] = [
    { key: "overdue", label: tr().libb.overdue, items: [] },
    { key: "before", label: tr().libb.before, items: [] },
    { key: "after", label: tr().libb.after, items: [] },
  ];
  for (const o of occ) {
    if (o.status === "overdue") groups[0].items.push(o);
    else if (o.before_payday) groups[1].items.push(o);
    else groups[2].items.push(o);
  }
  return groups.filter((g) => g.items.length > 0);
}

/** Where a date sits between today (0) and payday (1), clamped. */
export function runwayPos(date: string, today: string, payday: string): number {
  const span = daysBetween(today, payday);
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, daysBetween(today, date) / span));
}

export function ruleText(b: Pick<Bill, "frequency" | "due_day" | "due_month">): string {
  const t = tr().libb;
  const day = b.due_day === 31 ? t.endOfMonth : t.dayOf(b.due_day);
  if (b.frequency === "yearly" && b.due_month) return t.yearly(dayMonth(b.due_day, monthFull(b.due_month - 1)));
  return t.every(day);
}

export function dueText(o: Occurrence, today: string): string {
  const d = daysBetween(today, o.due_date);
  const t = tr().libb;
  if (o.status === "overdue") return t.late(-d);
  if (d === 0) return t.today;
  if (d === 1) return t.tomorrow;
  return t.inDays(d);
}
