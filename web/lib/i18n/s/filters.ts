import { pair } from "../pair";

export const filters = pair(
  {
    kind: { expense: "Out", income: "In", transfer: "Transfer" } as Record<string, string>,
    category: "Category", allTime: "All time", wallet: "Wallet", without: (n: string) => `without #${n}`,
    search: "Search transactions", searchPh: "Search notes, categories, wallets, amounts", clearSearch: "Clear search",
    filter: "Filter", filterN: (n: number) => `Filter, ${n} active`, saved: "Saved filters", all: "All", active: "Active filters",
    remove: (l: string) => `Remove ${l}`, none: "No matching transactions.",
    summaryPre: (n: number) => `${n} transaction${n === 1 ? "" : "s"}. Out `, summaryMid: ", in ", searching: "Searching…",
    saveThis: "Save this filter", allCats: "All categories", allOf: (n: string) => `All ${n}`,
    title: "Filter transactions", time: "Time", openPeriod: "Open period", type: "Type", allWallets: "All wallets",
    tagHint: "Tap once for transactions with that tag, tap again to exclude it.",
    tagState: { with: "only with it", without: "excluded", off: "not used" } as Record<string, string>,
    reset: "Clear", show: "Show", isSaved: "This is the saved filter ", update: (n: string) => `Update ${n}`, del: (n: string) => `Delete ${n}`,
    saveAs: "Save as filter", savePh: "For example: No dates", save: "Save",
  },
  {
    kind: { expense: "Keluar", income: "Masuk", transfer: "Transfer" } as Record<string, string>,
    category: "Kategori", allTime: "Semua waktu", wallet: "Wallet", without: (n: string) => `tanpa #${n}`,
    search: "Cari transaksi", searchPh: "Cari catatan, kategori, wallet, nominal", clearSearch: "Hapus pencarian",
    filter: "Filter", filterN: (n: number) => `Filter, ${n} aktif`, saved: "Filter tersimpan", all: "Semua", active: "Filter aktif",
    remove: (l: string) => `Lepas ${l}`, none: "Tidak ada transaksi yang cocok.",
    summaryPre: (n: number) => `${n} transaksi. Keluar `, summaryMid: ", masuk ", searching: "Mencari…",
    saveThis: "Simpan filter ini", allCats: "Semua kategori", allOf: (n: string) => `Semua ${n}`,
    title: "Filter transaksi", time: "Waktu", openPeriod: "Periode yang dibuka", type: "Jenis", allWallets: "Semua wallet",
    tagHint: "Ketuk sekali untuk yang punya tag itu, ketuk lagi untuk mengecualikannya.",
    tagState: { with: "hanya yang punya", without: "dikecualikan", off: "tidak dipakai" } as Record<string, string>,
    reset: "Kosongkan", show: "Tampilkan", isSaved: "Ini filter tersimpan ", update: (n: string) => `Perbarui ${n}`, del: (n: string) => `Hapus ${n}`,
    saveAs: "Simpan sebagai filter", savePh: "Misalnya: Tanpa date", save: "Simpan",
  },
);
