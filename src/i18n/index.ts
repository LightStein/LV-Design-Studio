import { useSyncExternalStore } from 'react';
import { RU } from './ru';

export type Lang = 'en' | 'ru';

const STORAGE_KEY = 'lvds.lang';
const listeners = new Set<() => void>();

function detectInitialLang(): Lang {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved === 'en' || saved === 'ru') return saved;
  } catch { /* storage unavailable */ }
  // Keep Vitest deterministic in English unless explicitly toggled via setLang().
  if (import.meta.env.VITEST) return 'en';
  if (typeof navigator !== 'undefined' && /^ru\b/i.test(navigator.language)) return 'ru';
  return 'en';
}

let currentLang: Lang = detectInitialLang();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  if (lang === currentLang) return;
  currentLang = lang;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, lang);
  } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  for (const fn of listeners) fn();
}

export function toggleLang(): void {
  setLang(currentLang === 'ru' ? 'en' : 'ru');
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useLang(): [Lang, (l: Lang) => void] {
  const lang = useSyncExternalStore<Lang>(subscribe, getLang, () => 'en');
  return [lang, setLang];
}

/** Translates a UI string when Russian is active; falls back verbatim to English. */
export function t(key: string, lang: Lang = currentLang): string {
  return lang === 'ru' ? (RU[key] ?? key) : key;
}

/** React hook returning a live translator bound to the active language. */
export function useT(): (key: string) => string {
  const [lang] = useLang();
  return (key: string) => t(key, lang);
}
