import { MONTHS, num, parseDate } from "./format";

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
  return `${MONTHS[m.getMonth()]} ${m.getFullYear()}`;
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
  const when = `${monthLabel(date, 0)} sampai ${monthLabel(date, count - 1)}`;
  const feeText = fee > 0 ? `biaya admin Rp${num(fee)} di bulan pertama` : null;
  if (monthly > 0 && monthly < base) {
    return { line: `Tagihan per bulan minimal Rp${num(base)}, itu pokoknya saja.`, note: null, tooLow: true };
  }
  const interest = monthly > 0 ? monthly - base : 0;
  if (interest === 0) {
    const tail = slices[count - 1] !== base ? ` (terakhir Rp${num(slices[count - 1])})` : "";
    return { line: `Rp${num(base)} per bulan${tail}, ${when}`, note: ["Tanpa bunga", feeText].filter(Boolean).join(", ") + ".", tooLow: false };
  }
  return {
    line: `Rp${num(monthly)} per bulan, ${when}`,
    note: [`Pokok ${num(base)} + bunga ${num(interest)}`, `total bunga Rp${num(interest * count)}`, feeText].filter(Boolean).join(", ") + ".",
    tooLow: false,
  };
}
