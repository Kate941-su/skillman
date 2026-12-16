// skills CLI の契約テスト。偽の runner ではなく、同梱した本物の CLI と API を動かして、
// skillman が頼っていること（エージェントの定義・引数・出力・lock）がこの版でも成り立つかを確かめる。
// 新しい版を試すときは `npm run skills:upgrade`（このテストを含めて流す）。ネットには出ない
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { agentConfigs, CANONICAL_AGENT, type Env } from '../src/server/config/agents';
import { listSkillSummaries } from '../src/server/services/catalog';
import {
  buildAddArgs,
  buildCheckArgs,
  buildRemoveArgs,
  parseCheckOutput,
  runSkills,
} from '../src/server/services/cliRunner';
import { loadLockIndex } from '../src/server/services/lock';
import type { AgentId, Scope } from '../src/shared/types';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_DIR = path.join(ROOT, 'node_modules', 'skills');
const TIMEOUT = 60_000;

async function readJson(p: string): Promise<Record<string, unknown>> {
  return JSON.parse(await fs.readFile(p, 'utf8')) as Record<string, unknown>;
}

describe('版', () => {
  it('package.json で版を固定し、入っている版と一致する', async () => {
    const deps = (await readJson(path.join(ROOT, 'package.json'))).dependencies as Record<
      string,
      string
    >;
    expect(deps.skills).toMatch(/^\d+\.\d+\.\d+$/);
    const { version } = await import('skills');
    expect(version).toBe(deps.skills);
    expect((await readJson(path.join(SKILLS_DIR, 'package.json'))).version).toBe(deps.skills);
  });
});

describe('API と CLI の形', () => {
  it('エージェントの CLI 名・フォルダ・正本を読むかが config/agents.ts と同じ', async () => {
    const { getSupportedAgents } = await import('skills');
    const supported = getSupportedAgents();
    const cwd = path.join(os.tmpdir(), 'skillman-contract-cwd');
    const env: Env = { cwd, home: os.homedir(), platform: process.platform, locale: 'en' };
    for (const a of agentConfigs(env)) {
      const info = supported.find((x) => x.id === a.cliName);
      expect(info, `skills CLI に ${a.cliName} が無い`).toBeDefined();
      expect(path.join(cwd, info!.projectSkillsDir), a.cliName).toBe(a.projectDir);
      expect(info!.globalSkillsDir, a.cliName).toBe(a.globalDir);
      expect(info!.universal, `${a.cliName} が正本を直接読むか`).toBe(a.canonicalIn.length > 0);
    }
  });

  it('使っているサブコマンドとフラグが --help にある', () => {
    const help = execFileSync(process.execPath, [path.join(SKILLS_DIR, 'bin/cli.mjs'), '--help'], {
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', DISABLE_TELEMETRY: '1' },
      encoding: 'utf8',
    });
    for (const s of [
      'add <package>',
      'remove [skills]',
      'update [skills...]',
      '-g, --global',
      '-p, --project',
      '-y, --yes',
      '-a, --agent <agents>',
      '-s, --skill <skills>',
    ]) {
      expect(help, s).toContain(s);
    }
  });

  it('check の出力の文言（parseCheckOutput が読む形）が CLI に残っている', async () => {
    const files = await fs.readdir(path.join(SKILLS_DIR, 'dist'), {
      recursive: true,
      withFileTypes: true,
    });
    let code = '';
    for (const f of files) {
      if (f.isFile() && f.name.endsWith('.mjs')) {
        code += await fs.readFile(path.join(f.parentPath, f.name), 'utf8');
      }
    }
    expect(code).toMatch(/`↑ \$\{[^}`]+\} has an update`/);
    expect(code).toMatch(/`✎ \$\{[^}`]+\} has local changes`/);
    expect(parseCheckOutput(['↑ a has an update', '✎ b has local changes'])).toMatchObject({
      updates: ['a'],
      localChanges: ['b'],
    });
  });
});

describe('本物の CLI で追加・確認・削除する', () => {
  let root: string;
  let env: Env;
  let source: string;
  const saved = { HOME: process.env.HOME, DISABLE_TELEMETRY: process.env.DISABLE_TELEMETRY };

  beforeAll(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillman-contract-')));
    env = {
      home: path.join(root, 'home'),
      cwd: path.join(root, 'project'),
      platform: process.platform,
      locale: 'en',
    };
    source = path.join(root, 'source');
    await fs.mkdir(env.home, { recursive: true });
    await fs.mkdir(env.cwd, { recursive: true });
    await fs.mkdir(path.join(source, 'skills/demo'), { recursive: true });
    await fs.writeFile(
      path.join(source, 'skills/demo/SKILL.md'),
      '---\nname: demo\ndescription: demo skill\n---\n\n# demo\n',
    );
    // 取得元は手元の git リポジトリ（ネットに出ない）
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
        cwd: source,
        stdio: 'ignore',
      });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-qm', 'init');
    // runSkills は process.env を引き継ぐ
    process.env.HOME = env.home;
    process.env.DISABLE_TELEMETRY = '1';
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await fs.rm(root, { recursive: true, force: true });
  });

  async function run(args: string[]) {
    const lines: string[] = [];
    const code = await runSkills(args, { cwd: env.cwd, onLine: (_s, l) => lines.push(l) });
    return { code, log: lines.join('\n') };
  }

  async function add(scope: Scope, agents: AgentId[]) {
    const r = await run(buildAddArgs({ repo: source, scope, agents, skillNames: ['demo'] }));
    expect(r.code, r.log).toBe(0);
  }

  async function summary(scope: Scope) {
    const lock = await loadLockIndex(env.cwd);
    return (await listSkillSummaries(env, scope, { lock })).find((s) => s.id === 'demo');
  }

  const isLink = (p: string) =>
    fs.lstat(p).then(
      (st) => st.isSymbolicLink(),
      () => false,
    );

  it(
    'Global: 正本に入り、Claude Code にはリンク、lock に取得元が載る',
    async () => {
      await add('global', ['claude', CANONICAL_AGENT]);
      expect(
        await fs.readFile(path.join(env.home, '.agents/skills/demo/SKILL.md'), 'utf8'),
      ).toContain('demo');
      expect(await isLink(path.join(env.home, '.claude/skills/demo'))).toBe(true);
      const s = await summary('global');
      expect(s?.status).toBe('managed');
      expect(s?.managedByCli).toBe(true);
      expect(s?.source).toBe(source);
      expect(s?.links.find((l) => l.agentId === 'claude')?.state).toBe('linked');
    },
    TIMEOUT,
  );

  it(
    'Global: Cursor・Gemini CLI を選んでも自分のフォルダは作らない（正本を直接読む）',
    async () => {
      await add('global', ['cursor', 'gemini', CANONICAL_AGENT]);
      expect(await isLink(path.join(env.home, '.cursor/skills/demo'))).toBe(false);
      expect(await isLink(path.join(env.home, '.gemini/skills/demo'))).toBe(false);
    },
    TIMEOUT,
  );

  it(
    'Project: 正本に入り、Claude Code にはリンク',
    async () => {
      await add('project', ['claude', CANONICAL_AGENT]);
      expect(await isLink(path.join(env.cwd, '.claude/skills/demo'))).toBe(true);
      const s = await summary('project');
      expect(s?.status).toBe('managed');
      expect(s?.managedByCli).toBe(true);
    },
    TIMEOUT,
  );

  it(
    'check はサブコマンドとして動く（終了コードは 0 か 1）',
    async () => {
      const r = await run(buildCheckArgs());
      expect([0, 1], r.log).toContain(r.code);
      expect(r.log).not.toMatch(/UNKNOWN_COMMAND/);
    },
    TIMEOUT,
  );

  it(
    'remove で正本と Claude Code のリンクが消える',
    async () => {
      const r = await run(buildRemoveArgs('demo', 'global'));
      expect(r.code, r.log).toBe(0);
      await expect(fs.lstat(path.join(env.home, '.agents/skills/demo'))).rejects.toThrow();
      await expect(fs.lstat(path.join(env.home, '.claude/skills/demo'))).rejects.toThrow();
    },
    TIMEOUT,
  );
});
