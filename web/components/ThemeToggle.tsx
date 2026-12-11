"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "./Icons";

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

const read = () => document.documentElement.dataset.theme === "dark";

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
  };
  return (
    <button className="icon-btn" onClick={toggle} aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
