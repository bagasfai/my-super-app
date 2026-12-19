import { monthShort, num, parseDate } from "./format";
import { tr } from "@/lib/i18n";

export const SPLIT_CHOICES = [3, 6, 12] as const;
export const SPLIT_MIN = 2;
export const SPLIT_MAX = 36;

/** Month slice amounts the way the API spreads a card purchase: even, the last takes the remainder. */
export function sliceAmounts(amount: number, count: number): number[] {
  const base = Math.trunc(amount / count);
  return Array.from({ length: count }, (_, k) => (k === count - 1 ? amount - base * (count - 1) : base));
}

function monthLabel(date: string, add: number): string {
  const d = parseDate(date);
  const m = new Date(d.getFullYear(), d.getMonth() + add, 1);
  return `${monthShort(m.getMonth())} ${m.getFullYear()}`;
}

/** Digits typed into a rupiah field, as a number (0 when empty). */
export function rupiahInput(text: string): number {
  const d = text.replace(/\D/g, "").slice(0, 12);
  return d ? parseInt(d, 10) : 0;
}

/**
 * What the split costs, in one or two lines. monthly is the bank's bill a month (0 = interest-free).
 * Returns null when the amount is too small to split.
 */
export function splitSummary(amount: number, count: number, date: string, monthly = 0, fee = 0):
  { line: string; note: string | null; tooLow: boolean } | null {
  if (count < SPLIT_MIN || amount < count) return null;
  const slices = sliceAmounts(amount, count);
  const base = slices[0];
  const t = tr().libi;
  const when = t.range(monthLabel(date, 0), monthLabel(date, count - 1));
  const feeText = fee > 0 ? t.fee(num(fee)) : null;
  if (monthly > 0 && monthly < base) {
    return { line: t.tooLow(num(base)), note: null, tooLow: true };
  }
  const interest = monthly > 0 ? monthly - base : 0;
  if (interest === 0) {
    const tail = slices[count - 1] !== base ? t.last(num(slices[count - 1])) : "";
    return { line: t.perMonth(num(base), tail, when), note: [t.noInterest, feeText].filter(Boolean).join(", ") + ".", tooLow: false };
  }
  return {
    line: t.perMonth(num(monthly), "", when),
    note: [t.principal(num(base), num(interest)), t.totalInterest(num(interest * count)), feeText].filter(Boolean).join(", ") + ".",
    tooLow: false,
  };
}
