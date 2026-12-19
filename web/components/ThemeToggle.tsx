"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "./Icons";
import { useT } from "@/lib/i18n";

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

const read = () => document.documentElement.dataset.theme === "dark";

export function ThemeToggle() {
  const t = useT();
  const dark = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
  };
  return (
    <button className="icon-btn" onClick={toggle} aria-label={dark ? t.common.toLight : t.common.toDark}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
