import fs from 'node:fs/promises';
import path from 'node:path';
import type { LinkState } from '../../shared/types';
import { HttpError, isErrnoCode } from '../errors';

export interface EntryInfo {
  state: Exclude<LinkState, 'canonical'>;
  targetPath?: string;
}

async function realpathOrNull(p: string): Promise<string | null> {
  try {
    return await fs.realpath(p);
  } catch {
    return null;
  }
}

/** 実体として扱うもの。スキルはフォルダ、ルールはファイル */
export type EntryKind = 'dir' | 'file';

/** エージェント側のエントリ（entryPath）が、正本（canonicalSkillPath）とどういう関係か */
export async function inspectEntry(
  entryPath: string,
  canonicalSkillPath: string,
  kind: EntryKind = 'dir',
): Promise<EntryInfo> {
  let st;
  try {
    st = await fs.lstat(entryPath);
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT') || isErrnoCode(e, 'ENOTDIR')) return { state: 'none' };
    throw e;
  }
  if (st.isSymbolicLink()) {
    const targetPath = path.resolve(path.dirname(entryPath), await fs.readlink(entryPath));
    const real = await realpathOrNull(entryPath);
    if (real === null) return { state: 'broken', targetPath };
    const canonicalReal = await realpathOrNull(canonicalSkillPath);
    if (canonicalReal !== null && real === canonicalReal) return { state: 'linked', targetPath };
    return { state: 'foreign', targetPath };
  }
  if (kind === 'dir' ? st.isDirectory() : st.isFile()) return { state: 'real' };
  return { state: 'foreign' };
}

/**
 * エージェント側に正本へのリンクを張る／外す。
 * 外すときはシンボリックリンクであることを確かめてから unlink し、実体には触れない。
 */
export async function setLink(
  entryPath: string,
  canonicalSkillPath: string,
  enabled: boolean,
  type: 'dir' | 'junction' | 'file',
): Promise<void> {
  const kind: EntryKind = type === 'file' ? 'file' : 'dir';
  const info = await inspectEntry(entryPath, canonicalSkillPath, kind);
  if (enabled) {
    const canonicalOk = await fs
      .stat(canonicalSkillPath)
      .then((st) => (kind === 'dir' ? st.isDirectory() : st.isFile()))
      .catch(() => false);
    if (!canonicalOk) {
      throw new HttpError(
        409,
        kind === 'dir' ? 'server.link.noCanonicalSkill' : 'server.link.noCanonicalRule',
      );
    }
    if (info.state === 'linked') return;
    if (info.state === 'real') {
      throw new HttpError(409, kind === 'dir' ? 'server.link.realFolder' : 'server.link.realFile', {
        path: entryPath,
      });
    }
    if (info.state === 'foreign') {
      throw new HttpError(409, 'server.link.foreign', { path: entryPath });
    }
    if (info.state === 'broken') await fs.unlink(entryPath);
    await fs.mkdir(path.dirname(entryPath), { recursive: true });
    await fs.symlink(canonicalSkillPath, entryPath, type);
    return;
  }
  if (info.state === 'none') return;
  const st = await fs.lstat(entryPath);
  if (!st.isSymbolicLink()) {
    throw new HttpError(409, 'server.link.notSymlink', { path: entryPath });
  }
  await fs.unlink(entryPath);
}
