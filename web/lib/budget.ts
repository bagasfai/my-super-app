import type { BudgetLineView, Category } from "./types";
import { daysBetween } from "./format";

const palette = ["rose", "pandan", "ube", "sky", "gula"];

/** Share of the period that has passed: day 12 of 28 is 12/28. A finished period is 1. */
export function paceOf(start: string, end: string, today: string): { day: number; days: number; pace: number } {
  const days = daysBetween(start, end) + 1;
  const day = Math.min(days, Math.max(0, daysBetween(start, today) + 1));
  return { day, days, pace: days ? day / days : 1 };
}

/** A line is running ahead when its spent share is more than 5 points past the time share. */
export function isAhead(l: Pick<BudgetLineView, "allowance" | "rollover_in" | "spent">, pace: number): boolean {
  const budget = l.allowance + l.rollover_in;
  if (budget <= 0) return l.spent > 0;
  return l.spent / budget > pace + 0.05;
}

/** Bar colour for a line: its first category's colour, otherwise a stable pick from the palette. */
export function lineColor(l: Pick<BudgetLineView, "category_ids">, index: number, categories: Category[]): string {
  for (const id of l.category_ids) {
    for (const c of categories) {
      if (c.id === id && c.color) return c.color;
      const child = c.children?.find((ch) => ch.id === id);
      if (child) return child.color ?? c.color ?? palette[index % palette.length];
    }
  }
  return palette[index % palette.length];
}
