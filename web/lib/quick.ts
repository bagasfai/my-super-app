import { currentLang, tr } from "@/lib/i18n";
export const dayLabels = () => tr().libq.days;

const pad = (n: number) => String(n).padStart(2, "0");

/** Minutes after midnight as "11.00" in Indonesian, "11:00" in English. */
export function clock(m: number): string {
  return `${pad(Math.floor(m / 60))}${currentLang() === "en" ? ":" : "."}${pad(m % 60)}`;
}

/** "11.00" or "11:00" or "11" back to minutes; null when it isn't a time. */
export function parseClock(v: string): number | null {
  const m = v.trim().match(/^(\d{1,2})(?:[.:](\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Which days a weekdays mask covers, written as a person would say it. Bit 0 is Senin. */
export function daysText(mask: number): string {
  const t = tr().libq;
  if (mask === 127) return t.everyDay;
  if (mask === 0b0011111) return t.weekdays;
  if (mask === 0b1100000) return t.weekend;
  return t.days.filter((_, i) => mask & (1 << i)).join(", ");
}

/** When a template is offered: "11.00–14.00, Sen–Jum", or just the days when it has no window. */
export function whenText(start: number | null, end: number | null, mask: number): string {
  const days = daysText(mask);
  if (start === null || end === null) return mask === 127 ? tr().libq.anytime : days;
  const w = `${clock(start)}–${clock(end)}`;
  return mask === 127 ? w : `${w}, ${days}`;
}

/** A window as percent spans of a 24-hour track; one that wraps past midnight becomes two spans. */
export function trackSpans(start: number | null, end: number | null): { left: number; width: number }[] {
  const pct = (m: number) => (m / 1440) * 100;
  if (start === null || end === null) return [{ left: 0, width: 100 }];
  if (start <= end) return [{ left: pct(start), width: Math.max(pct(end - start), 0.8) }];
  return [{ left: pct(start), width: 100 - pct(start) }, { left: 0, width: pct(end) }];
}
