import { num } from "./format";

export const MAX_PARTS = 12;

export interface Part { catId: string | null; amount: number }

/** The last part takes whatever the others leave of the total, so the parts always add up. */
export function withRemainder(total: number, parts: Part[]): Part[] {
  if (parts.length === 0) return parts;
  const given = parts.slice(0, -1).reduce((s, p) => s + p.amount, 0);
  return [...parts.slice(0, -1), { ...parts[parts.length - 1], amount: total - given }];
}

/** Why the parts can't be saved yet, or null when they can. */
export function splitProblem(total: number, parts: Part[]): string | null {
  const full = withRemainder(total, parts);
  if (full.some((p) => !p.catId)) return "Pilih kategori tiap bagian dulu.";
  if (full.slice(0, -1).some((p) => p.amount <= 0)) return "Isi nominal tiap bagian dulu.";
  const rest = full[full.length - 1].amount;
  if (rest <= 0) return `Bagian-bagiannya lebih Rp${num(-rest)} dari totalnya.`;
  return null;
}

/** Widths for the lapis bar, as percent of the total. */
export function partWidths(total: number, parts: Part[]): number[] {
  if (total <= 0) return parts.map(() => 0);
  return withRemainder(total, parts).map((p) => Math.max(0, Math.min(100, (p.amount / total) * 100)));
}
