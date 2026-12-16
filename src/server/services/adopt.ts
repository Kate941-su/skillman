import fs from 'node:fs/promises';
import path from 'node:path';
import type { AgentId, Scope } from '../../shared/types';
import {
  agentDir,
  backupDir,
  canonicalDir,
  isCanonicalDir,
  readsCanonical,
  symlinkType,
  type Env,
} from '../config/agents';
import { HttpError, isErrnoCode } from '../errors';
import { hasSkillMd } from './reader';
import { createLink } from './symlink';

export interface AdoptResult {
  canonicalPath: string;
  /** 元の場所に張ったリンク。正本を直接読むエージェントからは張らない */
  linkPath?: string;
  backupPath: string;
}

interface TreeStats {
  files: number;
  dirs: number;
  symlinks: number;
  bytes: number;
}

async function treeStats(dir: string): Promise<TreeStats> {
  const stats: TreeStats = { files: 0, dirs: 0, symlinks: 0, bytes: 0 };
  async function walk(d: string): Promise<void> {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) stats.symlinks++;
      else if (e.isDirectory()) {
        stats.dirs++;
        await walk(p);
      } else if (e.isFile()) {
        stats.files++;
        stats.bytes += (await fs.lstat(p)).size;
      }
    }
  }
  await walk(dir);
  return stats;
}

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT')) return false;
    throw e;
  }
}

/** rename し、別ボリュームで rename できないときはコピーしてから消す */
export async function move(from: string, to: string): Promise<void> {
  await fs.mkdir(path.dirname(to), { recursive: true });
  try {
    await fs.rename(from, to);
  } catch (e) {
    if (!isErrnoCode(e, 'EXDEV')) throw e;
    await fs.cp(from, to, {
      recursive: true,
      verbatimSymlinks: true,
      errorOnExist: true,
      force: false,
    });
    await fs.rm(from, { recursive: true });
  }
}

export function timestamp(now: Date): string {
  return now.toISOString().replace(/[:.]/g, '-');
}

/** 正本へ移すときに、何をどこへ動かすか（実行はしない） */
export function adoptPlan(
  env: Env,
  scope: Scope,
  id: string,
  fromAgent: AgentId,
  now = new Date(),
) {
  return {
    sourcePath: path.join(agentDir(env, fromAgent, scope), id),
    canonicalPath: path.join(canonicalDir(env, scope), id),
    backupPath: path.join(backupDir(env), timestamp(now), `${scope}-${fromAgent}`, id),
    /** 元の場所にリンクを張るか（正本を直接読むエージェントなら張らない） */
    linkBack: !readsCanonical(fromAgent),
  };
}

/**
 * エージェント側の実体フォルダを正本へ移し、元の場所にシンボリックリンクを張る。
 * 1. 正本へコピー → 2. 中身を照合 → 3. 元のフォルダを退避 → 4. 元の場所にリンク
 * （正本を直接読むエージェントからは 4 をしない。リンクを張ると同じスキルが 2 回見えるため）
 * 途中で失敗したら、それまでの手順を逆に戻す。
 */
export async function adoptSkill(
  env: Env,
  scope: Scope,
  id: string,
  fromAgent: AgentId,
  now = new Date(),
): Promise<AdoptResult> {
  if (isCanonicalDir(env, fromAgent, scope)) {
    throw new HttpError(400, 'server.adopt.alreadyCanonical');
  }
  const { sourcePath, canonicalPath, backupPath, linkBack } = adoptPlan(
    env,
    scope,
    id,
    fromAgent,
    now,
  );

  let st;
  try {
    st = await fs.lstat(sourcePath);
  } catch {
    throw new HttpError(404, 'server.adopt.sourceMissing', { path: sourcePath });
  }
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new HttpError(409, 'server.adopt.notRealFolder', { path: sourcePath });
  }
  if (!(await hasSkillMd(sourcePath))) {
    throw new HttpError(409, 'server.adopt.noSkillMd', { path: sourcePath });
  }
  if (await exists(canonicalPath)) {
    throw new HttpError(409, 'server.adopt.canonicalExists', { path: canonicalPath });
  }
  if (await exists(backupPath)) {
    throw new HttpError(409, 'server.adopt.backupExists', { path: backupPath });
  }

  // 1. コピー
  await fs.mkdir(path.dirname(canonicalPath), { recursive: true });
  try {
    await fs.cp(sourcePath, canonicalPath, {
      recursive: true,
      verbatimSymlinks: true,
      errorOnExist: true,
      force: false,
      preserveTimestamps: true,
    });
    // 2. 照合
    const [a, b] = await Promise.all([treeStats(sourcePath), treeStats(canonicalPath)]);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      throw new HttpError(500, 'server.adopt.copyMismatch', {
        source: JSON.stringify(a),
        canonical: JSON.stringify(b),
      });
    }
  } catch (e) {
    await fs.rm(canonicalPath, { recursive: true, force: true });
    throw e;
  }

  // 3. 退避
  try {
    await move(sourcePath, backupPath);
  } catch (e) {
    await fs.rm(canonicalPath, { recursive: true, force: true });
    throw e;
  }

  // 4. リンク
  if (!linkBack) return { canonicalPath, backupPath };
  try {
    await createLink(canonicalPath, sourcePath, symlinkType(env));
  } catch (e) {
    await move(backupPath, sourcePath);
    await fs.rm(canonicalPath, { recursive: true, force: true });
    throw e;
  }

  return { canonicalPath, linkPath: sourcePath, backupPath };
}
