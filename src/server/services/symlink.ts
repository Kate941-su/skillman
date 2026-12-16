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

/** エージェント側のエントリ（entryPath）が、正本のスキル（canonicalSkillPath）とどういう関係か */
export async function inspectEntry(
  entryPath: string,
  canonicalSkillPath: string,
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
  if (st.isDirectory()) return { state: 'real' };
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
  type: 'dir' | 'junction',
): Promise<void> {
  const info = await inspectEntry(entryPath, canonicalSkillPath);
  if (enabled) {
    const canonicalOk = await fs
      .stat(canonicalSkillPath)
      .then((st) => st.isDirectory())
      .catch(() => false);
    if (!canonicalOk) throw new HttpError(409, '正本にスキルが無いのでリンクを張れません');
    if (info.state === 'linked') return;
    if (info.state === 'real') {
      throw new HttpError(409, `${entryPath} に実体フォルダがあるのでリンクを張れません`);
    }
    if (info.state === 'foreign') {
      throw new HttpError(409, `${entryPath} は別の場所を指しているのでリンクを張れません`);
    }
    if (info.state === 'broken') await fs.unlink(entryPath);
    await fs.mkdir(path.dirname(entryPath), { recursive: true });
    await fs.symlink(canonicalSkillPath, entryPath, type);
    return;
  }
  if (info.state === 'none') return;
  const st = await fs.lstat(entryPath);
  if (!st.isSymbolicLink()) {
    throw new HttpError(409, `${entryPath} はシンボリックリンクではないので外せません`);
  }
  await fs.unlink(entryPath);
}
