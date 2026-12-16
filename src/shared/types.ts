// フロントエンドとサーバーで共有する型

export type Scope = 'global' | 'project';

export const SCOPES: readonly Scope[] = ['global', 'project'];

export type AgentId = 'claude' | 'cursor' | 'gemini' | 'codex';

export const AGENT_IDS: readonly AgentId[] = ['claude', 'cursor', 'gemini', 'codex'];

export interface AgentConfig {
  id: AgentId;
  name: string;
  /** skills CLI の -a に渡す名前 */
  cliName: string;
  /** 絶対パス */
  globalDir: string;
  /** 絶対パス（現在の作業ディレクトリ基準） */
  projectDir: string;
  /** このエージェントのディレクトリが正本（.agents/skills）と同じになるスコープ */
  canonicalIn: Scope[];
}

/**
 * エージェントのディレクトリにある、そのスキル名のエントリの状態
 * - canonical: このエージェントは正本ディレクトリを直接読む（切替不可）。正本にスキルがある
 * - linked: 正本を指すシンボリックリンク
 * - real: 実体フォルダ（未管理）
 * - foreign: 正本以外を指すシンボリックリンク、またはファイル
 * - broken: リンク切れのシンボリックリンク
 * - none: 何もない
 */
export type LinkState = 'canonical' | 'linked' | 'real' | 'foreign' | 'broken' | 'none';

export interface AgentLinkStatus {
  agentId: AgentId;
  state: LinkState;
  /** このエージェント側のエントリの絶対パス */
  path: string;
  /** シンボリックリンクのリンク先（絶対パス） */
  targetPath?: string;
}

/**
 * - managed: 正本（.agents/skills）にある
 * - unmanaged: 正本に無く、エージェント側にだけ実体がある
 * - conflict: 正本にあり、エージェント側にも別の実体フォルダがある
 * - broken: リンク切れしか残っていない
 */
export type SkillStatus = 'managed' | 'unmanaged' | 'conflict' | 'broken';

export type LockStatus = 'tracked' | 'modified' | 'untracked' | 'missing';

export interface SkillFrontmatter {
  name?: string;
  description?: string;
  version?: string;
  [key: string]: unknown;
}

export interface SkillSummary {
  /** フォルダ名 */
  id: string;
  /** frontmatter.name またはフォルダ名 */
  name: string;
  description: string;
  scope: Scope;
  status: SkillStatus;
  /** skills CLI の lock に載っている（skills remove / update が使える） */
  managedByCli: boolean;
  lockStatus?: LockStatus;
  /** lock に記録された取得元 */
  source?: string;
  hasUpdate?: boolean;
  hasLocalChanges?: boolean;
  links: AgentLinkStatus[];
  /** SKILL.md の更新日時（ISO 8601）。読めないときは空文字 */
  updatedAt: string;
  /** 正本のパス（存在しなくても、置くべき場所） */
  canonicalPath: string;
  /** SKILL.md を読む元のフォルダ。broken のときは無い */
  rootPath?: string;
  /** 検索用の本文（小文字化しない生テキスト。長いものは切り詰める） */
  searchText: string;
}

export interface SkillFileNode {
  name: string;
  /** スキルのルートからの相対パス（区切りは /） */
  path: string;
  type: 'file' | 'directory' | 'symlink';
  children?: SkillFileNode[];
}

export interface SkillDetail extends SkillSummary {
  frontmatter: SkillFrontmatter;
  markdownBody: string;
  rawContent: string;
  files: SkillFileNode[];
}

export interface FileContent {
  path: string;
  size: number;
  binary: boolean;
  tooLarge: boolean;
  /** binary / tooLarge のときは null */
  content: string | null;
  /** シンタックスハイライト用の言語名 */
  language: string;
}

export interface ContextInfo {
  cwd: string;
  home: string;
  canonical: Record<Scope, string>;
  agents: AgentConfig[];
  skillsCliVersion: string;
  /** 正本へ移すときの退避先 */
  backupDir: string;
}

export interface CheckResult {
  updates: string[];
  localChanges: string[];
  checkedAt: string;
}

export interface AddRequest {
  repo: string;
  scope: Scope;
  agents: AgentId[];
  skillNames?: string[];
}

export interface UpdateRequest {
  scope: Scope;
  checkOnly?: boolean;
}

export interface LinkRequest {
  scope: Scope;
  enabled: boolean;
}

export interface AdoptRequest {
  scope: Scope;
  fromAgent: AgentId;
}

/** SSE のイベント */
export type CliEvent =
  | { type: 'log'; stream: 'stdout' | 'stderr' | 'info'; line: string }
  | { type: 'done'; code: number; ok: boolean; check?: CheckResult }
  | { type: 'error'; message: string };

export interface ApiError {
  error: string;
}
