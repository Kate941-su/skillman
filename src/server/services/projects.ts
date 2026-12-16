import fs from 'node:fs/promises';
import path from 'node:path';
import type { DirEntry, DirListing } from '../../shared/types';
import { HttpError, isErrnoCode } from '../errors';

const RECENT_MAX = 10;
const LIST_MAX = 500;
/** これがあるフォルダは Project らしい（一覧で印を付ける） */
const PROJECT_MARKERS = [
  '.git',
  '.agents',
  '.claude',
  '.cursor',
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
];
/** フォルダの一覧に出さないもの（中を選ぶことがまず無く、数が多い） */
const HIDDEN_DIRS = new Set(['node_modules', 'Library', 'Applications']);

export function recentFile(home: string): string {
  return path.join(home, '.agents', '.skillman-projects.json');
}

/**
 * 画面から来た Project のパスを確かめて、絶対パスにして返す。
 * ホームは Global と同じ場所になるので Project にできない
 */
export async function resolveProject(home: string, raw: string): Promise<string> {
  const value = raw.trim();
  if (!value || !path.isAbsolute(value) || value.includes('\0')) {
    throw new HttpError(400, 'server.project.notAbsolute', { path: value });
  }
  const resolved = path.resolve(value);
  let real: string;
  try {
    real = await fs.realpath(resolved);
    if (!(await fs.stat(real)).isDirectory()) {
      throw new HttpError(400, 'server.project.notDirectory', { path: resolved });
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'server.project.missing', { path: resolved });
  }
  if (real === (await fs.realpath(home).catch(() => home))) {
    throw new HttpError(400, 'server.project.isHome');
  }
  return resolved;
}

export async function loadRecent(home: string): Promise<string[]> {
  try {
    const data = JSON.parse(await fs.readFile(recentFile(home), 'utf8')) as { recent?: unknown };
    const list = Array.isArray(data.recent) ? data.recent : [];
    return list.filter((p): p is string => typeof p === 'string' && path.isAbsolute(p));
  } catch {
    return [];
  }
}

async function saveRecent(home: string, recent: string[]): Promise<void> {
  const file = recentFile(home);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify({ recent }, null, 2)}\n`);
}

/** 先頭に足す（同じものは前から外す）。消えたフォルダは一覧に残さない */
export async function addRecent(home: string, project: string): Promise<string[]> {
  const rest = (await loadRecent(home)).filter((p) => p !== project);
  const recent = [project, ...rest].slice(0, RECENT_MAX);
  await saveRecent(home, recent);
  return existing(recent);
}

export async function removeRecent(home: string, project: string): Promise<string[]> {
  const recent = (await loadRecent(home)).filter((p) => p !== project);
  await saveRecent(home, recent);
  return existing(recent);
}

/** 今もあるフォルダだけ（記録は消さない。外付けのディスクを外しているだけのこともあるため） */
export async function existing(paths: string[]): Promise<string[]> {
  const ok = await Promise.all(
    paths.map((p) =>
      fs.stat(p).then(
        (s) => s.isDirectory(),
        () => false,
      ),
    ),
  );
  return paths.filter((_, i) => ok[i]);
}

async function looksLikeProject(dir: string): Promise<boolean> {
  for (const m of PROJECT_MARKERS) {
    try {
      await fs.lstat(path.join(dir, m));
      return true;
    } catch {
      // 次の印を見る
    }
  }
  return false;
}

/** Project を選ぶための、フォルダの中のフォルダの一覧（名前だけ。中身は読まない） */
export async function listDirs(home: string, raw: string | undefined): Promise<DirListing> {
  const dir = path.resolve(raw && path.isAbsolute(raw) ? raw : home);
  let names: string[];
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const dirs = await Promise.all(
      entries.map(async (e) => {
        if (e.name.startsWith('.') || HIDDEN_DIRS.has(e.name)) return null;
        if (e.isDirectory()) return e.name;
        // フォルダを指すリンクも辿れるようにする
        if (e.isSymbolicLink()) {
          const s = await fs.stat(path.join(dir, e.name)).catch(() => null);
          return s?.isDirectory() ? e.name : null;
        }
        return null;
      }),
    );
    names = dirs.filter((n): n is string => n !== null);
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT') || isErrnoCode(e, 'ENOTDIR')) {
      throw new HttpError(404, 'server.project.missing', { path: dir });
    }
    throw new HttpError(403, 'server.project.unreadable', { path: dir });
  }
  names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }));
  const truncated = names.length > LIST_MAX;
  const shown = names.slice(0, LIST_MAX);
  const entries: DirEntry[] = await Promise.all(
    shown.map(async (name) => {
      const p = path.join(dir, name);
      return { name, path: p, project: await looksLikeProject(p) };
    }),
  );
  const parent = path.dirname(dir);
  return { path: dir, parent: parent === dir ? null : parent, entries, truncated };
}
