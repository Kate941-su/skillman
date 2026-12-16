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

/** 画面が選んだ Project を送るヘッダー（値は encodeURIComponent したパス） */
export const PROJECT_HEADER = 'x-skillman-project';

export interface ContextInfo {
  /** 選んでいる Project。選んでいなければ null（Global だけ見られる） */
  project: string | null;
  home: string;
  canonical: Record<Scope, string>;
  agents: AgentConfig[];
  skillsCliVersion: string;
  /** 正本へ移すときの退避先 */
  backupDir: string;
  rules: {
    canonical: Record<Scope, string>;
    targets: RuleTargetConfig[];
  };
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

// ---- ルール ----

/**
 * ルールを各エージェントへ届ける方法
 * - symlink: 正本のファイルへのシンボリックリンク（Claude Code の .claude/rules/<名前>.md）
 * - file: 正本から作ったファイルを書き出す（Cursor の .cursor/rules/<名前>.mdc）
 * - block: 1 つのファイル（GEMINI.md / AGENTS.md）の中の、skillman が書き込むブロック
 */
export type RuleTargetKind = 'symlink' | 'file' | 'block';

export interface RuleTargetConfig {
  id: AgentId;
  name: string;
  kind: RuleTargetKind;
  /** symlink / file はフォルダ、block はファイルの絶対パス。そのスコープで使えないときは null */
  globalPath: string | null;
  projectPath: string | null;
}

/**
 * エージェント側の、そのルールの状態
 * - linked: 正本へのシンボリックリンク（symlink）
 * - exported: 正本から書き出した中身が、今の正本と同じ（file / block）
 * - stale: 書き出した中身が、今の正本と違う（正本を直した・書き出し先を手で直した・正本が無い）
 * - real: 手で置いた実体ファイル（未管理）
 * - foreign: 正本以外を指すシンボリックリンクなど、skillman が作ったものではない
 * - broken: リンク切れのシンボリックリンク
 * - none: 何もない
 * - unsupported: このスコープでは書き出せない（Cursor の Global ルールは設定画面にあり、ファイルが無い）
 */
export type RuleTargetState =
  'linked' | 'exported' | 'stale' | 'real' | 'foreign' | 'broken' | 'none' | 'unsupported';

export interface RuleTargetStatus {
  agentId: AgentId;
  kind: RuleTargetKind;
  state: RuleTargetState;
  /** symlink / file はそのルールのファイル、block は GEMINI.md / AGENTS.md の絶対パス。unsupported のときは空 */
  path: string;
  /** シンボリックリンクのリンク先（絶対パス） */
  targetPath?: string;
  /** block のとき、書き出し先のファイル全体の大きさ（バイト）。ファイルが無ければ無し */
  fileSize?: number;
}

/**
 * - managed: 正本（.agents/rules）にある
 * - unmanaged: 正本に無く、エージェント側にだけ実体ファイルがある
 * - conflict: 正本にあり、エージェント側にも別の実体ファイルがある
 * - broken: 正本が無く、リンク切れや古い書き出しだけが残っている
 */
export type RuleStatus = 'managed' | 'unmanaged' | 'conflict' | 'broken';

export interface RuleFrontmatter {
  description?: string;
  /** 対象のファイルの glob（Claude Code の書き方）。無ければいつも使う */
  paths?: string | string[];
  /** Cursor 用。false にすると、paths が無くても必要なときだけ読むルールになる */
  alwaysApply?: boolean;
  [key: string]: unknown;
}

export interface RuleSummary {
  /** ファイル名から拡張子を除いたもの */
  id: string;
  name: string;
  description: string;
  scope: Scope;
  status: RuleStatus;
  /** 対象のファイルの glob。空ならいつも使う */
  paths: string[];
  alwaysApply: boolean;
  targets: RuleTargetStatus[];
  /** 本文を読む元のファイルの更新日時（ISO 8601）。読めないときは空文字 */
  updatedAt: string;
  /** 正本のパス（存在しなくても、置くべき場所） */
  canonicalPath: string;
  /** 本文を読む元のファイル。broken のときは無い */
  rootPath?: string;
  searchText: string;
}

export interface RuleDetail extends RuleSummary {
  frontmatter: RuleFrontmatter;
  markdownBody: string;
  rawContent: string;
}

export interface RuleTargetRequest {
  scope: Scope;
  enabled: boolean;
}

export interface RuleAdoptPlan {
  sourcePath: string;
  canonicalPath: string;
  backupPath: string;
  /** link: 元の場所に正本へのリンクを張る / generate: 元の場所に正本から作り直したファイルを置く */
  after: 'link' | 'generate';
}

export interface RuleSyncResult {
  /** 書き直したファイル */
  updated: string[];
  /** 書き直す前の中身を退避した場所（無ければ空） */
  backupPath?: string;
}

export interface ProjectsInfo {
  /** 最近選んだ Project（今もあるものだけ。新しい順） */
  recent: string[];
  /** 起動時に選んでおく Project（--cwd など）。無ければ null */
  launch: string | null;
}

export interface DirEntry {
  name: string;
  path: string;
  /** .git・.agents・.claude・AGENTS.md などがあり、Project らしい */
  project: boolean;
}

export interface DirListing {
  path: string;
  /** 一番上なら null */
  parent: string | null;
  entries: DirEntry[];
  /** 多すぎて途中までしか出していない */
  truncated: boolean;
}
