import { en } from './en';
import { ja, type Messages } from './ja';

export type { Messages };

export const LOCALES = ['en', 'ja'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

const CATALOGS: Record<Locale, Messages> = { en, ja };

export type MessageKey = keyof Messages;

/** 引数を取るメッセージはその引数、取らないものは何も渡さない */
export type MessageArgs<K extends MessageKey> = Messages[K] extends (p: infer P) => string
  ? [params: P]
  : [];

export function translate<K extends MessageKey>(
  locale: Locale,
  key: K,
  ...args: MessageArgs<K>
): string {
  const m = CATALOGS[locale][key] as string | ((p: unknown) => string);
  return typeof m === 'function' ? m(args[0]) : m;
}

export type Translate = <K extends MessageKey>(key: K, ...args: MessageArgs<K>) => string;

export function translator(locale: Locale): Translate {
  return (key, ...args) => translate(locale, key, ...args);
}

/** "ja-JP" "ja_JP.UTF-8" "en" などを Locale にする。わからなければ null */
export function resolveLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;
  const lang = value
    .trim()
    .toLowerCase()
    .split(/[-_.@]/)[0];
  return (LOCALES as readonly string[]).includes(lang ?? '') ? (lang as Locale) : null;
}

/** 候補を順に見て、最初に読めたもの。どれも読めなければ英語 */
export function pickLocale(...candidates: (string | null | undefined)[]): Locale {
  for (const c of candidates) {
    const l = resolveLocale(c);
    if (l) return l;
  }
  return DEFAULT_LOCALE;
}

/** Accept-Language（"ja,en-US;q=0.9"）から最初に読める言語 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  for (const part of header.split(',')) {
    const l = resolveLocale(part.split(';')[0]);
    if (l) return l;
  }
  return null;
}

/** 画面が API に使っている言語を伝えるヘッダー */
export const LOCALE_HEADER = 'x-skillman-locale';
