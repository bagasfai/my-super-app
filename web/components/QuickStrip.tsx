"use client";

import Link from "next/link";
import type { Account, Category, Suggestion } from "@/lib/types";
import { num } from "@/lib/format";
import { clock } from "@/lib/quick";
import { swatch } from "./CategoryBadge";
import { Sliders } from "./Icons";
import { useT } from "@/lib/i18n";

/** The templates that fit right now, as pastel tickets in their category colour. A ticket with an
 *  amount and an account saves in one tap; one without opens the form filled in. */
export function QuickStrip({ items, accounts, categoryOf, onTap, busyId }: {
  items: Suggestion[];
  accounts: Account[];
  categoryOf: (id: string) => Category | undefined;
  onTap: (s: Suggestion) => void;
  busyId: string | null;
}) {
  const t = useT();
  const accName = (id: string | null) => accounts.find((a) => a.id === id && !a.archived)?.name;
  return (
    <section className="quick" aria-label={t.quick.label}>
      <div className="quick-row scroll">
        {items.map((s) => {
          const acc = accName(s.use_account_id);
          const instant = s.default_amount !== null && !!acc;
          const meta = [s.window_end !== null ? t.quick.until(clock(s.window_end)) : null, acc].filter(Boolean).join(", ");
          return (
            <button key={s.id} className="qt" onClick={() => onTap(s)} disabled={busyId === s.id}
              style={{ background: swatch(categoryOf(s.category_id)?.color) }}
              aria-label={instant ? t.quick.recordInstant(s.name, num(s.default_amount!), acc!) : t.quick.recordAsk(s.name)}>
              <span className="qt-name">{s.name}</span>
              {s.default_amount !== null
                ? <span className="qt-amt disp tn">{num(s.default_amount)}</span>
                : <span className="qt-amt qt-ask">{t.quick.enterAmount}</span>}
              {meta && <span className="qt-meta">{meta}</span>}
            </button>
          );
        })}
        {items.length === 0 ? (
          <Link href="/settings" className="qt qt-new">
            <span className="qt-name">{t.quick.newTitle}</span>
            <span className="qt-meta">{t.quick.newMeta}</span>
          </Link>
        ) : (
          <Link href="/settings" className="qt qt-edit" aria-label={t.quick.manage}><Sliders /><span>{t.quick.manageShort}</span></Link>
        )}
      </div>
    </section>
  );
}
