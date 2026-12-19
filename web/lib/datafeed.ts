import type { Occurrence } from "./types";
import { monthShort, num, parseDate } from "./format";
import { tr } from "@/lib/i18n";

export interface FeedLinks {
  /** What to paste into a calendar app's "subscribe from URL". */
  https: string;
  /** Opens the iPhone/Mac Calendar subscribe prompt. */
  webcal: string;
  /** Opens Google Calendar's "add this calendar" screen. */
  google: string;
}

export function feedLinks(origin: string, path: string): FeedLinks {
  const https = origin.replace(/\/$/, "") + path;
  const webcal = https.replace(/^https?:\/\//, "webcal://");
  return { https, webcal, google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` };
}

/** True when the app is opened on an address Google Calendar or a phone elsewhere cannot reach. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "::1") return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

export interface DateTile {
  key: string;
  day: number;
  month: string;
  name: string;
  amount: string;
}

/** The next unpaid due dates, as they will show up in the calendar. */
export function upcomingTiles(occ: Occurrence[], today: string, n = 3): DateTile[] {
  return occ
    .filter((o) => o.status === "due" && o.due_date >= today)
    .slice(0, n)
    .map((o) => {
      const d = parseDate(o.due_date);
      const amount = o.estimate && o.amount === 0 ? tr().ledger.later : `${o.estimate ? "±" : ""}Rp${num(o.amount)}`;
      return { key: `${o.bill_id}-${o.due_date}`, day: d.getDate(), month: monthShort(d.getMonth()), name: o.name, amount };
    });
}

export type CsvRange = "all" | "this-year" | "last-year";

export function csvQuery(range: CsvRange, today: string): string {
  const y = Number(today.slice(0, 4));
  if (range === "this-year") return `?from=${y}-01-01&to=${y}-12-31`;
  if (range === "last-year") return `?from=${y - 1}-01-01&to=${y - 1}-12-31`;
  return "";
}

/** "baru saja", "35 menit lalu", "3 jam lalu", "2 hari lalu". */
export function agoText(iso: string, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
  const t = tr().libm;
  if (min < 2) return t.justNow;
  if (min < 60) return t.minAgo(min);
  const h = Math.floor(min / 60);
  if (h < 24) return t.hoursAgo(h);
  return t.daysAgo(Math.floor(h / 24));
}
