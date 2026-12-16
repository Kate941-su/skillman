import { describe, expect, it } from 'vitest';
import {
  buildAddArgs,
  buildRemoveArgs,
  buildUpdateArgs,
  collapseSpinner,
  isCheckOk,
  parseCheckOutput,
} from '../src/server/services/cliRunner';
import { parseRepo, parseSkillId, parseSkillSelector } from '../src/server/validate';

describe('引数の組み立て', () => {
  it('add', () => {
    expect(
      buildAddArgs({ repo: 'org/repo', scope: 'global', agents: ['claude', 'gemini'] }),
    ).toEqual(['add', 'org/repo', '-g', '-y', '-a', 'claude-code', 'gemini-cli', '-s', '*']);
    expect(
      buildAddArgs({
        repo: 'org/repo',
        scope: 'project',
        agents: ['cursor'],
        skillNames: ['a', 'b'],
      }),
    ).toEqual(['add', 'org/repo', '-p', '-y', '-a', 'cursor', '-s', 'a', 'b']);
  });
  it('update / remove', () => {
    expect(buildUpdateArgs('project')).toEqual(['update', '-p', '-y']);
    expect(buildRemoveArgs('foo', 'global')).toEqual(['remove', 'foo', '-y', '-g']);
    expect(buildRemoveArgs('foo', 'project')).toEqual(['remove', 'foo', '-y']);
  });
});

describe('check の出力', () => {
  const lines = ['Checking 3 skills', '↑ pdf has an update', '✎ notes has local changes', 'done'];
  it('更新とローカル変更を読む', () => {
    const r = parseCheckOutput(lines);
    expect(r.updates).toEqual(['pdf']);
    expect(r.localChanges).toEqual(['notes']);
  });
  it('更新があって終了コード 1 なら失敗ではない', () => {
    expect(isCheckOk(1, lines)).toBe(true);
    expect(isCheckOk(1, ['error: network'])).toBe(false);
    expect(isCheckOk(0, [])).toBe(true);
  });
});

describe('collapseSpinner', () => {
  it('連なったスピナーのコマは最後だけにする', () => {
    expect(collapseSpinner('◒  Fetching…◐  Fetching…◓  Done')).toBe('◓  Done');
    expect(collapseSpinner('●  Selected 1 skill')).toBe('●  Selected 1 skill');
  });
});

describe('入力の検証', () => {
  it.each([
    'vercel-labs/agent-skills',
    'owner/repo@v1.2.3',
    'https://github.com/vercel-labs/agent-skills',
    'https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design',
    'git@github.com:acme/private-skills.git',
  ])('許可: %s', (r) => expect(parseRepo(r)).toBe(r));

  it.each([
    '-g/evil',
    '--help',
    'owner/repo; rm -rf ~',
    'owner/repo && x',
    'http://github.com/a/b',
    'file:///etc/passwd',
    'https://evil.example.com/a/b',
    'owner/../repo',
    'a',
  ])('拒否: %s', (r) => expect(() => parseRepo(r)).toThrow());

  it('スキル名', () => {
    expect(parseSkillId('my-skill_1.0')).toBe('my-skill_1.0');
    expect(() => parseSkillId('-rf')).toThrow();
    expect(() => parseSkillId('../x')).toThrow();
    expect(() => parseSkillId('a/b')).toThrow();
    expect(parseSkillSelector('*')).toBe('*');
    expect(parseSkillSelector('core-*')).toBe('core-*');
    expect(() => parseSkillSelector('--all')).toThrow();
  });
});
