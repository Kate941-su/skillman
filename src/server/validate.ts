import type { AgentId, Scope } from '../shared/types';
import { AGENT_IDS, SCOPES } from '../shared/types';
import { HttpError } from './errors';

// CLI に渡す値は、ここで許した文字だけにする（spawn は shell:false だが、- で始まる値でフラグに化けるのも防ぐ）
const SKILL_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SKILL_SELECTOR = /^(?:\*|[A-Za-z0-9][A-Za-z0-9._ *-]{0,127})$/;
const SEGMENT = '[A-Za-z0-9_][A-Za-z0-9_.-]*';
const REPO_PATTERNS = [
  // owner/repo, owner/repo@ref
  new RegExp(`^${SEGMENT}/${SEGMENT}(?:@[A-Za-z0-9_.\\-/]+)?$`),
  // https://github.com/owner/repo(/tree/branch/path)
  new RegExp(`^https://(?:github\\.com|gitlab\\.com)/${SEGMENT}(?:/${SEGMENT})+/?$`),
  // git@github.com:owner/repo.git
  new RegExp(`^git@[A-Za-z0-9.-]+:${SEGMENT}/${SEGMENT}$`),
];

export function parseScope(v: unknown): Scope {
  if (typeof v === 'string' && (SCOPES as readonly string[]).includes(v)) return v as Scope;
  throw new HttpError(400, 'server.invalidScope');
}

/** Project を選んでいないのに Project スコープを求められたら 400 */
export function parseScopeFor(v: unknown, project: string | null): Scope {
  const scope = parseScope(v);
  if (scope === 'project' && !project) throw new HttpError(400, 'server.project.notSelected');
  return scope;
}

export function parseAgentId(v: unknown): AgentId {
  if (typeof v === 'string' && (AGENT_IDS as readonly string[]).includes(v)) return v as AgentId;
  throw new HttpError(400, 'server.unknownAgent', { value: String(v) });
}

export function parseSkillId(v: unknown): string {
  if (typeof v === 'string' && SKILL_ID.test(v)) return v;
  throw new HttpError(400, 'server.invalidSkillName');
}

export function parseRuleId(v: unknown): string {
  if (typeof v === 'string' && SKILL_ID.test(v)) return v;
  throw new HttpError(400, 'server.invalidRuleName');
}

export function parseSkillSelector(v: unknown): string {
  if (typeof v === 'string' && SKILL_SELECTOR.test(v)) return v;
  throw new HttpError(400, 'server.invalidSkillSelector', { value: String(v) });
}

export function parseRepo(v: unknown): string {
  if (typeof v !== 'string') throw new HttpError(400, 'server.repoRequired');
  const repo = v.trim();
  if (repo.length > 300 || repo.includes('..') || !REPO_PATTERNS.some((re) => re.test(repo))) {
    throw new HttpError(400, 'server.invalidRepo');
  }
  return repo;
}

export function parseBoolean(v: unknown, name: string): boolean {
  if (typeof v === 'boolean') return v;
  throw new HttpError(400, 'server.invalidBoolean', { name });
}
