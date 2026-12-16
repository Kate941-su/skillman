import type { Context } from 'hono';
import {
  LOCALE_HEADER,
  localeFromAcceptLanguage,
  resolveLocale,
  type Locale,
} from '../shared/i18n';

/** 画面が送る x-skillman-locale、無ければ Accept-Language、どちらも無ければサーバーの言語 */
export function requestLocale(c: Context, fallback: Locale): Locale {
  return (
    resolveLocale(c.req.header(LOCALE_HEADER)) ??
    localeFromAcceptLanguage(c.req.header('accept-language')) ??
    fallback
  );
}
