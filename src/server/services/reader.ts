import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import type { FileContent, SkillFileNode, SkillFrontmatter } from '../../shared/types';
import { HttpError, isErrnoCode } from '../errors';

export const MAX_PREVIEW_BYTES = 1024 * 1024;
const MAX_TREE_DEPTH = 8;
const MAX_TREE_ENTRIES = 2000;
const TREE_IGNORE = new Set(['.git', 'node_modules', '__pycache__', '.DS_Store']);

export interface ParsedSkill {
  frontmatter: SkillFrontmatter;
  markdownBody: string;
  rawContent: string;
  mtime: Date;
}

/** dir（シンボリックリンクならリンク先）に SKILL.md があるか */
export async function hasSkillMd(dir: string): Promise<boolean> {
  try {
    return (await fs.stat(path.join(dir, 'SKILL.md'))).isFile();
  } catch {
    return false;
  }
}

export async function readSkillMd(dir: string): Promise<ParsedSkill> {
  const file = path.join(dir, 'SKILL.md');
  const [rawContent, st] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)]);
  let frontmatter: SkillFrontmatter = {};
  let markdownBody = rawContent;
  try {
    // gray-matter は同じ文字列の結果をキャッシュして共有するので、浅くコピーする
    const parsed = matter(rawContent);
    frontmatter = { ...(parsed.data as SkillFrontmatter) };
    markdownBody = parsed.content;
  } catch {
    // frontmatter の YAML が壊れていても本文は見せる
  }
  return { frontmatter, markdownBody, rawContent, mtime: st.mtime };
}

export function stringField(fm: SkillFrontmatter, key: string): string | undefined {
  const v = fm[key];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

/** スキルフォルダ内のファイルツリー。フォルダ内のシンボリックリンクはたどらない */
export async function buildFileTree(root: string): Promise<SkillFileNode[]> {
  let count = 0;
  async function walk(dir: string, rel: string, depth: number): Promise<SkillFileNode[]> {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const nodes: SkillFileNode[] = [];
    for (const e of entries) {
      if (TREE_IGNORE.has(e.name) || count >= MAX_TREE_ENTRIES) continue;
      count++;
      const relPath = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) {
        nodes.push({ name: e.name, path: relPath, type: 'symlink' });
      } else if (e.isDirectory()) {
        const children =
          depth < MAX_TREE_DEPTH ? await walk(path.join(dir, e.name), relPath, depth + 1) : [];
        nodes.push({ name: e.name, path: relPath, type: 'directory', children });
      } else if (e.isFile()) {
        nodes.push({ name: e.name, path: relPath, type: 'file' });
      }
    }
    return nodes.sort((a, b) => {
      const ad = a.type === 'directory' ? 0 : 1;
      const bd = b.type === 'directory' ? 0 : 1;
      return ad - bd || a.name.localeCompare(b.name);
    });
  }
  return walk(root, '', 0);
}

/**
 * スキルフォルダ内のファイルを読む。
 * realpath で解決した結果がスキルフォルダ（の実体）の外を指していたら拒否する。
 */
export async function readSkillFile(root: string, relPath: string): Promise<FileContent> {
  if (!relPath || relPath.includes('\0') || path.isAbsolute(relPath)) {
    throw new HttpError(400, 'server.read.badPath');
  }
  const realRoot = await fs.realpath(root);
  const target = path.resolve(realRoot, relPath);
  if (!isInside(realRoot, target)) throw new HttpError(403, 'server.read.outsideSkill');
  let realTarget: string;
  try {
    realTarget = await fs.realpath(target);
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT')) throw new HttpError(404, 'server.read.fileNotFound');
    throw e;
  }
  if (!isInside(realRoot, realTarget)) {
    throw new HttpError(403, 'server.read.linkOutsideSkill');
  }
  const st = await fs.stat(realTarget);
  if (!st.isFile()) throw new HttpError(400, 'server.read.notAFile');
  const normalized = path.relative(realRoot, target).split(path.sep).join('/');
  const language = languageOf(normalized);
  if (st.size > MAX_PREVIEW_BYTES) {
    return {
      path: normalized,
      size: st.size,
      binary: false,
      tooLarge: true,
      content: null,
      language,
    };
  }
  const buf = await fs.readFile(realTarget);
  const binary = buf.subarray(0, 8000).includes(0);
  return {
    path: normalized,
    size: st.size,
    binary,
    tooLarge: false,
    content: binary ? null : buf.toString('utf8'),
    language,
  };
}

export function isInside(root: string, p: string): boolean {
  const rel = path.relative(root, p);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const LANGS: Record<string, string> = {
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.py': 'python',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.jsx': 'jsx',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.sh': 'bash',
  '.bash': 'bash',
  '.zsh': 'bash',
  '.html': 'html',
  '.css': 'css',
  '.toml': 'toml',
  '.rb': 'ruby',
  '.go': 'go',
  '.rs': 'rust',
  '.swift': 'swift',
  '.kt': 'kotlin',
  '.dart': 'dart',
  '.sql': 'sql',
  '.xml': 'xml',
};

export function languageOf(p: string): string {
  return LANGS[path.extname(p).toLowerCase()] ?? 'text';
}
