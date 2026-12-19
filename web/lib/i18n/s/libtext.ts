import { pair } from "../pair";

export const libq = pair(
  {
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    everyDay: "Every day", weekdays: "Mon–Fri", weekend: "Sat–Sun", anytime: "Any time",
  },
  {
    days: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
    everyDay: "Tiap hari", weekdays: "Sen–Jum", weekend: "Sab–Min", anytime: "Kapan saja",
  },
);

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};

export const libb = pair(
  {
    overdue: "Past due", before: "Before payday", after: "After payday",
    endOfMonth: "end of month", dayOf: (d: number) => `the ${ordinal(d)}`,
    yearly: (dayMonth: string) => `Every ${dayMonth}`, every: (day: string) => `Every month on ${day}`,
    late: (n: number) => `${n} day${n === 1 ? "" : "s"} late`, today: "Today", tomorrow: "Tomorrow",
    inDays: (n: number) => `In ${n} days`,
  },
  {
    overdue: "Lewat jatuh tempo", before: "Sebelum gajian", after: "Setelah gajian",
    endOfMonth: "akhir bulan", dayOf: (d: number) => `tgl ${d}`,
    yearly: (dayMonth: string) => `Tiap ${dayMonth}`, every: (day: string) => `Tiap ${day}`,
    late: (n: number) => `Lewat ${n} hari`, today: "Hari ini", tomorrow: "Besok",
    inDays: (n: number) => `${n} hari lagi`,
  },
);

export const libs = pair(
  {
    reached: "Reached", archived: "Archived",
    shortThisPeriod: (v: string) => `Rp${v} short this period`, setAside: "Set aside for this period",
    perPayday: (v: string) => `Rp${v} every payday`, target: (when: string) => `target ${when}`, noPlan: "No schedule",
    done: "Done", today: "Today", dayOf: (n: number, total: number) => `Day ${n} of ${total}`,
    lenDays: (n: number) => `, ${n} days`, startsTomorrow: "Starts tomorrow", startsIn: (n: number) => `Starts in ${n} days`,
  },
  {
    reached: "Sudah tercapai", archived: "Diarsipkan",
    shortThisPeriod: (v: string) => `Periode ini kurang Rp${v}`, setAside: "Periode ini sudah disisihkan",
    perPayday: (v: string) => `Rp${v} tiap gajian`, target: (when: string) => `target ${when}`, noPlan: "Tanpa jadwal",
    done: "Selesai", today: "Hari ini", dayOf: (n: number, total: number) => `Hari ke-${n} dari ${total}`,
    lenDays: (n: number) => `, ${n} hari`, startsTomorrow: "Mulai besok", startsIn: (n: number) => `Mulai ${n} hari lagi`,
  },
);

export const libi = pair(
  {
    range: (a: string, b: string) => `${a} to ${b}`,
    fee: (v: string) => `Rp${v} admin fee in the first month`,
    tooLow: (v: string) => `The monthly bill must be at least Rp${v}, which is the principal alone.`,
    last: (v: string) => ` (last one Rp${v})`,
    perMonth: (v: string, tail: string, when: string) => `Rp${v} a month${tail}, ${when}`,
    noInterest: "Interest-free",
    principal: (base: string, interest: string) => `Principal ${base} + interest ${interest}`,
    totalInterest: (v: string) => `total interest Rp${v}`,
  },
  {
    range: (a: string, b: string) => `${a} sampai ${b}`,
    fee: (v: string) => `biaya admin Rp${v} di bulan pertama`,
    tooLow: (v: string) => `Tagihan per bulan minimal Rp${v}, itu pokoknya saja.`,
    last: (v: string) => ` (terakhir Rp${v})`,
    perMonth: (v: string, tail: string, when: string) => `Rp${v} per bulan${tail}, ${when}`,
    noInterest: "Tanpa bunga",
    principal: (base: string, interest: string) => `Pokok ${base} + bunga ${interest}`,
    totalInterest: (v: string) => `total bunga Rp${v}`,
  },
);

export const libm = pair(
  {
    justNow: "just now", minAgo: (n: number) => `${n} min ago`, hoursAgo: (n: number) => `${n} h ago`, daysAgo: (n: number) => `${n} days ago`,
    same: "about the same as usual",
    vsUsual: (v: string, more: boolean) => `${v} ${more ? "more" : "less"} than usual`,
    million: (v: string) => `${v}M`, thousand: (v: string) => `${v}K`,
    pickPartCat: "Pick a category for each part first.", fillPartAmt: "Enter an amount for each part first.",
    partsOver: (v: string) => `The parts are Rp${v} more than the total.`,
    trillion: (v: string) => `Rp${v} trillion`, billion: (v: string) => `Rp${v} billion`, millionW: (v: string) => `Rp${v} million`,
    years: (n: number) => `${n} yr${n === 1 ? "" : "s"}`, months: (n: number) => `${n} mo`, zeroMonths: "0 mo",
  },
  {
    justNow: "baru saja", minAgo: (n: number) => `${n} menit lalu`, hoursAgo: (n: number) => `${n} jam lalu`, daysAgo: (n: number) => `${n} hari lalu`,
    same: "sama seperti biasanya",
    vsUsual: (v: string, more: boolean) => `${v} ${more ? "lebih banyak" : "lebih sedikit"} dari biasanya`,
    million: (v: string) => `${v} jt`, thousand: (v: string) => `${v} rb`,
    pickPartCat: "Pilih kategori tiap bagian dulu.", fillPartAmt: "Isi nominal tiap bagian dulu.",
    partsOver: (v: string) => `Bagian-bagiannya lebih Rp${v} dari totalnya.`,
    trillion: (v: string) => `Rp${v} triliun`, billion: (v: string) => `Rp${v} miliar`, millionW: (v: string) => `Rp${v} juta`,
    years: (n: number) => `${n} tahun`, months: (n: number) => `${n} bulan`, zeroMonths: "0 bulan",
  },
);

export const ledger = pair(
  {
    transfer: "Transfer", opening: "Opening balance", more: (first: string, n: number) => `${first} + ${n} more`,
    noCategory: "No category", to: (from: string, to: string) => `${from} to ${to}`,
    failed: "failed to send", waiting: "not sent yet", parts: (n: number) => `${n} categories`, instalment: (n: number) => `${n}x instalment`,
    later: "to follow", limitLeft: (v: string) => `limit left ${v}`,
  },
  {
    transfer: "Transfer", opening: "Saldo awal", more: (first: string, n: number) => `${first} + ${n} lainnya`,
    noCategory: "Tanpa kategori", to: (from: string, to: string) => `${from} ke ${to}`,
    failed: "gagal terkirim", waiting: "belum terkirim", parts: (n: number) => `${n} kategori`, instalment: (n: number) => `cicilan ${n}x`,
    later: "menyusul", limitLeft: (v: string) => `sisa limit ${v}`,
  },
);
