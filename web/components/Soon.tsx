import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function Soon({ title, what }: { title: string; what: string }) {
  return (
    <main className="screen">
      <header className="topbar"><div className="topbar-date" /><ThemeToggle /></header>
      <h1 className="disp page-title">{title}</h1>
      <div className="empty">
        <p>{what} Menu ini dibangun setelah Transaksi dan Wallet. Sementara itu, catat pengeluaran di Transaksi.</p>
        <Link href="/">Ke Transaksi</Link>
      </div>
    </main>
  );
}
