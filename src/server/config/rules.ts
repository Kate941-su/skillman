import path from 'node:path';
import type { AgentId, RuleTargetConfig, RuleTargetKind, Scope } from '../../shared/types';
import { AGENT_IDS } from '../../shared/types';
import { agentName, base, type Env } from './agents';

interface RuleTargetDef {
  id: AgentId;
  kind: RuleTargetKind;
  /** home からの相対。symlink / file はフォルダ、block はファイル。null はそのスコープで使えない */
  global: string | null;
  /** cwd からの相対 */
  project: string | null;
}

// 2026-12 時点の各エージェントの仕様に合わせる。エージェントを上げたらここが変わっていないか確かめる
// - Claude Code: .claude/rules/*.md（frontmatter の paths で対象を絞れる）
// - Cursor: .cursor/rules/*.mdc（description / globs / alwaysApply）。Global のルールは設定画面にあり、ファイルが無い
// - Gemini CLI: GEMINI.md（~/.gemini/GEMINI.md と、プロジェクトの GEMINI.md）
// - Codex: AGENTS.md（~/.codex/AGENTS.md と、プロジェクトの AGENTS.md）。合わせて 32 KiB までしか読まない
const DEFS: readonly RuleTargetDef[] = [
  { id: 'claude', kind: 'symlink', global: '.claude/rules', project: '.claude/rules' },
  { id: 'cursor', kind: 'file', global: null, project: '.cursor/rules' },
  { id: 'gemini', kind: 'block', global: '.gemini/GEMINI.md', project: 'GEMINI.md' },
  { id: 'codex', kind: 'block', global: '.codex/AGENTS.md', project: 'AGENTS.md' },
];

/** symlink / file のとき、ルールのファイルに付ける拡張子 */
export const RULE_EXT: Record<Exclude<RuleTargetKind, 'block'>, string> = {
  symlink: '.md',
  file: '.mdc',
};

/** 正本のルールの拡張子 */
export const CANONICAL_RULE_EXT = '.md';

const CANONICAL_RULES_REL = '.agents/rules';

function def(id: AgentId): RuleTargetDef {
  const d = DEFS.find((x) => x.id === id);
  if (!d) throw new Error(`unknown agent: ${id}`);
  return d;
}

export function rulesCanonicalDir(env: Env, scope: Scope): string {
  return path.join(base(env, scope), CANONICAL_RULES_REL);
}

export function canonicalRulePath(env: Env, scope: Scope, id: string): string {
  return path.join(rulesCanonicalDir(env, scope), id + CANONICAL_RULE_EXT);
}

export function ruleTargetKind(id: AgentId): RuleTargetKind {
  return def(id).kind;
}

/** そのエージェントのルールのフォルダ（block のときはファイル）。使えないスコープなら null */
export function ruleTargetPath(env: Env, id: AgentId, scope: Scope): string | null {
  const d = def(id);
  const rel = scope === 'global' ? d.global : d.project;
  return rel === null ? null : path.join(base(env, scope), rel);
}

/** そのルールのエージェント側のパス（block のときは GEMINI.md / AGENTS.md）。使えないスコープなら null */
export function ruleEntryPath(env: Env, id: AgentId, scope: Scope, ruleId: string): string | null {
  const p = ruleTargetPath(env, id, scope);
  if (p === null) return null;
  const kind = def(id).kind;
  return kind === 'block' ? p : path.join(p, ruleId + RULE_EXT[kind]);
}

export function ruleTargetConfigs(env: Env): RuleTargetConfig[] {
  return AGENT_IDS.map((id) => ({
    id,
    name: agentName(id),
    kind: def(id).kind,
    globalPath: ruleTargetPath(env, id, 'global'),
    projectPath: ruleTargetPath(env, id, 'project'),
  }));
}
