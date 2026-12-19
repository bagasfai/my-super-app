export type Lang = "en" | "id";
export const LANGS: Lang[] = ["en", "id"];
export const DEFAULT_LANG: Lang = "en";

const isLang = (v: unknown): v is Lang => v === "en" || v === "id";

// The <head> script sets <html lang> from localStorage before paint; the DOM attribute is the source of truth
// in the browser. Outside the browser (unit tests, SSR) a module value stands in.
let fallback: Lang = DEFAULT_LANG;

export function currentLang(): Lang {
  if (typeof document !== "undefined") {
    const l = document.documentElement.lang;
    if (isLang(l)) return l;
  }
  return fallback;
}

export function setLang(l: Lang) {
  fallback = l;
  if (typeof document === "undefined") return;
  document.documentElement.lang = l;
  try {
    localStorage.setItem("lang", l);
  } catch {}
  document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
}

export function subscribeLang(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => obs.disconnect();
}

export const langScript = `try{var l=localStorage.getItem('lang');l=(l==='id'||l==='en')?l:'${DEFAULT_LANG}';document.documentElement.lang=l;document.cookie='lang='+l+'; path=/; max-age=31536000; samesite=lax'}catch(e){}`;
