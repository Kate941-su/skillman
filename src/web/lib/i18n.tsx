import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  pickLocale,
  resolveLocale,
  translator,
  type Locale,
  type Translate,
} from '../../shared/i18n';
import { setApiLocale } from '../api';

const LOCALE_KEY = 'skillman-locale';

/** 保存した選択、無ければブラウザの言語 */
function initialLocale(): Locale {
  return resolveLocale(localStorage.getItem(LOCALE_KEY)) ?? pickLocale(...navigator.languages);
}

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Translate;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  // API のエラーも同じ言語で返してもらう（最初の描画より前に決める）
  setApiLocale(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    localStorage.setItem(LOCALE_KEY, l);
    setLocaleState(l);
  }, []);

  const value = useMemo(() => ({ locale, setLocale, t: translator(locale) }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}

/** 日時をその言語の形で */
export function formatDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(locale === 'ja' ? 'ja-JP' : 'en-US');
}
