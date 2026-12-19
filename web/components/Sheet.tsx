"use client";

import { useEffect, useRef } from "react";
import { Close } from "./Icons";
import { useT } from "@/lib/i18n";

export function Sheet({ title, onClose, badge, children }: {
  title: string;
  onClose: () => void;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [onClose]);

  return (
    <div className="sheet-scrim">
      <button className="sheet-dismiss" onClick={onClose} aria-label={t.common.close} tabIndex={-1} />
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={title} ref={panel} tabIndex={-1}>
        <div className="sheet-grip" />
        <div className="sheet-head">
          <h2 className="disp">{title}</h2>
          {badge}
          <button className="sheet-close" onClick={onClose} aria-label={t.common.closeForm}><Close /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
