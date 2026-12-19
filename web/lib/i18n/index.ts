"use client";

import { Fragment, createElement, useSyncExternalStore } from "react";
import { all } from "./dict";
import { currentLang, DEFAULT_LANG, subscribeLang, type Lang } from "./lang";

export type { Lang } from "./lang";
export { LANGS, setLang, currentLang } from "./lang";

type All = typeof all;
export type Dict = { [K in keyof All]: All[K]["en"] };

function build(lang: Lang): Dict {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(all)) out[k] = (v as { en: unknown; id: unknown })[lang];
  return out as Dict;
}

const dicts: Record<Lang, Dict> = { en: build("en"), id: build("id") };

/** Current dictionary for code outside React (formatters, lib helpers). */
export const tr = (): Dict => dicts[currentLang()];

export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, currentLang, () => DEFAULT_LANG);
}

export function useT(): Dict {
  return dicts[useLang()];
}

// Remounts the app when the language changes, so every formatter and helper that reads the
// language outside React renders again with the new one.
export function LangRoot({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  return createElement(Fragment, { key: lang }, children);
}
