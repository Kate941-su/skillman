import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLink, inspectEntry, setLink } from '../src/server/services/symlink';
import { makeSandbox, writeSkill, type Sandbox } from './helpers';

let sb: Sandbox;
let canonical: string;
let entry: string;

beforeEach(async () => {
  sb = await makeSandbox();
  canonical = path.join(sb.env.home, '.agents/skills/foo');
  entry = path.join(sb.env.home, '.cursor/skills/foo');
  await writeSkill(canonical, 'foo');
});
afterEach(() => sb.cleanup());

describe('inspectEntry', () => {
  it('何も無ければ none', async () => {
    expect((await inspectEntry(entry, canonical)).state).toBe('none');
  });
  it('正本へのリンクは linked、別の場所なら foreign、切れていれば broken、実体は real', async () => {
    await fs.mkdir(path.dirname(entry), { recursive: true });
    await fs.symlink(canonical, entry);
    expect(await inspectEntry(entry, canonical)).toEqual({
      state: 'linked',
      targetPath: canonical,
    });

    await fs.unlink(entry);
    const other = path.join(sb.root, 'other');
    await writeSkill(other, 'other');
    await fs.symlink(other, entry);
    expect((await inspectEntry(entry, canonical)).state).toBe('foreign');

    await fs.unlink(entry);
    await fs.symlink(path.join(sb.root, 'missing'), entry);
    expect((await inspectEntry(entry, canonical)).state).toBe('broken');

    await fs.unlink(entry);
    await writeSkill(entry, 'foo');
    expect((await inspectEntry(entry, canonical)).state).toBe('real');
  });
});

describe('setLink', () => {
  it('親フォルダが無くても作ってリンクを張り、外せる', async () => {
    await setLink(entry, canonical, true, 'dir');
    expect((await fs.lstat(entry)).isSymbolicLink()).toBe(true);
    await setLink(entry, canonical, true, 'dir'); // 2 回目は何もしない
    await setLink(entry, canonical, false, 'dir');
    await expect(fs.lstat(entry)).rejects.toThrow();
    expect((await fs.stat(path.join(canonical, 'SKILL.md'))).isFile()).toBe(true);
  });
  it('リンク切れは張り直す', async () => {
    await fs.mkdir(path.dirname(entry), { recursive: true });
    await fs.symlink(path.join(sb.root, 'missing'), entry);
    await setLink(entry, canonical, true, 'dir');
    expect((await inspectEntry(entry, canonical)).state).toBe('linked');
  });
  it('実体フォルダは外さないし、上書きもしない', async () => {
    await writeSkill(entry, 'foo');
    await expect(setLink(entry, canonical, false, 'dir')).rejects.toThrow(/not a symbolic link/);
    await expect(setLink(entry, canonical, true, 'dir')).rejects.toThrow(/real folder/);
    expect((await fs.stat(path.join(entry, 'SKILL.md'))).isFile()).toBe(true);
  });
  it('正本が無ければリンクを張らない', async () => {
    await fs.rm(canonical, { recursive: true });
    await expect(setLink(entry, canonical, true, 'dir')).rejects.toThrow(/canonical/);
  });
});

describe('相対パスのリンク', () => {
  it('リンク先は相対パスで書き、フォルダごと動かしても切れない', async () => {
    await setLink(entry, canonical, true, 'dir');
    expect(await fs.readlink(entry)).toBe(path.join('..', '..', '.agents', 'skills', 'foo'));
    const moved = path.join(sb.root, 'moved-home');
    await fs.rename(sb.env.home, moved);
    const movedEntry = path.join(moved, '.cursor/skills/foo');
    expect((await inspectEntry(movedEntry, path.join(moved, '.agents/skills/foo'))).state).toBe(
      'linked',
    );
    expect(await fs.readFile(path.join(movedEntry, 'SKILL.md'), 'utf8')).toContain('foo');
  });

  it('リンクを置くフォルダの親がリンク（dotfiles など）でも正しく指す', async () => {
    const dotfiles = path.join(sb.root, 'dotfiles/cursor');
    await fs.mkdir(dotfiles, { recursive: true });
    await fs.symlink(dotfiles, path.join(sb.env.home, '.cursor'));
    await setLink(entry, canonical, true, 'dir');
    expect(path.isAbsolute(await fs.readlink(entry))).toBe(false);
    expect((await inspectEntry(entry, canonical)).state).toBe('linked');
    expect(await fs.readFile(path.join(entry, 'SKILL.md'), 'utf8')).toContain('foo');
  });

  it('target 自体がリンクなら、その先ではなくリンクを指す', async () => {
    const real = path.join(sb.root, 'elsewhere/foo');
    await writeSkill(real, 'foo');
    await fs.rm(canonical, { recursive: true });
    await fs.symlink(real, canonical);
    const link = path.join(sb.env.home, '.claude/skills/foo');
    await fs.mkdir(path.dirname(link), { recursive: true });
    await createLink(canonical, link, 'dir');
    expect(await fs.readlink(link)).toBe(path.join('..', '..', '.agents', 'skills', 'foo'));
  });
});
