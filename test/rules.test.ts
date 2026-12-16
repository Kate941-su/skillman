import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cursorToCanonical,
  parseBlockFile,
  parseRule,
  renderBlockFile,
  renderCursorRule,
} from '../src/server/services/ruleFormat';
import {
  adoptRule,
  listRuleSummaries,
  setRuleTarget,
  syncRuleExports,
} from '../src/server/services/rules';
import type { RuleSummary } from '../src/shared/types';
import { makeSandbox, type Sandbox } from './helpers';

let sb: Sandbox;
const now = new Date('2026-12-16T00:00:00Z');

beforeEach(async () => {
  sb = await makeSandbox();
});
afterEach(() => sb.cleanup());

const home = (...p: string[]) => path.join(sb.env.home, ...p);
const proj = (...p: string[]) => path.join(sb.env.cwd, ...p);

async function write(p: string, text: string) {
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, text);
}

const LANG = '---\ndescription: 言語\n---\n\n# 回答の言語\n\n日本語で書く\n';
const TS =
  '---\ndescription: TS の書き方\npaths:\n  - "src/**/*.ts"\n---\n\n# TS\n\nany を使わない\n';

function state(r: RuleSummary | undefined, agentId: string) {
  return r?.targets.find((t) => t.agentId === agentId)?.state;
}

async function find(scope: 'global' | 'project', id: string) {
  return (await listRuleSummaries(sb.env, scope)).find((r) => r.id === id);
}

describe('ruleFormat', () => {
  it('Cursor の .mdc と正本を行き来できる（* で始まる globs も読める）', () => {
    const mdc = '---\ndescription: TS\nglobs: **/*.ts,src/**\nalwaysApply: false\n---\n\n本文\n';
    const canonical = cursorToCanonical(mdc);
    const parsed = parseRule(canonical);
    expect(parsed.frontmatter).toEqual({ description: 'TS', paths: ['**/*.ts', 'src/**'] });
    const back = renderCursorRule(parsed, '~/.agents/rules/ts.md', 'ja');
    expect(back).toContain('globs: **/*.ts,src/**\nalwaysApply: false');
    expect(back).toContain('skillman:generated');
  });

  it('description だけの Cursor ルールは alwaysApply: false を残す', () => {
    const canonical = cursorToCanonical(
      '---\ndescription: 必要なときに\nalwaysApply: false\n---\nx\n',
    );
    expect(parseRule(canonical).frontmatter).toEqual({
      description: '必要なときに',
      alwaysApply: false,
    });
  });

  it('ブロックの外は 1 文字も変えない', () => {
    const original = '# 手で書いた\n\n内容\n';
    const added = renderBlockFile(
      parseBlockFile(original),
      [{ id: 'a', content: 'A' }],
      '~/x',
      'ja',
    );
    expect(added.startsWith('# 手で書いた\n\n内容\n\n<!-- skillman:rules:begin')).toBe(true);
    const withAfter = `${added}\n## 後ろ\n`;
    const doc = parseBlockFile(withAfter);
    expect(doc.entries).toEqual([{ id: 'a', content: 'A' }]);
    // 中身を変えずに書き直すと元どおり
    expect(renderBlockFile(doc, doc.entries, '~/x', 'ja')).toBe(withAfter);
    // ブロックを消すと、前と後だけが残る
    expect(renderBlockFile(doc, [], '~/x', 'ja')).toBe('# 手で書いた\n\n内容\n\n## 後ろ\n');
  });
});

describe('ルールの一覧', () => {
  it('正本・Claude の実体・Cursor の手書きを集める', async () => {
    await write(home('.agents/rules/lang.md'), LANG);
    await write(home('.claude/rules/mine.md'), '# mine\n');
    await write(proj('.cursor/rules/cur.mdc'), '---\nglobs: **/*.ts\n---\nx\n');
    await write(home('.claude/rules/.hidden.md'), 'x');
    await write(home('.claude/rules/notes.txt'), 'x');

    const g = await listRuleSummaries(sb.env, 'global');
    expect(g.map((r) => [r.id, r.status])).toEqual([
      ['lang', 'managed'],
      ['mine', 'unmanaged'],
    ]);
    expect(state(g[0], 'cursor')).toBe('unsupported');
    expect(g[0]!.description).toBe('言語');

    const p = await listRuleSummaries(sb.env, 'project');
    expect(p.map((r) => [r.id, r.status, r.paths])).toEqual([['cur', 'unmanaged', ['**/*.ts']]]);
    expect(state(p[0], 'cursor')).toBe('real');
  });
});

describe('書き出し', () => {
  beforeEach(async () => {
    await write(proj('.agents/rules/lang.md'), LANG);
    await write(proj('.agents/rules/ts.md'), TS);
  });

  it('書き出しの文はサーバーの言語で書き、別の言語で書いたものも古いとはしない', async () => {
    await setRuleTarget(sb.env, 'project', 'ts', 'codex', true);
    await setRuleTarget(sb.env, 'project', 'ts', 'cursor', true);
    const enEnv = { ...sb.env, locale: 'en' as const };
    const ts = (await listRuleSummaries(enEnv, 'project')).find((r) => r.id === 'ts');
    expect(state(ts, 'codex')).toBe('exported');
    expect(state(ts, 'cursor')).toBe('exported');

    await setRuleTarget(enEnv, 'project', 'ts', 'gemini', true);
    const gemini = await fs.readFile(proj('GEMINI.md'), 'utf8');
    expect(gemini).toContain('Follow this rule when working with these files: `src/**/*.ts`');
    expect(gemini).toContain('exported by skillman');
    expect(await fs.readFile(proj('AGENTS.md'), 'utf8')).toContain('次のファイルを扱うときに従う');
  });

  it('Claude Code はリンクを張る・外す', async () => {
    await setRuleTarget(sb.env, 'project', 'lang', 'claude', true);
    const link = proj('.claude/rules/lang.md');
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect(state(await find('project', 'lang'), 'claude')).toBe('linked');
    await setRuleTarget(sb.env, 'project', 'lang', 'claude', false);
    await expect(fs.lstat(link)).rejects.toThrow();
  });

  it('Claude Code の実体ファイルは消さない', async () => {
    await write(proj('.claude/rules/lang.md'), '# 手書き\n');
    await expect(setRuleTarget(sb.env, 'project', 'lang', 'claude', true)).rejects.toThrow(
      /real file/,
    );
    await expect(setRuleTarget(sb.env, 'project', 'lang', 'claude', false)).rejects.toThrow();
    expect(await fs.readFile(proj('.claude/rules/lang.md'), 'utf8')).toBe('# 手書き\n');
    expect((await find('project', 'lang'))!.status).toBe('conflict');
  });

  it('Cursor は .mdc を書き出し、正本を直すと stale になり、同期で直る', async () => {
    await setRuleTarget(sb.env, 'project', 'ts', 'cursor', true);
    const mdc = await fs.readFile(proj('.cursor/rules/ts.mdc'), 'utf8');
    expect(mdc).toContain('globs: src/**/*.ts\nalwaysApply: false');
    expect(state(await find('project', 'ts'), 'cursor')).toBe('exported');

    await write(proj('.agents/rules/ts.md'), TS.replace('any を使わない', 'unknown を使う'));
    expect(state(await find('project', 'ts'), 'cursor')).toBe('stale');

    const r = await syncRuleExports(sb.env, 'project', now);
    expect(r.updated).toEqual([proj('.cursor/rules/ts.mdc')]);
    expect(await fs.readFile(proj('.cursor/rules/ts.mdc'), 'utf8')).toContain('unknown を使う');
    expect(state(await find('project', 'ts'), 'cursor')).toBe('exported');
    // 前の中身は退避してある
    const saved = await fs.readdir(r.backupPath!);
    expect(saved).toEqual(['project-cursor-ts.mdc']);
  });

  it('Cursor の手書きの .mdc は上書きも削除もしない', async () => {
    await write(proj('.cursor/rules/lang.mdc'), 'hand\n');
    await expect(setRuleTarget(sb.env, 'project', 'lang', 'cursor', true)).rejects.toThrow();
    await expect(setRuleTarget(sb.env, 'project', 'lang', 'cursor', false)).rejects.toThrow();
    expect(await fs.readFile(proj('.cursor/rules/lang.mdc'), 'utf8')).toBe('hand\n');
  });

  it('Cursor の Global は書き出せない', async () => {
    await write(home('.agents/rules/lang.md'), LANG);
    await expect(setRuleTarget(sb.env, 'global', 'lang', 'cursor', true)).rejects.toThrow();
  });

  it('AGENTS.md のブロックに入れる・外す。手で書いた部分は残す', async () => {
    await write(proj('AGENTS.md'), '# 手で書いた AGENTS.md\n');
    await setRuleTarget(sb.env, 'project', 'lang', 'codex', true);
    await setRuleTarget(sb.env, 'project', 'ts', 'codex', true);
    const text = await fs.readFile(proj('AGENTS.md'), 'utf8');
    expect(text.startsWith('# 手で書いた AGENTS.md\n\n<!-- skillman:rules:begin')).toBe(true);
    expect(text).toContain('日本語で書く');
    expect(text).toContain('次のファイルを扱うときに従う: `src/**/*.ts`');
    expect(text).not.toContain('description:');
    const ts = await find('project', 'ts');
    expect(state(ts, 'codex')).toBe('exported');
    expect(ts!.targets.find((t) => t.agentId === 'codex')!.fileSize).toBe(Buffer.byteLength(text));

    await setRuleTarget(sb.env, 'project', 'lang', 'codex', false);
    await setRuleTarget(sb.env, 'project', 'ts', 'codex', false);
    expect(await fs.readFile(proj('AGENTS.md'), 'utf8')).toBe('# 手で書いた AGENTS.md\n');
  });

  it('GEMINI.md が無ければ作り、ブロックだけなら外したときに消す', async () => {
    await setRuleTarget(sb.env, 'project', 'lang', 'gemini', true);
    expect(await fs.readFile(proj('GEMINI.md'), 'utf8')).toContain('日本語で書く');
    await setRuleTarget(sb.env, 'project', 'lang', 'gemini', false);
    await expect(fs.stat(proj('GEMINI.md'))).rejects.toThrow();
  });

  it('GEMINI.md がシンボリックリンクなら、リンク先を書き換える', async () => {
    await write(proj('docs/ctx.md'), '# ctx\n');
    await fs.symlink(proj('docs/ctx.md'), proj('GEMINI.md'));
    await setRuleTarget(sb.env, 'project', 'lang', 'gemini', true);
    expect((await fs.lstat(proj('GEMINI.md'))).isSymbolicLink()).toBe(true);
    expect(await fs.readFile(proj('docs/ctx.md'), 'utf8')).toContain('日本語で書く');
  });

  it('ブロックの中身が古くなったら同期で直る。正本が消えたルールは broken で残る', async () => {
    await setRuleTarget(sb.env, 'project', 'lang', 'gemini', true);
    await setRuleTarget(sb.env, 'project', 'ts', 'gemini', true);
    await write(proj('.agents/rules/lang.md'), LANG.replace('日本語', '英語'));
    await fs.rm(proj('.agents/rules/ts.md'));

    expect(state(await find('project', 'lang'), 'gemini')).toBe('stale');
    expect((await find('project', 'ts'))!.status).toBe('broken');

    await syncRuleExports(sb.env, 'project', now);
    const text = await fs.readFile(proj('GEMINI.md'), 'utf8');
    expect(text).toContain('英語で書く');
    expect(text).toContain('any を使わない'); // 正本が無いものは消さない
    expect(state(await find('project', 'lang'), 'gemini')).toBe('exported');

    await setRuleTarget(sb.env, 'project', 'ts', 'gemini', false);
    expect(await find('project', 'ts')).toBeUndefined();
  });
});

describe('正本へ移す', () => {
  it('Claude Code の実体ファイルを移し、元の場所にリンクを張る', async () => {
    await write(home('.claude/rules/mine.md'), '---\npaths:\n  - "*.ts"\n---\n# mine\n');
    const plan = await adoptRule(sb.env, 'global', 'mine', 'claude', now);
    expect(plan.canonicalPath).toBe(home('.agents/rules/mine.md'));
    expect((await fs.lstat(home('.claude/rules/mine.md'))).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(home('.claude/rules/mine.md'))).toBe(
      path.join('..', '..', '.agents', 'rules', 'mine.md'),
    );
    expect(await fs.readFile(plan.backupPath, 'utf8')).toContain('# mine');
    const r = await find('global', 'mine');
    expect(r).toMatchObject({ status: 'managed', paths: ['*.ts'] });
    expect(state(r, 'claude')).toBe('linked');
  });

  it('Cursor の .mdc を paths の形に変えて移し、元の場所には書き出したものを置く', async () => {
    await write(proj('.cursor/rules/cur.mdc'), '---\ndescription: C\nglobs: **/*.ts\n---\n本文\n');
    await adoptRule(sb.env, 'project', 'cur', 'cursor', now);
    const canonical = await fs.readFile(proj('.agents/rules/cur.md'), 'utf8');
    expect(parseRule(canonical).frontmatter).toEqual({ description: 'C', paths: ['**/*.ts'] });
    const r = await find('project', 'cur');
    expect(r!.status).toBe('managed');
    expect(state(r, 'cursor')).toBe('exported');
  });

  it('正本に同じ名前があれば何もしない', async () => {
    await write(home('.claude/rules/mine.md'), '# mine\n');
    await write(home('.agents/rules/mine.md'), '# other\n');
    await expect(adoptRule(sb.env, 'global', 'mine', 'claude', now)).rejects.toThrow(
      /already exists/,
    );
    expect(await fs.readFile(home('.claude/rules/mine.md'), 'utf8')).toBe('# mine\n');
  });

  it('リンクを張れなければ元に戻す', async () => {
    await write(home('.claude/rules/mine.md'), '# mine\n');
    const orig = fs.symlink;
    (fs as { symlink: typeof fs.symlink }).symlink = async () => {
      throw new Error('boom');
    };
    try {
      await expect(adoptRule(sb.env, 'global', 'mine', 'claude', now)).rejects.toThrow('boom');
    } finally {
      (fs as { symlink: typeof fs.symlink }).symlink = orig;
    }
    expect(await fs.readFile(home('.claude/rules/mine.md'), 'utf8')).toBe('# mine\n');
    await expect(fs.stat(home('.agents/rules/mine.md'))).rejects.toThrow();
  });
});
