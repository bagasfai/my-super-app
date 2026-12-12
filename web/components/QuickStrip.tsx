"use client";

import Link from "next/link";
import type { Account, Category, Suggestion } from "@/lib/types";
import { num } from "@/lib/format";
import { clock } from "@/lib/quick";
import { swatch } from "./CategoryBadge";
import { Sliders } from "./Icons";

/** The templates that fit right now, as pastel tickets in their category colour. A ticket with an
 *  amount and an account saves in one tap; one without opens the form filled in. */
export function QuickStrip({ items, accounts, categoryOf, onTap, busyId }: {
  items: Suggestion[];
  accounts: Account[];
  categoryOf: (id: string) => Category | undefined;
  onTap: (s: Suggestion) => void;
  busyId: string | null;
}) {
  const accName = (id: string | null) => accounts.find((a) => a.id === id && !a.archived)?.name;
  return (
    <section className="quick" aria-label="Catat cepat">
      <div className="quick-row scroll">
        {items.map((s) => {
          const acc = accName(s.use_account_id);
          const instant = s.default_amount !== null && !!acc;
          const meta = [s.window_end !== null ? `sampai ${clock(s.window_end)}` : null, acc].filter(Boolean).join(", ");
          return (
            <button key={s.id} className="qt" onClick={() => onTap(s)} disabled={busyId === s.id}
              style={{ background: swatch(categoryOf(s.category_id)?.color) }}
              aria-label={instant ? `Catat ${s.name} Rp${num(s.default_amount!)} dari ${acc}` : `Catat ${s.name}, isi nominal`}>
              <span className="qt-name">{s.name}</span>
              {s.default_amount !== null
                ? <span className="qt-amt disp tn">{num(s.default_amount)}</span>
                : <span className="qt-amt qt-ask">Isi nominal</span>}
              {meta && <span className="qt-meta">{meta}</span>}
            </button>
          );
        })}
        {items.length === 0 ? (
          <Link href="/atur" className="qt qt-new">
            <span className="qt-name">Buat catat cepat</span>
            <span className="qt-meta">Sekali tap untuk yang rutin, seperti kopi pagi atau makan siang</span>
          </Link>
        ) : (
          <Link href="/atur" className="qt qt-edit" aria-label="Atur catat cepat"><Sliders /><span>Atur</span></Link>
        )}
      </div>
    </section>
  );
}
