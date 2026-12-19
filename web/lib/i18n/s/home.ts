import { pair } from "../pair";

export const home = pair(
  {
    queued: (name: string, amount: string) => `${name} Rp${amount} saved on this phone, sent once there's signal`,
    recorded: (name: string, amount: string) => `${name} Rp${amount} recorded`,
    undone: (name: string) => `${name} undone`,
    undo: "Undo",
    needAccount: "Add an account first (cash, bank, e-wallet) with its balance, then you can start recording.",
    addAccount: "Add account",
    emptyCurrent: "No transactions in this period yet. Tap + to record the first one.",
    emptyPast: "No transactions in this period.",
    loadingMore: "Loading…",
    addTxn: "Add transaction",
  },
  {
    queued: (name: string, amount: string) => `${name} Rp${amount} disimpan di HP, dikirim begitu ada sinyal`,
    recorded: (name: string, amount: string) => `${name} Rp${amount} dicatat`,
    undone: (name: string) => `${name} dibatalkan`,
    undo: "Batal",
    needAccount: "Tambah akun dulu (tunai, bank, e-wallet) beserta saldonya, baru bisa mulai mencatat.",
    addAccount: "Tambah akun",
    emptyCurrent: "Belum ada transaksi di periode ini. Tekan + untuk mencatat yang pertama.",
    emptyPast: "Tidak ada transaksi di periode ini.",
    loadingMore: "Memuat…",
    addTxn: "Catat transaksi",
  },
);
