import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/index';
import type { SkillsRunner } from '../src/server/services/cliRunner';
import type { SkillSummary } from '../src/shared/types';
import { makeSandbox, writeSkill, type Sandbox } from './helpers';

const TOKEN = 'test-token';
let sb: Sandbox;
let calls: string[][];
let app: ReturnType<typeof createApp>;

const fakeRunner: SkillsRunner = async (args, { onLine }) => {
  calls.push(args);
  if (args[0] === 'check') {
    onLine('stdout', '↑ tracked has an update');
    return 1;
  }
  onLine('stdout', 'ok');
  return 0;
};

beforeEach(async () => {
  sb = await makeSandbox();
  calls = [];
  await writeSkill(path.join(sb.env.home, '.agents/skills/tracked'), 'tracked');
  await writeSkill(path.join(sb.env.home, '.claude/skills/mine'), 'mine');
  app = createApp({
    env: sb.env,
    token: TOKEN,
    loadLock: async () => new Map([['global:tracked', { status: 'tracked', source: 'org/repo' }]]),
    runSkills: fakeRunner,
    skillsCliVersion: 'test',
    state: {},
  });
});
afterEach(() => sb.cleanup());

function req(p: string, init: RequestInit = {}, headers: Record<string, string> = {}) {
  return app.request(`http://127.0.0.1:3456${p}`, {
    ...init,
    headers: {
      host: '127.0.0.1:3456',
      'x-skillman-token': TOKEN,
      'content-type': 'application/json',
      ...headers,
    },
  });
}

describe('セキュリティ', () => {
  it('トークンが無ければ 401', async () => {
    const res = await app.request('http://127.0.0.1:3456/api/context', {
      headers: { host: '127.0.0.1:3456' },
    });
    expect(res.status).toBe(401);
  });
  it('Host がローカル以外なら 403', async () => {
    expect((await req('/api/context', {}, { host: 'evil.example.com:3456' })).status).toBe(403);
  });
  it('Origin がローカル以外なら 403', async () => {
    expect((await req('/api/context', {}, { origin: 'https://evil.example.com' })).status).toBe(
      403,
    );
    expect((await req('/api/context', {}, { origin: 'http://localhost:5173' })).status).toBe(200);
  });
});

describe('API', () => {
  it('一覧と詳細', async () => {
    const list = (await (await req('/api/skills?scope=global')).json()) as SkillSummary[];
    expect(list.map((s) => [s.id, s.status, s.managedByCli])).toEqual([
      ['mine', 'unmanaged', false],
      ['tracked', 'managed', true],
    ]);
    const d = await (await req('/api/skills/tracked?scope=global')).json();
    expect(d.markdownBody).toContain('# tracked');
  });

  it('エラーは画面が送った言語、無ければ Accept-Language、どちらも無ければサーバーの言語で返す', async () => {
    const error = async (headers: Record<string, string>) =>
      ((await (await req('/api/skills', {}, headers)).json()) as { error: string }).error;
    expect(await error({ 'x-skillman-locale': 'en' })).toBe('scope must be global or project');
    expect(await error({ 'accept-language': 'en-US,en;q=0.9' })).toBe(
      'scope must be global or project',
    );
    expect(await error({})).toBe('scope は global か project を指定してください');
    const denied = await req(
      '/api/skills?scope=global',
      {},
      {
        'x-skillman-token': 'wrong',
        'x-skillman-locale': 'en',
      },
    );
    expect(((await denied.json()) as { error: string }).error).toMatch(/^Invalid token/);
  });

  it('scope が無ければ 400、不正な id は 400', async () => {
    expect((await req('/api/skills')).status).toBe(400);
    expect((await req('/api/skills/..%2Fetc?scope=global')).status).toBe(400);
  });

  it('リンクの切替と adopt', async () => {
    const on = await req('/api/skills/tracked/links/claude', {
      method: 'PUT',
      body: JSON.stringify({ scope: 'global', enabled: true }),
    });
    expect(await on.json()).toMatchObject({ agentId: 'claude', state: 'linked' });
    // 正本を直接読むエージェントにはリンクを張らない
    const cursor = await req('/api/skills/tracked/links/cursor', {
      method: 'PUT',
      body: JSON.stringify({ scope: 'global', enabled: true }),
    });
    expect(cursor.status).toBe(400);
    const codex = await req('/api/skills/tracked/links/codex', {
      method: 'PUT',
      body: JSON.stringify({ scope: 'global', enabled: false }),
    });
    expect(codex.status).toBe(400);

    const adopt = await req('/api/skills/mine/adopt', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global', fromAgent: 'claude' }),
    });
    expect(adopt.status).toBe(200);
    expect((await fs.lstat(path.join(sb.env.home, '.claude/skills/mine'))).isSymbolicLink()).toBe(
      true,
    );
  });

  it('check は SSE で流れ、結果が一覧に反映される', async () => {
    const res = await req('/api/skills/update', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global', checkOnly: true }),
    });
    const text = await res.text();
    expect(text).toContain('event: log');
    expect(text).toContain('event: done');
    expect(text).toContain('"ok":true');
    expect(calls).toEqual([['check']]);
    const list = (await (await req('/api/skills?scope=global')).json()) as SkillSummary[];
    expect(list.find((s) => s.id === 'tracked')!.hasUpdate).toBe(true);
  });

  it('add は入力を検証してから CLI を呼ぶ', async () => {
    const bad = await req('/api/skills/add', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global', repo: '--all', agents: ['claude'] }),
    });
    expect(bad.status).toBe(400);
    const ok = await req('/api/skills/add', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global', repo: 'org/repo', agents: ['claude'] }),
    });
    await ok.text();
    // 正本に入れるため codex を必ず足す
    expect(calls).toEqual([
      ['add', 'org/repo', '-g', '-y', '-a', 'claude-code', 'codex', '-s', '*'],
    ]);
    calls = [];
    const none = await req('/api/skills/add', {
      method: 'POST',
      body: JSON.stringify({ scope: 'project', repo: 'org/repo', agents: [] }),
    });
    await none.text();
    expect(calls).toEqual([['add', 'org/repo', '-p', '-y', '-a', 'codex', '-s', '*']]);
  });

  it('削除は lock に載っているスキルだけ', async () => {
    expect((await req('/api/skills/mine?scope=global', { method: 'DELETE' })).status).toBe(409);
    const res = await req('/api/skills/tracked?scope=global', { method: 'DELETE' });
    expect(await res.json()).toMatchObject({ success: true });
    expect(calls).toEqual([['remove', 'tracked', '-y', '-g']]);
  });

  it('ファイル API で外に出られない', async () => {
    const res = await req('/api/skills/tracked/file?scope=global&path=../../../../etc/passwd');
    expect(res.status).toBe(403);
  });
});

describe('ルールの API', () => {
  it('一覧・書き出し・正本へ移す', async () => {
    await fs.mkdir(path.join(sb.env.home, '.claude/rules'), { recursive: true });
    await fs.writeFile(path.join(sb.env.home, '.claude/rules/lang.md'), '# 言語\n');

    const ctx = await (await req('/api/context')).json();
    expect(ctx.rules.canonical.global).toBe(path.join(sb.env.home, '.agents/rules'));

    let list = await (await req('/api/rules?scope=global')).json();
    expect(list.map((r: { id: string; status: string }) => [r.id, r.status])).toEqual([
      ['lang', 'unmanaged'],
    ]);

    const adopt = await req('/api/rules/lang/adopt', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global', fromAgent: 'claude' }),
    });
    expect(adopt.status).toBe(200);

    const put = await req('/api/rules/lang/targets/codex', {
      method: 'PUT',
      body: JSON.stringify({ scope: 'global', enabled: true }),
    });
    expect((await put.json()).state).toBe('exported');
    expect(await fs.readFile(path.join(sb.env.home, '.codex/AGENTS.md'), 'utf8')).toContain(
      '# 言語',
    );

    // Cursor の Global は書き出せない
    const cursor = await req('/api/rules/lang/targets/cursor', {
      method: 'PUT',
      body: JSON.stringify({ scope: 'global', enabled: true }),
    });
    expect(cursor.status).toBe(400);

    list = await (await req('/api/rules?scope=global')).json();
    expect(list[0].status).toBe('managed');
    const sync = await req('/api/rules/sync', {
      method: 'POST',
      body: JSON.stringify({ scope: 'global' }),
    });
    expect((await sync.json()).updated).toEqual([]);
  });

  it('ルール名に使えない文字は 400', async () => {
    expect((await req('/api/rules/..%2Fx?scope=global')).status).toBe(400);
  });
});
