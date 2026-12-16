import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AgentLinkStatus,
  CheckResult,
  Scope,
  SkillDetail,
  SkillStatus,
  SkillSummary,
} from '../../shared/types';
import { AGENT_IDS } from '../../shared/types';
import { agentDir, canonicalDir, isCanonicalDir, readsCanonical, type Env } from '../config/agents';
import { HttpError } from '../errors';
import { isManagedByCli, lockKey, type LockIndex } from './lock';
import { buildFileTree, hasSkillMd, readSkillMd, stringField } from './reader';
import { inspectEntry } from './symlink';

const SEARCH_TEXT_LIMIT = 20_000;
/** スキルではないので一覧に出さないフォルダ（Claude が管理する同期フォルダなど） */
const IGNORED_NAMES = new Set(['synced', 'node_modules']);

export interface CatalogExtras {
  lock: LockIndex;
  check?: CheckResult;
}

async function listNames(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.') && !IGNORED_NAMES.has(e.name))
      .filter((e) => e.isDirectory() || e.isSymbolicLink())
      .map((e) => e.name);
  } catch {
    return [];
  }
}

/** スコープ内で見るディレクトリ（正本と各エージェント。重複は除く） */
function scanDirs(env: Env, scope: Scope): string[] {
  const dirs = [canonicalDir(env, scope), ...AGENT_IDS.map((id) => agentDir(env, id, scope))];
  return [...new Set(dirs)];
}

async function inspectSkill(
  env: Env,
  scope: Scope,
  id: string,
  extras: CatalogExtras,
): Promise<SkillSummary | null> {
  const canonicalPath = path.join(canonicalDir(env, scope), id);
  const canonicalExists = await hasSkillMd(canonicalPath);

  const links: AgentLinkStatus[] = [];
  for (const agentId of AGENT_IDS) {
    const entryPath = path.join(agentDir(env, agentId, scope), id);
    const fallback = canonicalExists ? 'canonical' : 'none';
    if (isCanonicalDir(env, agentId, scope)) {
      links.push({ agentId, state: fallback, path: entryPath });
      continue;
    }
    const info = await inspectEntry(entryPath, canonicalPath);
    if (readsCanonical(agentId) && info.state === 'none') {
      // 自分のフォルダに何も無くても、正本を直接読むので使える
      links.push({ agentId, state: fallback, path: entryPath });
    } else {
      links.push({ agentId, path: entryPath, ...info });
    }
  }

  let rootPath: string | undefined;
  let status: SkillStatus;
  if (canonicalExists) {
    rootPath = canonicalPath;
    status = links.some((l) => l.state === 'real') ? 'conflict' : 'managed';
  } else {
    for (const l of links) {
      if ((l.state === 'real' || l.state === 'foreign') && (await hasSkillMd(l.path))) {
        rootPath = l.path;
        break;
      }
    }
    if (rootPath) status = 'unmanaged';
    else if (links.some((l) => l.state === 'broken')) status = 'broken';
    else return null; // SKILL.md の無いフォルダはスキルではない
  }

  let name = id;
  let description = '';
  let updatedAt = '';
  let searchText = '';
  if (rootPath) {
    try {
      const parsed = await readSkillMd(rootPath);
      name = stringField(parsed.frontmatter, 'name') ?? id;
      description = stringField(parsed.frontmatter, 'description') ?? '';
      updatedAt = parsed.mtime.toISOString();
      searchText = parsed.markdownBody.slice(0, SEARCH_TEXT_LIMIT);
    } catch {
      // 読めないときはフォルダ名だけで出す
    }
  }

  const lock = extras.lock.get(lockKey(scope, id));
  const check = extras.check;
  return {
    id,
    name,
    description,
    scope,
    status,
    managedByCli: isManagedByCli(lock),
    lockStatus: lock?.status,
    source: lock?.source,
    hasUpdate: check ? check.updates.includes(id) || check.updates.includes(name) : undefined,
    hasLocalChanges: check
      ? check.localChanges.includes(id) || check.localChanges.includes(name)
      : undefined,
    links,
    updatedAt,
    canonicalPath,
    rootPath,
    searchText,
  };
}

export async function listSkillSummaries(
  env: Env,
  scope: Scope,
  extras: CatalogExtras,
): Promise<SkillSummary[]> {
  const names = new Set<string>();
  for (const dir of scanDirs(env, scope)) {
    for (const n of await listNames(dir)) names.add(n);
  }
  const results = await Promise.all([...names].map((id) => inspectSkill(env, scope, id, extras)));
  return results
    .filter((s): s is SkillSummary => s !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSkillSummary(
  env: Env,
  scope: Scope,
  id: string,
  extras: CatalogExtras,
): Promise<SkillSummary> {
  const s = await inspectSkill(env, scope, id, extras);
  if (!s) throw new HttpError(404, 'server.skillNotFound', { id });
  return s;
}

export async function getSkillDetail(
  env: Env,
  scope: Scope,
  id: string,
  extras: CatalogExtras,
): Promise<SkillDetail> {
  const summary = await getSkillSummary(env, scope, id, extras);
  if (!summary.rootPath) {
    return { ...summary, frontmatter: {}, markdownBody: '', rawContent: '', files: [] };
  }
  const [{ frontmatter, markdownBody, rawContent }, files] = await Promise.all([
    readSkillMd(summary.rootPath),
    buildFileTree(summary.rootPath),
  ]);
  return { ...summary, frontmatter, markdownBody, rawContent, files };
}
