"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavBills, NavBudget, NavList, NavReport, NavSavings, NavWallet } from "./Icons";
import { useT } from "@/lib/i18n";

const items = [
  { href: "/", key: "home" as const, Icon: NavList },
  { href: "/budget", key: "budget" as const, Icon: NavBudget },
  { href: "/wallet", key: "wallet" as const, Icon: NavWallet },
  { href: "/bills", key: "bills" as const, Icon: NavBills },
  { href: "/savings", key: "savings" as const, Icon: NavSavings },
  { href: "/reports", key: "reports" as const, Icon: NavReport },
];

export function Dock() {
  const t = useT();
  const path = usePathname();
  return (
    <nav aria-label={t.common.mainMenu} className="dock">
      <span className="dock-brand disp" aria-hidden="true">Super App</span>
      {items.map(({ href, key, Icon }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          <Icon />
          <span>{t.common.nav[key]}</span>
        </Link>
      ))}
    </nav>
  );
}
