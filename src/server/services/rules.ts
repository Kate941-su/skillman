import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AgentId,
  RuleAdoptPlan,
  RuleDetail,
  RuleStatus,
  RuleSummary,
  RuleSyncResult,
  RuleTargetStatus,
  Scope,
} from '../../shared/types';
import { LOCALES } from '../../shared/i18n';
import { AGENT_IDS } from '../../shared/types';
import { backupDir, type Env } from '../config/agents';
import {
  canonicalRulePath,
  CANONICAL_RULE_EXT,
  RULE_EXT,
  ruleEntryPath,
  rulesCanonicalDir,
  ruleTargetKind,
  ruleTargetPath,
} from '../config/rules';
import { HttpError, isErrnoCode } from '../errors';
import { exists, move, timestamp } from './adopt';
import {
  cursorToCanonical,
  isGeneratedCursorRule,
  parseBlockFile,
  parseRule,
  renderBlockEntry,
  renderBlockFile,
  renderCursorRule,
  ruleAlwaysApply,
  ruleDescription,
  rulePaths,
  type BlockDoc,
  type BlockEntry,
  type ParsedRule,
} from './ruleFormat';
import { createLink, inspectEntry, setLink } from './symlink';

const SEARCH_TEXT_LIMIT = 20_000;
const RULE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

// ---- 読み取り ----

async function readTextOrNull(p: string): Promise<string | null> {
  try {
    return await fs.readFile(p, 'utf8');
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT') || isErrnoCode(e, 'ENOTDIR') || isErrnoCode(e, 'EISDIR')) {
      return null;
    }
    throw e;
  }
}

/** 正本のルールを読む（シンボリックリンクならリンク先）。無ければ null */
async function readCanonical(file: string): Promise<ParsedRule | null> {
  const st = await fs.stat(file).catch(() => null);
  if (!st?.isFile()) return null;
  return parseRule(await fs.readFile(file, 'utf8'));
}

/** フォルダの中の、ext で終わるファイル（とシンボリックリンク）の名前から拡張子を除いたもの */
async function listIds(dir: string | null, ext: string): Promise<string[]> {
  if (dir === null) return [];
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.') && e.name.endsWith(ext))
      .filter((e) => e.isFile() || e.isSymbolicLink())
      .map((e) => e.name.slice(0, -ext.length))
      .filter((id) => RULE_ID.test(id));
  } catch {
    return [];
  }
}

/** GEMINI.md / AGENTS.md を読む。同じ一覧の中では 1 回だけ読む */
type BlockCache = Map<string, Promise<{ doc: BlockDoc; size: number } | null>>;

function readBlock(cache: BlockCache, file: string) {
  let p = cache.get(file);
  if (!p) {
    p = readTextOrNull(file).then((text) =>
      text === null ? null : { doc: parseBlockFile(text), size: Buffer.byteLength(text) },
    );
    cache.set(file, p);
  }
  return p;
}

function sourceLabel(env: Env, p: string): string {
  return p === env.home || p.startsWith(env.home + path.sep)
    ? '~' + p.slice(env.home.length).split(path.sep).join('/')
    : p;
}

/**
 * Cursor 用に書き出したファイルの状態。expected は正本から作った中身の候補
 * （注意書きの言語ごと。どれかと同じなら古くない）
 */
async function inspectGenerated(
  entry: string,
  expected: readonly string[],
): Promise<Pick<RuleTargetStatus, 'state' | 'targetPath'>> {
  let st;
  try {
    st = await fs.lstat(entry);
  } catch (e) {
    if (isErrnoCode(e, 'ENOENT') || isErrnoCode(e, 'ENOTDIR')) return { state: 'none' };
    throw e;
  }
  if (st.isSymbolicLink()) {
    const targetPath = path.resolve(path.dirname(entry), await fs.readlink(entry));
    const alive = await fs.stat(entry).catch(() => null);
    return { state: alive ? 'foreign' : 'broken', targetPath };
  }
  if (!st.isFile()) return { state: 'foreign' };
  const text = await fs.readFile(entry, 'utf8');
  if (!isGeneratedCursorRule(text)) return { state: 'real' };
  return { state: expected.includes(text) ? 'exported' : 'stale' };
}

async function inspectTargets(
  env: Env,
  scope: Scope,
  id: string,
  canonical: ParsedRule | null,
  blocks: BlockCache,
): Promise<RuleTargetStatus[]> {
  const canonicalPath = canonicalRulePath(env, scope, id);
  const label = sourceLabel(env, canonicalPath);
  const targets: RuleTargetStatus[] = [];
  for (const agentId of AGENT_IDS) {
    const kind = ruleTargetKind(agentId);
    const entry = ruleEntryPath(env, agentId, scope, id);
    if (entry === null) {
      targets.push({ agentId, kind, state: 'unsupported', path: '' });
    } else if (kind === 'symlink') {
      const info = await inspectEntry(entry, canonicalPath, 'file');
      targets.push({ agentId, kind, path: entry, ...info });
    } else if (kind === 'file') {
      const expected = canonical ? LOCALES.map((l) => renderCursorRule(canonical, label, l)) : [];
      targets.push({ agentId, kind, path: entry, ...(await inspectGenerated(entry, expected)) });
    } else {
      const block = await readBlock(blocks, entry);
      const found = block?.doc.entries.find((x) => x.id === id);
      const state = !found
        ? 'none'
        : canonical && LOCALES.some((l) => found.content === renderBlockEntry(canonical, l).trim())
          ? 'exported'
          : 'stale';
      targets.push({ agentId, kind, state, path: entry, fileSize: block?.size });
    }
  }
  return targets;
}

/** エージェント側の実体ファイル（正本に移す前のもの）で、本文を読む元にできるもの */
function readableLocal(targets: RuleTargetStatus[]): RuleTargetStatus | undefined {
  return (
    targets.find((t) => t.kind === 'symlink' && (t.state === 'real' || t.state === 'foreign')) ??
    targets.find((t) => t.kind === 'file' && t.state === 'real')
  );
}

async function inspectRule(
  env: Env,
  scope: Scope,
  id: string,
  blocks: BlockCache,
): Promise<RuleSummary | null> {
  const canonicalPath = canonicalRulePath(env, scope, id);
  const canonical = await readCanonical(canonicalPath);
  const targets = await inspectTargets(env, scope, id, canonical, blocks);

  let status: RuleStatus;
  let rootPath: string | undefined;
  if (canonical) {
    rootPath = canonicalPath;
    status = targets.some((t) => t.state === 'real') ? 'conflict' : 'managed';
  } else {
    const local = readableLocal(targets);
    if (local && (await fs.stat(local.path).catch(() => null))?.isFile()) {
      rootPath = local.path;
      status = 'unmanaged';
    } else if (targets.some((t) => t.state === 'broken' || t.state === 'stale')) {
      status = 'broken';
    } else {
      return null;
    }
  }

  let parsed: ParsedRule = { frontmatter: {}, body: '' };
  let fm = parsed.frontmatter;
  let updatedAt = '';
  if (rootPath) {
    try {
      const [text, st] = await Promise.all([fs.readFile(rootPath, 'utf8'), fs.stat(rootPath)]);
      parsed = parseRule(text);
      // Cursor の .mdc は globs で書くので、paths の形に直して読む
      fm = rootPath.endsWith(RULE_EXT.file)
        ? parseRule(cursorToCanonical(text)).frontmatter
        : parsed.frontmatter;
      updatedAt = st.mtime.toISOString();
    } catch {
      // 読めないときは名前だけで出す
    }
  }

  return {
    id,
    name: id,
    description: ruleDescription(fm),
    scope,
    status,
    paths: rulePaths(fm),
    alwaysApply: ruleAlwaysApply(fm),
    targets,
    updatedAt,
    canonicalPath,
    rootPath,
    searchText: parsed.body.slice(0, SEARCH_TEXT_LIMIT),
  };
}

async function collectIds(env: Env, scope: Scope, blocks: BlockCache): Promise<string[]> {
  const ids = new Set<string>(await listIds(rulesCanonicalDir(env, scope), CANONICAL_RULE_EXT));
  for (const agentId of AGENT_IDS) {
    const kind = ruleTargetKind(agentId);
    const p = ruleTargetPath(env, agentId, scope);
    if (p === null) continue;
    if (kind === 'block') {
      for (const x of (await readBlock(blocks, p))?.doc.entries ?? []) ids.add(x.id);
    } else {
      for (const id of await listIds(p, RULE_EXT[kind])) ids.add(id);
    }
  }
  return [...ids];
}

export async function listRuleSummaries(env: Env, scope: Scope): Promise<RuleSummary[]> {
  const blocks: BlockCache = new Map();
  const ids = await collectIds(env, scope, blocks);
  const results = await Promise.all(ids.map((id) => inspectRule(env, scope, id, blocks)));
  return results
    .filter((r): r is RuleSummary => r !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRuleSummary(env: Env, scope: Scope, id: string): Promise<RuleSummary> {
  const r = await inspectRule(env, scope, id, new Map());
  if (!r) throw new HttpError(404, 'server.ruleNotFound', { id });
  return r;
}

export async function getRuleDetail(env: Env, scope: Scope, id: string): Promise<RuleDetail> {
  const summary = await getRuleSummary(env, scope, id);
  if (!summary.rootPath) {
    return { ...summary, frontmatter: {}, markdownBody: '', rawContent: '' };
  }
  const rawContent = await fs.readFile(summary.rootPath, 'utf8');
  const { frontmatter, body } = parseRule(rawContent);
  return { ...summary, frontmatter, markdownBody: body, rawContent };
}

// ---- 書き込み ----

/**
 * 一時ファイルに書いてから置き換える。p がシンボリックリンクなら、リンク先を書き換える
 * （GEMINI.md / AGENTS.md を別の場所へのリンクにしている人がいるため）
 */
async function writeFileAtomic(p: string, text: string): Promise<void> {
  let target = p;
  const st = await fs.lstat(p).catch(() => null);
  if (st?.isSymbolicLink()) {
    try {
      target = await fs.realpath(p);
    } catch {
      throw new HttpError(409, 'server.rules.brokenSymlink', { path: p });
    }
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.skillman-${process.pid}-${Date.now()}.tmp`;
  await fs.writeFile(tmp, text);
  try {
    await fs.rename(tmp, target);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
}

function rulesBackupDir(env: Env, now: Date): string {
  return path.join(backupDir(env), timestamp(now), 'rules');
}

/** ファイルを退避先へコピーする（同じ名前があれば番号を付ける） */
async function backupCopy(file: string, dir: string, prefix: string): Promise<string> {
  await fs.mkdir(dir, { recursive: true });
  let dest = path.join(dir, `${prefix}-${path.basename(file)}`);
  for (let i = 2; await exists(dest); i++) {
    dest = path.join(dir, `${prefix}-${i}-${path.basename(file)}`);
  }
  await fs.copyFile(await fs.realpath(file), dest, fs.constants.COPYFILE_EXCL);
  return dest;
}

/** GEMINI.md / AGENTS.md のブロックを書き換える。ブロックの外は変えない */
async function writeBlock(
  env: Env,
  scope: Scope,
  file: string,
  update: (entries: BlockEntry[]) => BlockEntry[],
): Promise<void> {
  const text = (await readTextOrNull(file)) ?? '';
  const doc = parseBlockFile(text);
  const next = renderBlockFile(
    doc,
    update(doc.entries),
    sourceLabel(env, rulesCanonicalDir(env, scope)),
    env.locale,
  );
  if (next === text) return;
  if (next === '') {
    // 中身が skillman のブロックだけだったファイル。消しても手で書いたものは失われない
    if (text !== '') await fs.rm(file);
    return;
  }
  await writeFileAtomic(file, next);
}

async function requireCanonical(env: Env, scope: Scope, id: string): Promise<ParsedRule> {
  const canonical = await readCanonical(canonicalRulePath(env, scope, id));
  if (!canonical) throw new HttpError(409, 'server.rules.noCanonical');
  return canonical;
}

/**
 * エージェントへの書き出しを切り替える
 * - Claude Code: 正本へのシンボリックリンクを張る／外す（実体ファイルには触れない）
 * - Cursor: 正本から .mdc を書き出す／消す（skillman が書き出したものだけ。中身が違えば退避してから消す）
 * - Gemini CLI / Codex: GEMINI.md / AGENTS.md のブロックに入れる／ブロックから外す
 */
export async function setRuleTarget(
  env: Env,
  scope: Scope,
  id: string,
  agentId: AgentId,
  enabled: boolean,
  now = new Date(),
): Promise<void> {
  const entry = ruleEntryPath(env, agentId, scope, id);
  if (entry === null) {
    throw new HttpError(400, 'server.rules.unsupportedTarget');
  }
  const canonicalPath = canonicalRulePath(env, scope, id);
  const kind = ruleTargetKind(agentId);

  if (kind === 'symlink') {
    await setLink(entry, canonicalPath, enabled, 'file');
    return;
  }

  if (kind === 'block') {
    const canonical = enabled ? await requireCanonical(env, scope, id) : null;
    await writeBlock(env, scope, entry, (entries) => {
      if (!canonical) return entries.filter((x) => x.id !== id);
      const content = renderBlockEntry(canonical, env.locale);
      return entries.some((x) => x.id === id)
        ? entries.map((x) => (x.id === id ? { id, content } : x))
        : [...entries, { id, content }];
    });
    return;
  }

  // Cursor
  const canonical = enabled ? await requireCanonical(env, scope, id) : null;
  const label = sourceLabel(env, canonicalPath);
  const expected = canonical ? renderCursorRule(canonical, label, env.locale) : null;
  const variants = canonical ? LOCALES.map((l) => renderCursorRule(canonical, label, l)) : [];
  const info = await inspectGenerated(entry, variants);
  if (info.state === 'real') {
    throw new HttpError(409, 'server.rules.handWritten', { path: entry });
  }
  if (info.state === 'foreign') {
    throw new HttpError(409, 'server.rules.notGenerated', { path: entry });
  }
  if (enabled) {
    if (info.state === 'exported') return;
    if (info.state === 'broken') await fs.unlink(entry);
    if (info.state === 'stale')
      await backupCopy(entry, rulesBackupDir(env, now), `${scope}-cursor`);
    await writeFileAtomic(entry, expected!);
    return;
  }
  if (info.state === 'none') return;
  if (info.state === 'stale') await backupCopy(entry, rulesBackupDir(env, now), `${scope}-cursor`);
  await fs.unlink(entry);
}

/**
 * 正本を直したあと、古くなった書き出し（Cursor の .mdc、GEMINI.md / AGENTS.md のブロック）を作り直す。
 * 書き直すファイルは、前の中身を退避してから書き直す。正本が無いルールの書き出しは残す（スイッチで外す）
 */
export async function syncRuleExports(
  env: Env,
  scope: Scope,
  now = new Date(),
): Promise<RuleSyncResult> {
  const rules = await listRuleSummaries(env, scope);
  const dir = rulesBackupDir(env, now);
  const updated: string[] = [];
  const blockFiles = new Set<string>();
  let backedUp = false;

  for (const rule of rules) {
    if (rule.status !== 'managed' && rule.status !== 'conflict') continue;
    for (const t of rule.targets) {
      if (t.state !== 'stale') continue;
      if (t.kind === 'block') {
        blockFiles.add(t.path);
      } else if (t.kind === 'file') {
        // stale のファイルは setRuleTarget が退避してから書き直す
        await setRuleTarget(env, scope, rule.id, t.agentId, true, now);
        backedUp = true;
        updated.push(t.path);
      }
    }
  }

  for (const file of blockFiles) {
    await backupCopy(file, dir, `${scope}`);
    backedUp = true;
    const fresh = new Map<string, string>();
    for (const rule of rules) {
      const canonical = await readCanonical(rule.canonicalPath);
      if (canonical) fresh.set(rule.id, renderBlockEntry(canonical, env.locale));
    }
    await writeBlock(env, scope, file, (entries) =>
      entries.map((x) => ({ id: x.id, content: fresh.get(x.id) ?? x.content })),
    );
    updated.push(file);
  }

  return { updated, backupPath: backedUp ? dir : undefined };
}

// ---- 正本へ移す ----

export function ruleAdoptPlan(
  env: Env,
  scope: Scope,
  id: string,
  fromAgent: AgentId,
  now = new Date(),
): RuleAdoptPlan {
  const kind = ruleTargetKind(fromAgent);
  const sourcePath = ruleEntryPath(env, fromAgent, scope, id);
  if (kind === 'block' || sourcePath === null) {
    throw new HttpError(400, 'server.rules.cannotAdopt');
  }
  return {
    sourcePath,
    canonicalPath: canonicalRulePath(env, scope, id),
    backupPath: path.join(
      rulesBackupDir(env, now),
      `${scope}-${fromAgent}`,
      path.basename(sourcePath),
    ),
    after: kind === 'symlink' ? 'link' : 'generate',
  };
}

/**
 * エージェント側の実体ファイルを正本へ移す。
 * 1. 正本へ書く（Cursor の .mdc は paths の形に変える）→ 2. 中身を照合 → 3. 元のファイルを退避
 * → 4. 元の場所に、正本へのリンク（Claude Code）か正本から作り直したファイル（Cursor）を置く。
 * 途中で失敗したら、それまでの手順を逆に戻す。
 */
export async function adoptRule(
  env: Env,
  scope: Scope,
  id: string,
  fromAgent: AgentId,
  now = new Date(),
): Promise<RuleAdoptPlan> {
  const plan = ruleAdoptPlan(env, scope, id, fromAgent, now);
  const { sourcePath, canonicalPath, backupPath, after } = plan;

  const st = await fs.lstat(sourcePath).catch(() => null);
  if (!st) throw new HttpError(404, 'server.adopt.sourceMissing', { path: sourcePath });
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new HttpError(409, 'server.rules.notRealFile', { path: sourcePath });
  }
  const raw = await fs.readFile(sourcePath, 'utf8');
  if (after === 'generate' && isGeneratedCursorRule(raw)) {
    throw new HttpError(409, 'server.rules.generatedFile', { path: sourcePath });
  }
  if (await exists(canonicalPath)) {
    throw new HttpError(409, 'server.adopt.canonicalExists', { path: canonicalPath });
  }
  if (await exists(backupPath))
    throw new HttpError(409, 'server.adopt.backupExists', { path: backupPath });

  // 1. 書く・2. 照合
  const content = after === 'link' ? raw : cursorToCanonical(raw);
  await fs.mkdir(path.dirname(canonicalPath), { recursive: true });
  try {
    await fs.writeFile(canonicalPath, content, { flag: 'wx' });
    if ((await fs.readFile(canonicalPath, 'utf8')) !== content) {
      throw new HttpError(500, 'server.rules.writeMismatch');
    }
  } catch (e) {
    if (!isErrnoCode(e, 'EEXIST')) await fs.rm(canonicalPath, { force: true });
    throw e;
  }

  // 3. 退避
  try {
    await move(sourcePath, backupPath);
  } catch (e) {
    await fs.rm(canonicalPath, { force: true });
    throw e;
  }

  // 4. 元の場所
  try {
    if (after === 'link') {
      await createLink(canonicalPath, sourcePath, 'file');
    } else {
      const generated = renderCursorRule(
        parseRule(content),
        sourceLabel(env, canonicalPath),
        env.locale,
      );
      await fs.writeFile(sourcePath, generated, { flag: 'wx' });
    }
  } catch (e) {
    // 書きかけのファイルが残っていても、rename で元のファイルに置き換わる
    await move(backupPath, sourcePath);
    await fs.rm(canonicalPath, { force: true });
    throw e;
  }
  return plan;
}
