import { pickLocale, type Locale } from '../shared/i18n';

/** ターミナルの言語。SKILLMAN_LANG、LC_ALL・LC_MESSAGES・LANG、OS の言語の順に見る（C や POSIX は読み飛ばす） */
export function envLocale(): Locale {
  const { SKILLMAN_LANG, LC_ALL, LC_MESSAGES, LANG } = process.env;
  return pickLocale(
    SKILLMAN_LANG,
    LC_ALL,
    LC_MESSAGES,
    LANG,
    Intl.DateTimeFormat().resolvedOptions().locale,
  );
}
