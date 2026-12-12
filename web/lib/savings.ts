import type { Acara, Goal } from "./types";
import { MONTHS, MONTHS_FULL, daysBetween, num, parseDate } from "./format";

/** Widths for a goal's lapis bar, as percent of its target: what is saved, then what this period still asks. */
export function goalBar(g: Pick<Goal, "target_amount" | "saved" | "due_this_period">) {
  const saved = Math.max(0, Math.min(100, (g.saved / g.target_amount) * 100));
  const due = Math.max(0, Math.min(100 - saved, (g.due_this_period / g.target_amount) * 100));
  return { saved, due };
}

/** One line on where a goal stands this payday period, or null when it has no plan. */
export function goalStatus(g: Pick<Goal, "reached" | "due_this_period" | "per_period" | "archived">): string | null {
  if (g.reached) return "Sudah tercapai";
  if (g.archived) return "Diarsipkan";
  if (g.due_this_period > 0) return `Periode ini kurang Rp${num(g.due_this_period)}`;
  if (g.per_period > 0) return "Periode ini sudah disisihkan";
  return null;
}

/** The plan in words: "Rp1.000.000 tiap gajian, target Juni 2027". */
export function goalPlan(g: Pick<Goal, "per_period" | "target_date">): string {
  const parts: string[] = [];
  if (g.per_period > 0) parts.push(`Rp${num(g.per_period)} tiap gajian`);
  if (g.target_date) {
    const d = parseDate(g.target_date);
    parts.push(`target ${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`);
  }
  const s = parts.join(", ");
  return s ? s[0].toUpperCase() + s.slice(1) : "Tanpa jadwal";
}

/** "19–21 Des", "28 Des – 2 Jan", or one day. */
export function eventRange(e: Pick<Acara, "start_date" | "end_date">): string {
  const a = parseDate(e.start_date);
  const b = parseDate(e.end_date);
  if (e.start_date === e.end_date) return `${a.getDate()} ${MONTHS[a.getMonth()]}`;
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`;
  return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/** Where an event is in time, counted from today. */
export function eventWhen(e: Pick<Acara, "start_date" | "end_date" | "days" | "status">, today: string): string {
  if (e.status === "done") return "Selesai";
  if (e.status === "ongoing") return e.days === 1 ? "Hari ini" : `Hari ke-${daysBetween(e.start_date, today) + 1} dari ${e.days}`;
  const n = daysBetween(today, e.start_date);
  const len = e.days === 1 ? "" : `, ${e.days} hari`;
  return (n === 1 ? "Mulai besok" : `Mulai ${n} hari lagi`) + len;
}

/** Events an expense on `date` can be filed under: ongoing or not started yet, the ones covering that date first. */
export function eventsFor(events: Acara[], date: string): { open: Acara[]; covering: Acara | undefined } {
  const open = events.filter((e) => e.status !== "done" || (date >= e.start_date && date <= e.end_date));
  const covering = open.find((e) => date >= e.start_date && date <= e.end_date);
  return { open: covering ? [covering, ...open.filter((e) => e !== covering)] : open, covering };
}
