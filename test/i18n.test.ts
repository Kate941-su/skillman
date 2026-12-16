import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/server/errors';
import { localeFromAcceptLanguage, pickLocale, resolveLocale, translate } from '../src/shared/i18n';
import { en } from '../src/shared/i18n/en';
import { ja } from '../src/shared/i18n/ja';

describe('言語の判定', () => {
  it.each([
    ['ja', 'ja'],
    ['ja-JP', 'ja'],
    ['ja_JP.UTF-8', 'ja'],
    ['en_US.UTF-8', 'en'],
    ['EN', 'en'],
    ['C', null],
    ['C.UTF-8', null],
    ['fr-FR', null],
    ['', null],
    [undefined, null],
  ])('%s → %s', (input, expected) => expect(resolveLocale(input)).toBe(expected));

  it('読めない候補は飛ばし、どれも読めなければ英語', () => {
    expect(pickLocale('C', undefined, 'ja_JP.UTF-8')).toBe('ja');
    expect(pickLocale('POSIX', 'fr')).toBe('en');
  });

  it('Accept-Language は最初に読める言語', () => {
    expect(localeFromAcceptLanguage('fr-FR,ja;q=0.9,en;q=0.8')).toBe('ja');
    expect(localeFromAcceptLanguage('de')).toBeNull();
  });
});

describe('文言', () => {
  it('日本語と英語で同じキーがそろっている', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ja).sort());
  });

  it('引数を埋め込む', () => {
    expect(translate('en', 'server.skillNotFound', { id: 'x' })).toBe('Skill x not found');
    expect(translate('ja', 'server.skillNotFound', { id: 'x' })).toBe('スキル x が見つかりません');
  });

  it('HttpError の message は英語、localized で訳す', () => {
    const e = new HttpError(404, 'server.ruleNotFound', { id: 'r' });
    expect(e.message).toBe('Rule r not found');
    expect(e.localized('ja')).toBe('ルール r が見つかりません');
  });
});
