import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSkillFile, readSkillMd } from '../src/server/services/reader';
import { makeSandbox, writeSkill, type Sandbox } from './helpers';

let sb: Sandbox;
let root: string;
beforeEach(async () => {
  sb = await makeSandbox();
  root = path.join(sb.env.home, '.agents/skills/r');
  await writeSkill(root, 'r', { 'scripts/a.py': 'print(1)' });
  await fs.writeFile(path.join(sb.root, 'secret.txt'), 'secret');
});
afterEach(() => sb.cleanup());

describe('readSkillFile', () => {
  it('スキル内のファイルを読む', async () => {
    const f = await readSkillFile(root, 'scripts/a.py');
    expect(f).toMatchObject({ path: 'scripts/a.py', content: 'print(1)', language: 'python' });
  });
  it('../ や絶対パスで外に出られない', async () => {
    await expect(readSkillFile(root, '../../../secret.txt')).rejects.toMatchObject({ status: 403 });
    await expect(readSkillFile(root, path.join(sb.root, 'secret.txt'))).rejects.toMatchObject({
      status: 400,
    });
    await expect(readSkillFile(root, '.')).rejects.toMatchObject({ status: 403 });
  });
  it('外を指すシンボリックリンクは読めない', async () => {
    await fs.symlink(path.join(sb.root, 'secret.txt'), path.join(root, 'link.txt'));
    await expect(readSkillFile(root, 'link.txt')).rejects.toMatchObject({ status: 403 });
  });
  it('正本自体がリンクでも、その中は読める', async () => {
    const linked = path.join(sb.root, 'linked-root');
    await fs.symlink(root, linked);
    expect((await readSkillFile(linked, 'SKILL.md')).content).toContain('# r');
  });
  it('バイナリと大きなファイルは本文を返さない', async () => {
    await fs.writeFile(path.join(root, 'bin.dat'), Buffer.from([1, 0, 2]));
    await fs.writeFile(path.join(root, 'big.txt'), 'a'.repeat(1024 * 1024 + 1));
    expect(await readSkillFile(root, 'bin.dat')).toMatchObject({ binary: true, content: null });
    expect(await readSkillFile(root, 'big.txt')).toMatchObject({ tooLarge: true, content: null });
  });
});

describe('readSkillMd', () => {
  it('壊れた frontmatter でも本文を返す', async () => {
    await fs.writeFile(path.join(root, 'SKILL.md'), '---\nname: [oops\n---\nbody');
    const p = await readSkillMd(root);
    expect(p.frontmatter).toEqual({});
    expect(p.rawContent).toContain('body');
  });
});
