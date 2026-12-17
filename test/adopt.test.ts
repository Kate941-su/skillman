import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adoptSkill } from '../src/server/services/adopt';
import { listSkillSummaries } from '../src/server/services/catalog';
import { makeSandbox, writeSkill, type Sandbox } from './helpers';

let sb: Sandbox;
let src: string;
const now = new Date('2026-12-16T00:00:00Z');

beforeEach(async () => {
  sb = await makeSandbox();
  src = path.join(sb.env.home, '.claude/skills/mine');
  await writeSkill(src, 'mine', { 'scripts/run.sh': 'echo hi', 'references/r.md': '# r' });
  await fs.symlink('scripts/run.sh', path.join(src, 'inner-link'));
});
afterEach(() => {
  vi.restoreAllMocks();
  return sb.cleanup();
});

describe('adoptSkill', () => {
  it('正本へコピーし、元を退避して、元の場所にリンクを張る', async () => {
    const r = await adoptSkill(sb.env, 'global', 'mine', 'claude', now);
    expect(r.canonicalPath).toBe(path.join(sb.env.home, '.agents/skills/mine'));
    expect((await fs.lstat(src)).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(src)).toBe(path.join('..', '..', '.agents', 'skills', 'mine'));
    expect(await fs.readFile(path.join(src, 'scripts/run.sh'), 'utf8')).toBe('echo hi');
    // フォルダ内のリンクはリンクのまま
    expect(await fs.readlink(path.join(r.canonicalPath, 'inner-link'))).toBe('scripts/run.sh');
    expect(await fs.readFile(path.join(r.backupPath, 'SKILL.md'), 'utf8')).toContain('mine');
    expect(r.backupPath).toContain(path.join('.agents', '.skillman-backup'));

    const [s] = await listSkillSummaries(sb.env, 'global', { lock: new Map() });
    expect(s).toMatchObject({ id: 'mine', status: 'managed' });
    expect(s!.links.find((l) => l.agentId === 'claude')!.state).toBe('linked');
  });

  it('正本に同じ名前があれば何もしない', async () => {
    await writeSkill(path.join(sb.env.home, '.agents/skills/mine'), 'other');
    await expect(adoptSkill(sb.env, 'global', 'mine', 'claude', now)).rejects.toMatchObject({
      status: 409,
    });
    expect((await fs.lstat(src)).isDirectory()).toBe(true);
  });

  it('リンクやシンボリックリンクは移さない', async () => {
    const r = await adoptSkill(sb.env, 'global', 'mine', 'claude', now);
    await expect(adoptSkill(sb.env, 'global', 'mine', 'claude', new Date())).rejects.toMatchObject({
      status: 409,
    });
    expect((await fs.lstat(r.canonicalPath)).isDirectory()).toBe(true);
  });

  it('正本のエージェントからは移せない', async () => {
    await expect(adoptSkill(sb.env, 'global', 'mine', 'codex', now)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('正本を直接読むエージェント（Cursor）から移すときは、元の場所にリンクを張らない', async () => {
    const cur = path.join(sb.env.home, '.cursor/skills/cur');
    await writeSkill(cur, 'cur');
    const r = await adoptSkill(sb.env, 'global', 'cur', 'cursor', now);
    expect(r.linkPath).toBeUndefined();
    await expect(fs.lstat(cur)).rejects.toThrow();
    expect((await fs.stat(path.join(r.canonicalPath, 'SKILL.md'))).isFile()).toBe(true);
    const list = await listSkillSummaries(sb.env, 'global', { lock: new Map() });
    expect(list.find((s) => s.id === 'cur')!.links.find((l) => l.agentId === 'cursor')!.state).toBe(
      'canonical',
    );
  });

  it('Project の Cursor（.cursor/skills）から正本へ移せる', async () => {
    const cur = path.join(sb.env.cwd, '.cursor/skills/pcur');
    await writeSkill(cur, 'pcur');
    const r = await adoptSkill(sb.env, 'project', 'pcur', 'cursor', now);
    expect(r.canonicalPath).toBe(path.join(sb.env.cwd, '.agents/skills/pcur'));
    expect(r.linkPath).toBeUndefined();
    await expect(fs.lstat(cur)).rejects.toThrow();
    const list = await listSkillSummaries(sb.env, 'project', { lock: new Map() });
    const s = list.find((x) => x.id === 'pcur')!;
    expect(s.status).toBe('managed');
    expect(s.links.find((l) => l.agentId === 'cursor')!.state).toBe('canonical');
  });

  it('Project の Gemini CLI（.gemini/skills）から正本へ移せる', async () => {
    const gem = path.join(sb.env.cwd, '.gemini/skills/pgem');
    await writeSkill(gem, 'pgem');
    const r = await adoptSkill(sb.env, 'project', 'pgem', 'gemini', now);
    expect(r.canonicalPath).toBe(path.join(sb.env.cwd, '.agents/skills/pgem'));
    expect(r.linkPath).toBeUndefined();
    await expect(fs.lstat(gem)).rejects.toThrow();
    const list = await listSkillSummaries(sb.env, 'project', { lock: new Map() });
    const s = list.find((x) => x.id === 'pgem')!;
    expect(s.status).toBe('managed');
    expect(s.links.find((l) => l.agentId === 'gemini')!.state).toBe('canonical');
  });

  it('リンクを張るところで失敗したら元に戻す', async () => {
    vi.spyOn(fs, 'symlink').mockRejectedValueOnce(new Error('boom'));
    await expect(adoptSkill(sb.env, 'global', 'mine', 'claude', now)).rejects.toThrow('boom');
    expect((await fs.lstat(src)).isDirectory()).toBe(true);
    expect(await fs.readFile(path.join(src, 'scripts/run.sh'), 'utf8')).toBe('echo hi');
    await expect(fs.lstat(path.join(sb.env.home, '.agents/skills/mine'))).rejects.toThrow();
  });
});
