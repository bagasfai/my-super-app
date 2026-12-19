import { currentLang } from "./i18n/lang";

const NAMES = {
  id: {
    days: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
    months: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
    monthsFull: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
    today: "Hari ini", yesterday: "Kemarin",
  },
  en: {
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    monthsFull: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    today: "Today", yesterday: "Yesterday",
  },
};
const names = () => NAMES[currentLang()];

export const dayName = (i: number) => names().days[i];
export const monthShort = (i: number) => names().months[i];
export const monthFull = (i: number) => names().monthsFull[i];
export const locale = () => (currentLang() === "en" ? "en-US" : "id-ID");
export const dec = (v: number, max = 1) => v.toLocaleString(locale(), { maximumFractionDigits: max });

/** 1234567 -> "1.234.567" in Indonesian, "1,234,567" in English (no sign, no Rp). */
export function num(n: number): string {
  const sep = currentLang() === "en" ? "," : ".";
  return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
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

/** "19 Des" / "Dec 19" */
export function shortDate(s: string): string {
  const d = parseDate(s);
  return dayMonth(d.getDate(), names().months[d.getMonth()]);
}

export const dayMonth = (day: number | string, month: string) => (currentLang() === "en" ? `${month} ${day}` : `${day} ${month}`);

export function longToday(s: string): string {
  const d = parseDate(s);
  return `${names().days[d.getDay()]}, ${dayMonth(d.getDate(), names().monthsFull[d.getMonth()])}`;
}

/** Heading for a day in the ledger, relative to today. */
export function dayLabel(date: string, today: string): string {
  const ago = daysBetween(date, today);
  const d = parseDate(date);
  const n = names();
  const base = dayMonth(d.getDate(), n.months[d.getMonth()]);
  if (ago === 0) return n.today;
  if (ago === 1) return `${n.yesterday}, ${n.days[d.getDay()]} ${base}`;
  return `${n.days[d.getDay()]}, ${base}`;
}

/** Short form for a picker button: Today / Yesterday / Dec 9. */
export function dayShort(date: string, today: string): string {
  const ago = daysBetween(date, today);
  if (ago === 0) return names().today;
  if (ago === 1) return names().yesterday;
  return shortDate(date);
}

export function periodLabel(start: string, end: string): string {
  return `${shortDate(start)} – ${shortDate(end)}`;
}

export function clockTime(iso: string): string {
  const d = new Date(iso);
  const sep = currentLang() === "en" ? ":" : ".";
  return `${String(d.getHours()).padStart(2, "0")}${sep}${String(d.getMinutes()).padStart(2, "0")}`;
}
