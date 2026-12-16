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
