export const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const MONTHS_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** 1234567 -> "1.234.567" (no sign, no Rp). */
export function num(n: number): string {
  return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Signed amount with a real minus sign: −25.000 / +8.500.000 */
export function signed(n: number): string {
  return (n < 0 ? "−" : "+") + num(n);
}

/** "2026-12-11" -> local Date at midnight, without time-zone drift. */
export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
}

export function shortDate(s: string): string {
  const d = parseDate(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function longToday(s: string): string {
  const d = parseDate(s);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_FULL[d.getMonth()]}`;
}

/** Heading for a day in the ledger, relative to today. */
export function dayLabel(date: string, today: string): string {
  const ago = daysBetween(date, today);
  const d = parseDate(date);
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (ago === 0) return "Hari ini";
  if (ago === 1) return `Kemarin, ${DAYS[d.getDay()]} ${base}`;
  return `${DAYS[d.getDay()]}, ${base}`;
}

/** Short form for a picker button: Hari ini / Kemarin / 9 Des. */
export function dayShort(date: string, today: string): string {
  const ago = daysBetween(date, today);
  if (ago === 0) return "Hari ini";
  if (ago === 1) return "Kemarin";
  return shortDate(date);
}

export function periodLabel(start: string, end: string): string {
  return `${shortDate(start)} – ${shortDate(end)}`;
}

export function clockTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
}
