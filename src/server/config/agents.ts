import path from 'node:path';
import type { Locale } from '../../shared/i18n';
import type { AgentConfig, AgentId, Scope } from '../../shared/types';

/** サーバーが扱う場所の基準 */
export interface Env {
  /** Project スコープの基準ディレクトリ */
  cwd: string;
  home: string;
  platform: NodeJS.Platform;
  /** サーバーの言語（CLI の出力、画面が言語を送らないときのエラー、ルールの書き出しの文） */
  locale: Locale;
}

interface AgentDef {
  id: AgentId;
  name: string;
  cliName: string;
  /** home からの相対 */
  global: string;
  /** cwd からの相対 */
  project: string;
  /** 正本（.agents/skills）を直接読むか。読むエージェントにはリンクを張らない */
  readsCanonical: boolean;
  /**
   * Project で、正本とは別に自分のフォルダとして見る場所（cwd からの相対）。
   * skills CLI は使わない（CLI の Project の置き場所は `project`）が、エージェント本体は読むので、
   * 手で置いたスキルを一覧に出し、正本へ移せるようにする。
   */
  projectOwn?: string;
}

// パスと readsCanonical は skills CLI 1.11.0 に合わせる
// （getSupportedAgents と、内部の isUniversalAgent / readsCanonicalGlobally）。
// Cursor / Gemini CLI / Codex は Global でも Project でも .agents/skills を直接読むので、
// リンクが要るのは Claude Code だけ。
// Cursor / Gemini CLI は Project でも .cursor/skills / .gemini/skills を読むので、skillman はそこも見る（projectOwn。CLI の定義とは別）。
const AGENT_DEFS: readonly AgentDef[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    cliName: 'claude-code',
    global: '.claude/skills',
    project: '.claude/skills',
    readsCanonical: false,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    cliName: 'cursor',
    global: '.cursor/skills',
    project: '.agents/skills',
    readsCanonical: true,
    projectOwn: '.cursor/skills',
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    cliName: 'gemini-cli',
    global: '.gemini/skills',
    project: '.agents/skills',
    readsCanonical: true,
    projectOwn: '.gemini/skills',
  },
  {
    id: 'codex',
    name: 'Codex',
    cliName: 'codex',
    global: '.agents/skills',
    project: '.agents/skills',
    readsCanonical: true,
  },
];

/** skills add で、リンク先を選ばなくても必ず渡すエージェント（正本に入れるため） */
export const CANONICAL_AGENT: AgentId = 'codex';

const CANONICAL_REL = '.agents/skills';

export function base(env: Env, scope: Scope): string {
  return scope === 'global' ? env.home : env.cwd;
}

export function canonicalDir(env: Env, scope: Scope): string {
  return path.join(base(env, scope), CANONICAL_REL);
}

export function backupDir(env: Env): string {
  return path.join(env.home, '.agents', '.skillman-backup');
}

function def(id: AgentId): AgentDef {
  const d = AGENT_DEFS.find((a) => a.id === id);
  if (!d) throw new Error(`unknown agent: ${id}`);
  return d;
}

/** skills CLI がこのエージェントに使うフォルダ */
function cliSkillsDir(env: Env, id: AgentId, scope: Scope): string {
  const d = def(id);
  return path.join(base(env, scope), scope === 'global' ? d.global : d.project);
}

/**
 * このエージェント自身のフォルダ（一覧で見る・リンクを張る／外す・正本へ移す元）。
 * ふつうは CLI と同じ。Project で projectOwn があればそこ（Cursor の .cursor/skills、Gemini CLI の .gemini/skills）。
 */
export function agentDir(env: Env, id: AgentId, scope: Scope): string {
  const own = def(id).projectOwn;
  if (scope === 'project' && own) return path.join(env.cwd, own);
  return cliSkillsDir(env, id, scope);
}

/** このエージェントは正本を直接読む（リンクは要らない） */
export function readsCanonical(id: AgentId): boolean {
  return def(id).readsCanonical;
}

/** このエージェントのフォルダが正本そのもの */
export function isCanonicalDir(env: Env, id: AgentId, scope: Scope): boolean {
  return agentDir(env, id, scope) === canonicalDir(env, scope);
}

export function agentConfigs(env: Env): AgentConfig[] {
  return AGENT_DEFS.map((d) => ({
    id: d.id,
    name: d.name,
    cliName: d.cliName,
    globalDir: cliSkillsDir(env, d.id, 'global'),
    projectDir: cliSkillsDir(env, d.id, 'project'),
    canonicalIn: d.readsCanonical ? ['global', 'project'] : [],
  }));
}

export function agentName(id: AgentId): string {
  return def(id).name;
}

export function cliNameOf(id: AgentId): string {
  return def(id).cliName;
}

export function symlinkType(env: Env): 'dir' | 'junction' {
  return env.platform === 'win32' ? 'junction' : 'dir';
}
