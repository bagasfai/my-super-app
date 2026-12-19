import { pair } from "../pair";

export const settings = pair(
  {
    catEmpty: "Set up income and expense categories, each with its own icon.",
    catCount: (e: number, i: number) => `${e} expense, ${i} income. Add, change icons or delete.`,
    top: "Settings", title: "Settings & backup", categories: "Categories",
    language: "Language", languageNote: "Changes the app's words, dates and number format on this device.",
    quick: "Quick entry", add: "Add",
    quickNote: "Shows up on Transactions at its time; one tap records it. Ones used today hide until tomorrow.",
    quickEmpty: "Nothing yet. Start with the most frequent, like lunch or morning coffee.",
    hidden: "hidden", fillAmount: "Enter amount", fillAmountLower: "enter amount",
    rules: "Auto-fill category", rulesNote: "When you record, a word in the note picks the category. The top rule wins if several match.",
    rulesEmpty: "Nothing yet. Example: a note containing “grab” becomes Transport.",
    becomes: "becomes", onlyFrom: (name: string) => `Only from ${name}`, account: "account", inactive: "Inactive",
  },
  {
    catEmpty: "Atur kategori pemasukan dan pengeluaran, lengkap dengan ikonnya.",
    catCount: (e: number, i: number) => `${e} pengeluaran, ${i} pemasukan. Tambah, ubah ikon, atau hapus.`,
    top: "Atur", title: "Atur & backup", categories: "Kategori",
    language: "Bahasa", languageNote: "Mengubah kata, tanggal, dan format angka di aplikasi ini, di perangkat ini.",
    quick: "Catat cepat", add: "Tambah",
    quickNote: "Muncul di Transaksi pada jamnya, sekali tap langsung tercatat. Yang sudah dipakai hari ini disembunyikan sampai besok.",
    quickEmpty: "Belum ada. Mulai dari yang paling sering, misalnya makan siang atau kopi pagi.",
    hidden: "disembunyikan", fillAmount: "Isi nominal", fillAmountLower: "isi nominal",
    rules: "Isi kategori otomatis", rulesNote: "Waktu mencatat, kata di catatan memilihkan kategorinya. Aturan paling atas menang kalau ada yang sama-sama cocok.",
    rulesEmpty: "Belum ada. Contoh: catatan berisi “grab” jadi Transport.",
    becomes: "jadi", onlyFrom: (name: string) => `Hanya dari ${name}`, account: "akun", inactive: "Nonaktif",
  },
);
