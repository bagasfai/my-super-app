import { MONTHS_FULL, parseDate } from "./format";

/** Withdraw 4% a year: the pile has to be 25 years of spending. */
export const FIRE_MULTIPLE = 25;
const MAX_MONTHS = 100 * 12;

export type FireInputs = {
  today: string;
  age: number;
  targetAge: number;
  returnPct: number;
  inflationPct: number;
  monthlySpend: number;
  contribution: number;
  invested: number;
};

export type FirePlanResult = {
  /** Today's rupiah: spending a year times 25. */
  target: number;
  /** The same target in the rupiah of the FIRE year, after inflation. */
  nominalTarget: number | null;
  /** Months until the pile reaches the target; 0 = already there; null = never within 100 years. */
  months: number | null;
  fireAge: number | null;
  fireDate: string | null;
  /** Monthly saving (today's rupiah, rising with inflation) needed to be done by targetAge. */
  required: number;
  /** Pile at the start of each year of age, from now until a few years past the later of FIRE and the target age. */
  series: { age: number; value: number }[];
};

/** Monthly growth after inflation, so every number stays in today's rupiah. */
export function realMonthlyRate(returnPct: number, inflationPct: number): number {
  return Math.pow((1 + returnPct / 100) / (1 + inflationPct / 100), 1 / 12) - 1;
}

export function fireNumber(monthlySpend: number): number {
  return Math.max(monthlySpend, 0) * 12 * FIRE_MULTIPLE;
}

/** Months of saving `contribution` at `rate` until `invested` grows to `target`. */
export function monthsToFire(invested: number, contribution: number, rate: number, target: number): number | null {
  if (target <= 0 || invested >= target) return 0;
  let v = invested;
  for (let m = 1; m <= MAX_MONTHS; m++) {
    v = v * (1 + rate) + contribution;
    if (v >= target) return m;
  }
  return null;
}

/** Monthly saving that reaches `target` in `months`, rounded up to the next thousand. */
export function requiredMonthly(invested: number, target: number, rate: number, months: number): number {
  if (months <= 0) return invested >= target ? 0 : Math.ceil((target - invested) / 1000) * 1000;
  const grown = invested * Math.pow(1 + rate, months);
  if (grown >= target) return 0;
  const factor = rate === 0 ? months : (Math.pow(1 + rate, months) - 1) / rate;
  return Math.ceil((target - grown) / factor / 1000) * 1000;
}

export function addMonths(iso: string, months: number): string {
  const d = parseDate(iso);
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/** "Maret 2045" */
export function monthYear(iso: string): string {
  const d = parseDate(iso);
  return `${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`;
}

/** "18 tahun 4 bulan" / "7 bulan" */
export function duration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y > 0 ? `${y} tahun` : "", m > 0 ? `${m} bulan` : ""].filter(Boolean).join(" ") || "0 bulan";
}

export function planFire(i: FireInputs): FirePlanResult {
  const rate = realMonthlyRate(i.returnPct, i.inflationPct);
  const target = fireNumber(i.monthlySpend);
  const months = monthsToFire(i.invested, i.contribution, rate, target);
  const toTarget = Math.max((i.targetAge - i.age) * 12, 0);
  const required = requiredMonthly(i.invested, target, rate, toTarget);

  const fireYears = months === null ? 0 : Math.ceil(months / 12);
  const span = Math.min(Math.max(fireYears, i.targetAge - i.age, 1) + 3, 60);
  const series: { age: number; value: number }[] = [];
  let v = i.invested;
  for (let y = 0; y <= span; y++) {
    series.push({ age: i.age + y, value: Math.round(v) });
    for (let m = 0; m < 12; m++) v = v * (1 + rate) + i.contribution;
  }

  return {
    target,
    nominalTarget: months === null ? null : Math.round(target * Math.pow(1 + i.inflationPct / 100, months / 12)),
    months,
    fireAge: months === null ? null : Math.floor(i.age + months / 12),
    fireDate: months === null ? null : addMonths(i.today, months),
    required,
    series,
  };
}

/** Big rupiah in words, for a rough figure: "Rp4,6 miliar", "Rp850 juta". */
export function rpWords(n: number): string {
  const f = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  if (n >= 1e12) return `Rp${f(n / 1e12)} triliun`;
  if (n >= 1e9) return `Rp${f(n / 1e9)} miliar`;
  if (n >= 1e6) return `Rp${Math.round(n / 1e6)} juta`;
  return `Rp${Math.round(n).toLocaleString("id-ID")}`;
}
