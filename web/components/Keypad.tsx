"use client";

import { digitsToAmount, pressKey } from "@/lib/amount";
import { num } from "@/lib/format";
import { Backspace } from "./Icons";
import { useT } from "@/lib/i18n";

/** Numeric keypad: digits, 000, backspace, clear, and the save key spanning two rows. */
export function Keypad({ value, onChange, onSave, canSave, saving }: {
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  canSave: boolean;
  saving?: boolean;
}) {
  const press = (k: string) => onChange(pressKey(value, k));
  const t = useT();
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  return (
    <div className="keypad">
      {digits.map((d, i) => (
        <button key={d} type="button" onClick={() => press(d)} style={{ gridColumn: (i % 3) + 1, gridRow: Math.floor(i / 3) + 1 }}>
          {d}
        </button>
      ))}
      <button type="button" onClick={() => press("000")} style={{ gridColumn: 1, gridRow: 4 }}>000</button>
      <button type="button" onClick={() => press("0")} style={{ gridColumn: "2 / span 2", gridRow: 4 }}>0</button>
      <button type="button" className="k-edit" aria-label={t.common.deleteDigit} onClick={() => onChange(value.slice(0, -1))} style={{ gridColumn: 4, gridRow: 1 }}>
        <Backspace />
      </button>
      <button type="button" className="k-edit" aria-label={t.common.clearAll} onClick={() => onChange("")} style={{ gridColumn: 4, gridRow: 2 }}>C</button>
      <button type="button" className="k-save" onClick={onSave} disabled={!canSave || saving} style={{ gridColumn: 4, gridRow: "3 / span 2" }}>
        {saving ? t.common.saving : t.common.save}
      </button>
    </div>
  );
}

export function AmountDisplay({ digits, label }: { digits: string; label?: string }) {
  const t = useT();
  const n = digitsToAmount(digits);
  return (
    <div className="amount-line disp" role="group" aria-label={label ?? t.common.amount}>
      <span className="cur">Rp</span>
      <output className="tn" aria-live="polite">
        {digits ? num(n) : <span className="placeholder">0</span>}
      </output>
    </div>
  );
}
