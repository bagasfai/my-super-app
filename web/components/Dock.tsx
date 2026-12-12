"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavBills, NavBudget, NavList, NavReport, NavSavings, NavWallet } from "./Icons";

const items = [
  { href: "/", label: "Transaksi", Icon: NavList },
  { href: "/anggaran", label: "Anggaran", Icon: NavBudget },
  { href: "/wallet", label: "Wallet", Icon: NavWallet },
  { href: "/tagihan", label: "Tagihan", Icon: NavBills },
  { href: "/tabungan", label: "Tabungan", Icon: NavSavings },
  { href: "/laporan", label: "Laporan", Icon: NavReport },
];

export function Dock() {
  const path = usePathname();
  return (
    <nav aria-label="Menu utama" className="dock">
      <span className="dock-brand disp" aria-hidden="true">Super App</span>
      {items.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          <Icon />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
