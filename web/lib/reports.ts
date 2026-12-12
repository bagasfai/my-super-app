import { num } from "./format";

/** A round axis top a bit above the largest value: 1, 2 or 5 times a power of ten. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** SVG path through a running total, x by day index (0..days-1), y flipped so 0 sits on the floor. */
export function linePath(values: number[], days: number, max: number, w: number, h: number): string {
  if (values.length === 0) return "";
  const x = (i: number) => (days <= 1 ? 0 : (i / (days - 1)) * w);
  const y = (v: number) => h - (v / max) * h;
  return values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
}

/** "645.000 lebih banyak dari biasanya" / "lebih sedikit" / "sama". */
export function versusNormal(actual: number, normal: number): string {
  const d = actual - normal;
  if (Math.abs(d) < Math.max(1000, normal * 0.03)) return "sama seperti biasanya";
  return `${num(d)} ${d > 0 ? "lebih banyak" : "lebih sedikit"} dari biasanya`;
}

/** Short tick for a rupiah axis: 1,5 jt / 750 rb. */
export function shortRp(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (v >= 1_000) return `${Math.round(v / 1_000)} rb`;
  return String(v);
}
