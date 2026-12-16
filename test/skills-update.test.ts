import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkSkillsCliUpdate, compareVersions } from '../src/server/services/skillsCliUpdate';
import { makeSandbox, type Sandbox } from './helpers';

let sb: Sandbox;
let stateFile: string;
let fetches: number;
const latest = (v: string) => async () => {
  fetches++;
  return v;
};
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  sb = await makeSandbox();
  stateFile = path.join(sb.env.home, '.agents/.skillman-update-check.json');
  fetches = 0;
});
afterEach(() => sb.cleanup());

describe('版の比較', () => {
  it.each([
    ['1.12.0', '1.11.0', 1],
    ['1.11.0', '1.11.0', 0],
    ['1.10.9', '1.11.0', -1],
    ['2.0.0', '1.99.99', 1],
    ['1.11.10', '1.11.9', 1],
    ['v1.11.1', '1.11.0', 1],
  ])('%s と %s', (a, b, sign) => expect(Math.sign(compareVersions(a, b))).toBe(sign));
});

describe('1 日 1 回の確認', () => {
  it('新しい版があれば知らせ、結果を残す', async () => {
    const r = await checkSkillsCliUpdate({
      current: '1.11.0',
      stateFile,
      now: at('2026-12-16T00:00:00Z'),
      fetchLatest: latest('1.12.0'),
    });
    expect(r).toEqual({ current: '1.11.0', latest: '1.12.0', hasUpdate: true, cached: false });
    expect(JSON.parse(await fs.readFile(stateFile, 'utf8'))).toEqual({
      checkedAt: '2026-12-16T00:00:00.000Z',
      latest: '1.12.0',
    });
  });

  it('24 時間たつまでは問い合わせず、前回の結果を使う。たったら問い合わせ直す', async () => {
    const opts = { current: '1.11.0', stateFile, fetchLatest: latest('1.11.0') };
    await checkSkillsCliUpdate({ ...opts, now: at('2026-12-16T00:00:00Z') });
    const cached = await checkSkillsCliUpdate({ ...opts, now: at('2026-12-16T23:59:00Z') });
    expect(cached).toMatchObject({ hasUpdate: false, cached: true });
    expect(fetches).toBe(1);
    await checkSkillsCliUpdate({ ...opts, now: at('2026-12-17T00:00:00Z') });
    expect(fetches).toBe(2);
  });

  it('問い合わせに失敗したら throw し、記録しない（次の起動でまた試す）', async () => {
    await expect(
      checkSkillsCliUpdate({
        current: '1.11.0',
        stateFile,
        fetchLatest: () => Promise.reject(new Error('offline')),
      }),
    ).rejects.toThrow('offline');
    await expect(fs.stat(stateFile)).rejects.toThrow();
  });

  it('記録が壊れていたら問い合わせ直す', async () => {
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    await fs.writeFile(stateFile, '{broken');
    await checkSkillsCliUpdate({ current: '1.11.0', stateFile, fetchLatest: latest('1.11.0') });
    expect(fetches).toBe(1);
  });
});
