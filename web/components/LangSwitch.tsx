"use client";

import { api } from "@/lib/api";
import { LANGS, setLang, useLang, useT, type Lang } from "@/lib/i18n";

export function LangSwitch({ persist = false }: { persist?: boolean }) {
  const t = useT();
  const lang = useLang();
  const pick = (l: Lang) => {
    if (l === lang) return;
    setLang(l);
    if (persist) api("/me", { method: "PATCH", body: { language: l } }).catch(() => {});
  };
  return (
    <div className="kind-tabs" role="radiogroup" aria-label={t.lang.label}>
      {LANGS.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={lang === l} lang={l} onClick={() => pick(l)}>
          {t.lang[l]}
        </button>
      ))}
    </div>
  );
}
