import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Env } from '../src/server/config/agents';

export interface Sandbox {
  env: Env;
  root: string;
  cleanup: () => Promise<void>;
}

export async function makeSandbox(): Promise<Sandbox> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillman-test-')));
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  await fs.mkdir(home, { recursive: true });
  await fs.mkdir(cwd, { recursive: true });
  return {
    root,
    env: { home, cwd, platform: process.platform, locale: 'ja' },
    cleanup: () => fs.rm(root, { recursive: true, force: true }),
  };
}

export async function writeSkill(dir: string, name: string, extra: Record<string, string> = {}) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${name} の説明\n---\n\n# ${name}\n\n本文 keyword-${name}\n`,
  );
  for (const [rel, content] of Object.entries(extra)) {
    await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await fs.writeFile(path.join(dir, rel), content);
  }
}
