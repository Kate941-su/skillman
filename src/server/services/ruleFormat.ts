import matter from 'gray-matter';
import { translate, type Locale } from '../../shared/i18n';
import type { RuleFrontmatter } from '../../shared/types';
import { stringField } from './reader';

// ルールのファイルの読み書き（純粋な文字列の変換だけ。ファイルには触らない）

/** skillman が書き出した Cursor のファイルに入れる印 */
export const GENERATED_MARK = 'skillman:generated';

const BLOCK_BEGIN = '<!-- skillman:rules:begin';
const BLOCK_END = '<!-- skillman:rules:end -->';
const ENTRY_RE = /^<!-- skillman:rule id=([A-Za-z0-9][A-Za-z0-9._-]*) -->$/;

export interface ParsedRule {
  frontmatter: RuleFrontmatter;
  body: string;
}

function unquote(v: string): string {
  const t = v.trim();
  if (t.length >= 2 && (t[0] === '"' || t[0] === "'") && t.at(-1) === t[0]) {
    if (t[0] === '"') {
      try {
        return JSON.parse(t) as string;
      } catch {
        // 下で引用符だけ外す
      }
    }
    return t.slice(1, -1);
  }
  return t;
}

/**
 * YAML として読めない frontmatter（Cursor の `globs: **\/*.ts` のように * で始まる値など）を、
 * `key: value` と `- item` の行だけで読む
 */
function lenientFrontmatter(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s+-\s*(.*)$/.exec(line);
    if (item && listKey) {
      const list = Array.isArray(out[listKey]) ? (out[listKey] as string[]) : [];
      list.push(unquote(item[1]!));
      out[listKey] = list;
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, raw] = kv as unknown as [string, string, string];
    listKey = raw.trim() === '' ? key : null;
    const v = unquote(raw);
    out[key] = v === 'true' ? true : v === 'false' ? false : v;
  }
  return out;
}

/** frontmatter と本文に分ける。YAML が壊れていても、読める範囲で読む */
export function parseRule(raw: string): ParsedRule {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
  if (!m) return { frontmatter: {}, body: raw };
  const body = raw.slice(m[0].length);
  try {
    // オプションを渡すと gray-matter はキャッシュを使わない。キャッシュは読み取りの前に入るので、
    // YAML が壊れた文字列を 2 回目に読むと、エラーにならず空の frontmatter が返ってしまう
    const data = matter(raw, {}).data as RuleFrontmatter;
    return { frontmatter: { ...data }, body };
  } catch {
    return { frontmatter: lenientFrontmatter(m[1]!), body };
  }
}

function splitGlobs(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  return list
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim())
    .filter(Boolean);
}

/** 対象のファイルの glob。空ならいつも使うルール */
export function rulePaths(fm: RuleFrontmatter): string[] {
  return splitGlobs(fm.paths);
}

export function ruleAlwaysApply(fm: RuleFrontmatter): boolean {
  return typeof fm.alwaysApply === 'boolean' ? fm.alwaysApply : rulePaths(fm).length === 0;
}

export function ruleDescription(fm: RuleFrontmatter): string {
  return stringField(fm, 'description') ?? '';
}

/** 正本から Cursor の .mdc を作る。source は正本の場所（表示用）。locale は注意書きの言語 */
export function renderCursorRule(parsed: ParsedRule, source: string, locale: Locale): string {
  const fm = parsed.frontmatter;
  const desc = ruleDescription(fm);
  // Cursor は globs を引用符なし・カンマ区切りで書く
  return [
    '---',
    `description: ${desc ? JSON.stringify(desc) : ''}`,
    `globs: ${rulePaths(fm).join(',')}`,
    `alwaysApply: ${ruleAlwaysApply(fm)}`,
    '---',
    '',
    `<!-- ${GENERATED_MARK} from ${source} : ${translate(locale, 'export.cursorNote')} -->`,
    '',
    parsed.body.trim(),
    '',
  ].join('\n');
}

export function isGeneratedCursorRule(text: string): boolean {
  return text.includes(GENERATED_MARK);
}

/** Cursor の .mdc を正本の形（Claude Code と同じ paths）に変える */
export function cursorToCanonical(raw: string): string {
  const { frontmatter: fm, body } = parseRule(raw);
  const globs = splitGlobs(fm.globs);
  const always = fm.alwaysApply === true;
  const out: Record<string, unknown> = {};
  const desc = ruleDescription(fm);
  if (desc) out.description = desc;
  if (globs.length > 0) out.paths = globs;
  // 既定（paths があれば必要なときだけ、無ければいつも）と違うときだけ書く
  if (always && globs.length > 0) out.alwaysApply = true;
  if (!always && globs.length === 0) out.alwaysApply = false;
  const text = body.replace(/^\s*\n/, '');
  return Object.keys(out).length > 0 ? matter.stringify(text, out) : text;
}

// ---- GEMINI.md / AGENTS.md のブロック ----

export interface BlockEntry {
  id: string;
  content: string;
}

export interface BlockDoc {
  /** ブロックより前（ブロックの行の前の改行まで含む）。ブロックが無ければファイル全体 */
  before: string;
  /** ブロックより後（ブロックの行の後の改行から） */
  after: string;
  hasBlock: boolean;
  entries: BlockEntry[];
}

/** GEMINI.md / AGENTS.md から、skillman が書き込むブロックを取り出す */
export function parseBlockFile(text: string): BlockDoc {
  const lines = text.split('\n');
  const b = lines.findIndex((l) => l.startsWith(BLOCK_BEGIN));
  const e = b < 0 ? -1 : lines.findIndex((l, i) => i > b && l.trim() === BLOCK_END);
  if (b < 0 || e < 0) return { before: text, after: '', hasBlock: false, entries: [] };
  const entries: BlockEntry[] = [];
  let current: { id: string; lines: string[] } | null = null;
  const flush = () => {
    if (current) entries.push({ id: current.id, content: current.lines.join('\n').trim() });
  };
  for (const line of lines.slice(b + 1, e)) {
    const m = ENTRY_RE.exec(line.trim());
    if (m) {
      flush();
      current = { id: m[1]!, lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  flush();
  // before + ブロックの行 + after で元のファイルに戻るように分ける
  return {
    before: b > 0 ? `${lines.slice(0, b).join('\n')}\n` : '',
    after: e + 1 < lines.length ? `\n${lines.slice(e + 1).join('\n')}` : '',
    hasBlock: true,
    entries,
  };
}

/** ブロックに入れる 1 つのルールの中身（frontmatter を除き、対象のファイルを一文で添える） */
export function renderBlockEntry(parsed: ParsedRule, locale: Locale): string {
  const paths = rulePaths(parsed.frontmatter);
  const body = parsed.body.trim();
  if (paths.length === 0) return body;
  const list = paths.map((p) => `\`${p}\``).join(', ');
  return `> ${translate(locale, 'export.appliesTo', { list })}\n\n${body}`;
}

/**
 * ブロックを entries で置き換えたファイルの中身を返す。ブロックの外は変えない。
 * entries が空ならブロックを消す。残りが空白だけなら空文字を返す（呼び出し側でファイルを消す）
 */
export function renderBlockFile(
  doc: BlockDoc,
  entries: BlockEntry[],
  source: string,
  locale: Locale,
): string {
  if (entries.length === 0) {
    if (!doc.hasBlock) return doc.before;
    const before = doc.before.replace(/\n+$/, '');
    const after = doc.after.replace(/^\n+/, '');
    const joined = before && after ? `${before}\n\n${after}` : before || after;
    if (joined.trim() === '') return '';
    return joined.endsWith('\n') ? joined : `${joined}\n`;
  }
  const block = [
    `${BLOCK_BEGIN} ${translate(locale, 'export.blockHeader', { source })} -->`,
    '',
    ...entries.flatMap((x) => [`<!-- skillman:rule id=${x.id} -->`, '', x.content.trim(), '']),
    BLOCK_END,
  ].join('\n');
  if (doc.hasBlock) return `${doc.before}${block}${doc.after || '\n'}`;
  const before = doc.before.replace(/\n+$/, '');
  return before.trim() === '' ? `${block}\n` : `${before}\n\n${block}\n`;
}
