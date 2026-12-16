import {
  DEFAULT_LOCALE,
  translate,
  type Locale,
  type MessageArgs,
  type MessageKey,
} from '../shared/i18n';

/**
 * API で決まったステータスを返すためのエラー。文言はキーと引数で持ち、
 * 返すときにリクエストの言語で訳す（message は英語）
 */
export class HttpError<K extends MessageKey = MessageKey> extends Error {
  readonly args: MessageArgs<K>;

  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 500,
    readonly key: K,
    ...args: MessageArgs<K>
  ) {
    super(translate(DEFAULT_LOCALE, key, ...args));
    this.args = args;
  }

  localized(locale: Locale): string {
    return translate(locale, this.key, ...this.args);
  }
}

export function isErrnoCode(e: unknown, code: string): boolean {
  return typeof e === 'object' && e !== null && (e as NodeJS.ErrnoException).code === code;
}
