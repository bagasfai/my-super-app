import { pair } from "../pair";

export const sync = pair(
  {
    failed: (n: number) => `${n} failed to send`,
    waiting: (n: number) => `${n} not sent yet`,
    sending: (n: number) => `Sending ${n}`,
    offline: "Offline",
    openQueue: (text: string) => `${text}. See queue`,
    title: "Send queue",
    leadEmpty: "No signal. Transactions you record now are kept on this phone, then sent as soon as you're connected.",
    leadFailed: (n: number) => `The server refused ${n} transaction${n === 1 ? "" : "s"}. Read why, then delete or send again.`,
    leadOffline: "Saved on this phone. Sent automatically once there's signal, in the order you recorded them.",
    leadSending: "Sending to the server.",
    refused: "refused", waitingTag: "waiting",
    deleteItem: (label: string, amount: string) => `Delete ${label} Rp${amount}`,
    waitSignal: "Waiting for signal", sendAgain: "Send again", sendNow: "Send now",
  },
  {
    failed: (n: number) => `${n} gagal terkirim`,
    waiting: (n: number) => `${n} belum terkirim`,
    sending: (n: number) => `Mengirim ${n}`,
    offline: "Offline",
    openQueue: (text: string) => `${text}. Lihat antrean`,
    title: "Antrean kirim",
    leadEmpty: "Tidak ada sinyal. Transaksi yang dicatat sekarang disimpan di HP dulu, lalu dikirim otomatis begitu tersambung.",
    leadFailed: (n: number) => `Server menolak ${n} transaksi. Baca alasannya, lalu hapus atau coba kirim lagi.`,
    leadOffline: "Tersimpan di HP ini. Dikirim otomatis begitu ada sinyal, urut sesuai waktu dicatat.",
    leadSending: "Lagi dikirim ke server.",
    refused: "ditolak", waitingTag: "menunggu",
    deleteItem: (label: string, amount: string) => `Hapus ${label} Rp${amount}`,
    waitSignal: "Menunggu sinyal", sendAgain: "Coba kirim lagi", sendNow: "Kirim sekarang",
  },
);

export const install = pair(
  {
    title: "Add to home screen",
    note: "Opens like a regular app, and you can still record without signal. Transactions are sent once you're back online.",
    button: "Install",
    ios: "In Safari, tap Share, then choose Add to Home Screen.",
    manual: "Open the browser menu, then choose Install app or Add to home screen.",
  },
  {
    title: "Pasang di layar utama",
    note: "Terbuka seperti aplikasi biasa, dan tetap bisa dipakai mencatat waktu tidak ada sinyal. Transaksinya dikirim begitu tersambung lagi.",
    button: "Pasang",
    ios: "Di Safari, tekan tombol Bagikan, lalu pilih Tambah ke Layar Utama.",
    manual: "Buka menu browser, lalu pilih Pasang aplikasi atau Tambahkan ke layar utama.",
  },
);

export const quick = pair(
  {
    label: "Quick entries",
    until: (time: string) => `until ${time}`,
    recordInstant: (name: string, amount: string, acc: string) => `Record ${name} Rp${amount} from ${acc}`,
    recordAsk: (name: string) => `Record ${name}, enter amount`,
    enterAmount: "Enter amount",
    newTitle: "Make a quick entry",
    newMeta: "One tap for the regular ones, like morning coffee or lunch",
    manage: "Manage quick entries", manageShort: "Manage",
  },
  {
    label: "Catat cepat",
    until: (time: string) => `sampai ${time}`,
    recordInstant: (name: string, amount: string, acc: string) => `Catat ${name} Rp${amount} dari ${acc}`,
    recordAsk: (name: string) => `Catat ${name}, isi nominal`,
    enterAmount: "Isi nominal",
    newTitle: "Buat catat cepat",
    newMeta: "Sekali tap untuk yang rutin, seperti kopi pagi atau makan siang",
    manage: "Atur catat cepat", manageShort: "Atur",
  },
);

export const safe = pair(
  {
    title: "Safe to spend today",
    paydayTomorrow: "payday tomorrow",
    paydayIn: (n: number) => `payday in ${n} days`,
    billsBefore: "Bills & instalments before payday", routineLeft: "Routine budget left",
    savingsPending: "Savings not moved yet", eventLeft: "Event budget left",
    usedPct: (pct: number) => `${pct} percent of today's allowance used`,
    spentOf: (spent: string, daily: string) => `Rp${spent} spent of Rp${daily} today`,
    morning: "Spendable balance this morning",
    splitDays: (n: number) => `Split over ${n} day${n === 1 ? "" : "s"}`,
    perDay: (v: string) => `${v}/day`,
    routineNote: (v: string) => `Routine spending today (${v}) comes out of the routine budget, so it doesn't reduce the daily allowance.`,
  },
  {
    title: "Aman dipakai hari ini",
    paydayTomorrow: "gajian besok",
    paydayIn: (n: number) => `gajian ${n} hari lagi`,
    billsBefore: "Tagihan & cicilan sebelum gajian", routineLeft: "Sisa anggaran rutin",
    savingsPending: "Tabungan yang belum dipindah", eventLeft: "Sisa anggaran acara",
    usedPct: (pct: number) => `Terpakai ${pct} persen dari jatah hari ini`,
    spentOf: (spent: string, daily: string) => `Sudah keluar Rp${spent} dari jatah Rp${daily}`,
    morning: "Saldo yang bisa dipakai pagi ini",
    splitDays: (n: number) => `Dibagi ${n} hari`,
    perDay: (v: string) => `${v}/hari`,
    routineNote: (v: string) => `Pengeluaran Rutin hari ini (${v}) diambil dari sisa anggaran rutin, jadi tidak mengurangi jatah harian.`,
  },
);
