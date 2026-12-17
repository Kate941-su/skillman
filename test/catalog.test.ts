import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getSkillDetail, listSkillSummaries } from '../src/server/services/catalog';
import { makeSandbox, writeSkill, type Sandbox } from './helpers';

let sb: Sandbox;
beforeEach(async () => {
  sb = await makeSandbox();
});
afterEach(() => sb.cleanup());

const noExtras = { lock: new Map() };

describe('listSkillSummaries (global)', () => {
  it('正本・未管理・競合・リンク切れを見分け、スキルでないフォルダは出さない', async () => {
    const h = sb.env.home;
    // managed: 正本 + Claude からリンク
    await writeSkill(path.join(h, '.agents/skills/managed'), 'managed');
    await fs.mkdir(path.join(h, '.claude/skills'), { recursive: true });
    await fs.symlink(
      path.join(h, '.agents/skills/managed'),
      path.join(h, '.claude/skills/managed'),
    );
    // unmanaged: Claude にだけ実体
    await writeSkill(path.join(h, '.claude/skills/mine'), 'mine', { 'scripts/run.sh': 'echo hi' });
    // conflict: 正本と Cursor の両方に実体
    await writeSkill(path.join(h, '.agents/skills/dup'), 'dup');
    await writeSkill(path.join(h, '.cursor/skills/dup'), 'dup');
    // broken: Gemini にリンク切れだけ
    await fs.mkdir(path.join(h, '.gemini/skills'), { recursive: true });
    await fs.symlink(path.join(h, 'nowhere'), path.join(h, '.gemini/skills/gone'));
    // スキルではないもの
    await fs.mkdir(path.join(h, '.claude/skills/synced/abc'), { recursive: true });
    await writeSkill(path.join(h, '.claude/skills/synced/abc'), 'abc');
    await fs.mkdir(path.join(h, '.claude/skills/.trash/x'), { recursive: true });
    await fs.mkdir(path.join(h, '.claude/skills/no-skill-md'), { recursive: true });

    const list = await listSkillSummaries(sb.env, 'global', noExtras);
    const byId = Object.fromEntries(list.map((s) => [s.id, s]));
    expect(Object.keys(byId).sort()).toEqual(['dup', 'gone', 'managed', 'mine']);

    expect(byId.managed!.status).toBe('managed');
    expect(byId.managed!.links.map((l) => [l.agentId, l.state])).toEqual([
      ['claude', 'linked'],
      ['cursor', 'canonical'],
      ['gemini', 'canonical'],
      ['codex', 'canonical'],
    ]);
    expect(byId.managed!.description).toBe('managed の説明');

    expect(byId.mine!.status).toBe('unmanaged');
    expect(byId.mine!.rootPath).toBe(path.join(h, '.claude/skills/mine'));
    expect(byId.mine!.searchText).toContain('keyword-mine');

    expect(byId.mine!.links.map((l) => l.state)).toEqual(['real', 'none', 'none', 'none']);

    expect(byId.dup!.status).toBe('conflict');
    expect(byId.dup!.links.find((l) => l.agentId === 'cursor')!.state).toBe('real');
    expect(byId.gone!.status).toBe('broken');
    expect(byId.gone!.rootPath).toBeUndefined();
  });

  it('lock と check の結果を反映する', async () => {
    await writeSkill(path.join(sb.env.home, '.agents/skills/tracked'), 'tracked');
    const list = await listSkillSummaries(sb.env, 'global', {
      lock: new Map([['global:tracked', { status: 'tracked', source: 'org/repo' }]]),
      check: { updates: ['tracked'], localChanges: [], checkedAt: '' },
    });
    expect(list[0]).toMatchObject({ managedByCli: true, source: 'org/repo', hasUpdate: true });
  });
});

describe('project スコープ', () => {
  it('Cursor / Gemini / Codex は正本を直接読む', async () => {
    await writeSkill(path.join(sb.env.cwd, '.agents/skills/p'), 'p');
    const [s] = await listSkillSummaries(sb.env, 'project', noExtras);
    expect(s!.links.map((l) => l.state)).toEqual(['none', 'canonical', 'canonical', 'canonical']);
  });

  it('Cursor は .cursor/skills も見る（未管理・競合・正本と同じもののリンク）', async () => {
    const c = sb.env.cwd;
    await writeSkill(path.join(c, '.cursor/skills/cur'), 'cur');
    await writeSkill(path.join(c, '.agents/skills/dup'), 'dup');
    await writeSkill(path.join(c, '.cursor/skills/dup'), 'dup');
    await writeSkill(path.join(c, '.agents/skills/both'), 'both');
    await fs.symlink(path.join(c, '.agents/skills/both'), path.join(c, '.cursor/skills/both'));
    const list = await listSkillSummaries(sb.env, 'project', noExtras);
    const byId = Object.fromEntries(list.map((s) => [s.id, s]));
    const cursor = (id: string) => byId[id]!.links.find((l) => l.agentId === 'cursor')!;

    expect(byId.cur!.status).toBe('unmanaged');
    expect(byId.cur!.rootPath).toBe(path.join(c, '.cursor/skills/cur'));
    expect(cursor('cur')).toMatchObject({
      state: 'real',
      path: path.join(c, '.cursor/skills/cur'),
    });
    expect(byId.dup!.status).toBe('conflict');
    expect(byId.both!.status).toBe('managed');
    expect(cursor('both').state).toBe('linked');
    // Cursor のフォルダにあるものは Gemini からは見えない
    expect(byId.cur!.links.find((l) => l.agentId === 'gemini')!.state).toBe('none');
  });

  it('Gemini CLI は .gemini/skills も見る（未管理・競合）', async () => {
    const c = sb.env.cwd;
    await writeSkill(path.join(c, '.gemini/skills/gem'), 'gem');
    await writeSkill(path.join(c, '.agents/skills/gdup'), 'gdup');
    await writeSkill(path.join(c, '.gemini/skills/gdup'), 'gdup');
    const list = await listSkillSummaries(sb.env, 'project', noExtras);
    const byId = Object.fromEntries(list.map((s) => [s.id, s]));
    const gemini = (id: string) => byId[id]!.links.find((l) => l.agentId === 'gemini')!;

    expect(byId.gem!.status).toBe('unmanaged');
    expect(byId.gem!.rootPath).toBe(path.join(c, '.gemini/skills/gem'));
    expect(gemini('gem')).toMatchObject({
      state: 'real',
      path: path.join(c, '.gemini/skills/gem'),
    });
    expect(byId.gem!.links.find((l) => l.agentId === 'cursor')!.state).toBe('none');
    expect(byId.gdup!.status).toBe('conflict');
    expect(gemini('gdup').state).toBe('real');
  });
});

describe('getSkillDetail', () => {
  it('本文とファイルツリーを返す', async () => {
    await writeSkill(path.join(sb.env.home, '.agents/skills/d'), 'd', {
      'scripts/a.py': 'print(1)',
      'references/b.md': '# b',
    });
    const d = await getSkillDetail(sb.env, 'global', 'd', noExtras);
    expect(d.frontmatter.name).toBe('d');
    expect(d.markdownBody).toContain('# d');
    expect(d.files.map((f) => f.path)).toEqual(['references', 'scripts', 'SKILL.md']);
  });
  it('無ければ 404', async () => {
    await expect(getSkillDetail(sb.env, 'global', 'nope', noExtras)).rejects.toMatchObject({
      status: 404,
    });
  });
});
