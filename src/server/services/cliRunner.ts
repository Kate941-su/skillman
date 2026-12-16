import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import type { AddRequest, CheckResult, Scope } from '../../shared/types';
import { cliNameOf } from '../config/agents';

const TIMEOUT_MS = 10 * 60 * 1000;

export type LineHandler = (stream: 'stdout' | 'stderr', line: string) => void;

export interface RunOptions {
  cwd: string;
  onLine: LineHandler;
  signal?: AbortSignal;
}

/** skills CLI を実行する関数（テストで差し替える） */
export type SkillsRunner = (args: string[], opts: RunOptions) => Promise<number>;

function skillsBinPath(): string {
  return fileURLToPath(import.meta.resolve('skills/bin/cli.mjs'));
}

/** 依存に入れた skills の CLI を node で直接実行する（npx を通さない・shell を使わない） */
export const runSkills: SkillsRunner = (args, { cwd, onLine, signal }) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [skillsBinPath(), ...args], {
      cwd,
      shell: false,
      // 対話プロンプトが出ても入力待ちで止まらないように stdin は閉じる
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
      signal,
      timeout: TIMEOUT_MS,
    });
    const pipe = (stream: 'stdout' | 'stderr') => {
      let buf = '';
      child[stream].setEncoding('utf8');
      child[stream].on('data', (chunk: string) => {
        buf += chunk;
        const parts = buf.split(/\r?\n|\r/);
        buf = parts.pop() ?? '';
        for (const p of parts) emit(stream, p);
      });
      child[stream].on('end', () => {
        if (buf) emit(stream, buf);
      });
    };
    const emit = (stream: 'stdout' | 'stderr', raw: string) => {
      const line = collapseSpinner(stripVTControlCharacters(raw)).trimEnd();
      if (line.trim() !== '') onLine(stream, line);
    };
    pipe('stdout');
    pipe('stderr');
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });

const SPINNER = /[◒◐◓◑]/g;

/** スピナーのコマ（「◒ 取得中…◐ 取得中…」）が 1 行に連なったものは、最後のコマだけにする */
export function collapseSpinner(line: string): string {
  const matches = [...line.matchAll(SPINNER)];
  if (matches.length < 2) return line;
  return line.slice(matches[matches.length - 1]!.index);
}

/** 同時に動かす CLI は 1 つまで */
let busy = false;

export function tryAcquire(): boolean {
  if (busy) return false;
  busy = true;
  return true;
}

export function release(): void {
  busy = false;
}

function scopeFlag(scope: Scope): string {
  return scope === 'global' ? '-g' : '-p';
}

export function buildAddArgs(req: AddRequest): string[] {
  const skills = req.skillNames && req.skillNames.length > 0 ? req.skillNames : ['*'];
  return [
    'add',
    req.repo,
    scopeFlag(req.scope),
    '-y',
    '-a',
    ...req.agents.map(cliNameOf),
    '-s',
    ...skills,
  ];
}

export function buildCheckArgs(): string[] {
  return ['check'];
}

export function buildUpdateArgs(scope: Scope): string[] {
  return ['update', scopeFlag(scope), '-y'];
}

export function buildRemoveArgs(id: string, scope: Scope): string[] {
  return ['remove', id, '-y', ...(scope === 'global' ? ['-g'] : [])];
}

/** `skills check` の出力（「↑ name has an update」「✎ name has local changes」）を読む */
export function parseCheckOutput(lines: string[], now = new Date()): CheckResult {
  const updates: string[] = [];
  const localChanges: string[] = [];
  for (const line of lines) {
    const up = /↑\s+(.+?)\s+has an update/.exec(line);
    if (up?.[1]) updates.push(up[1]);
    const mod = /✎\s+(.+?)\s+has local changes/.exec(line);
    if (mod?.[1]) localChanges.push(mod[1]);
  }
  return { updates, localChanges, checkedAt: now.toISOString() };
}

/** `skills check` は更新やローカル変更があると 1 で終わる。それは失敗ではない */
export function isCheckOk(code: number, lines: string[]): boolean {
  if (code === 0) return true;
  const r = parseCheckOutput(lines);
  return code === 1 && (r.updates.length > 0 || r.localChanges.length > 0);
}
