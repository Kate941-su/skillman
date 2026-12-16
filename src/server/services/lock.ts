import path from 'node:path';
import { DEFAULT_LOCALE, translate, type Locale } from '../../shared/i18n';
import type { LockStatus, Scope } from '../../shared/types';

export interface LockInfo {
  status: LockStatus;
  source?: string;
}

/** `${scope}:${フォルダ名}` → lock の情報 */
export type LockIndex = Map<string, LockInfo>;

export type LockLoader = (cwd: string) => Promise<LockIndex>;

export function lockKey(scope: Scope, id: string): string {
  return `${scope}:${id}`;
}

/** skills パッケージの listSkills() で、lock に載っているかと取得元を集める */
export async function loadLockIndex(
  cwd: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<LockIndex> {
  const index: LockIndex = new Map();
  try {
    const { listSkills } = await import('skills');
    const result = await listSkills({ cwd, scope: 'all' });
    for (const s of result.skills) {
      index.set(lockKey(s.scope, path.basename(s.path)), { status: s.status, source: s.source });
    }
  } catch (e) {
    console.warn(
      `[skillman] ${translate(locale, 'server.lockReadFailed')}`,
      e instanceof Error ? e.message : e,
    );
  }
  return index;
}

export function isManagedByCli(info: LockInfo | undefined): boolean {
  return info !== undefined && info.status !== 'untracked';
}
