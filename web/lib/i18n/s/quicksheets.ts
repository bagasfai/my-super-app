import { pair } from "../pair";

export const qs = pair(
  {
    kind: "Type", pickCat: "Pick category", timeFormat: (ex: string) => `Write the time like ${ex}`,
    saved: (n: string) => `${n} saved`, added: (n: string) => `${n} added to quick entry`, deleted: (n: string) => `${n} deleted`,
    edit: "Edit quick entry", add: "Add quick entry", name: "Name", namePh: "Lunch, Coffee, Parking…",
    amount: "Amount (Rp)", amountPh: "Leave empty if it changes each time", category: "Category", account: "Account",
    lastAccount: "Last used account", note: "Note", optional: "Optional",
    when: "When it shows", anytime: "Any time", timed: "Certain hours", from: "From", to: "Until", days: "Days",
    showOnTxn: "Show on Transactions",
    confirmDelete: (n: string) => `Delete ${n}? Transactions already recorded stay.`, deleteQuick: "Delete quick entry",
    rule: "Rule", ruleSaved: "Rule saved", ruleAdded: "Rule added", ruleDeleted: "Rule deleted",
    editRule: "Edit rule", addRule: "Add rule",
    ruleNote: "When you record, if the note contains this word, the category is filled in. You can still change it before saving.",
    ifNote: "If the note contains", fromAccount: "From account", anyAccount: "Any account", setCategory: "Set category",
    ruleActive: "Rule active", deleteRule: "Delete rule",
  },
  {
    kind: "Jenis", pickCat: "Pilih kategori", timeFormat: (ex: string) => `Tulis jamnya seperti ${ex}`,
    saved: (n: string) => `${n} disimpan`, added: (n: string) => `${n} ditambahkan ke catat cepat`, deleted: (n: string) => `${n} dihapus`,
    edit: "Ubah catat cepat", add: "Tambah catat cepat", name: "Nama", namePh: "Makan siang, Kopi, Parkir…",
    amount: "Nominal (Rp)", amountPh: "Kosongkan kalau tiap kali beda", category: "Kategori", account: "Akun",
    lastAccount: "Akun yang terakhir dipakai", note: "Catatan", optional: "Opsional",
    when: "Kapan muncul", anytime: "Kapan saja", timed: "Jam tertentu", from: "Dari jam", to: "Sampai jam", days: "Hari",
    showOnTxn: "Tampilkan di Transaksi",
    confirmDelete: (n: string) => `Hapus ${n}? Transaksi yang sudah dicatat tetap ada.`, deleteQuick: "Hapus catat cepat",
    rule: "Aturan", ruleSaved: "Aturan disimpan", ruleAdded: "Aturan ditambahkan", ruleDeleted: "Aturan dihapus",
    editRule: "Ubah aturan", addRule: "Tambah aturan",
    ruleNote: "Waktu mencatat, kalau catatannya berisi kata ini, kategorinya langsung terisi. Kamu tetap bisa menggantinya sebelum menyimpan.",
    ifNote: "Kalau catatan berisi", fromAccount: "Dari akun", anyAccount: "Akun apa saja", setCategory: "Isi kategori",
    ruleActive: "Aturan aktif", deleteRule: "Hapus aturan",
  },
);
