import fs from 'node:fs/promises';
import path from 'node:path';

// 同梱している skills CLI に新しい版が出ていないかを、npm のレジストリに 1 日 1 回だけ問い合わせる。
// skillman は CLI の出力やエージェントの定義に頼っているので、版は package.json で固定し、
// 新しい版が出たら `npm run skills:upgrade` で確かめてから上げる（.claude/skills/upgrade-skills-cli）

export const REGISTRY_LATEST_URL = 'https://registry.npmjs.org/skills/latest';
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

export interface UpdateCheckState {
  checkedAt: string;
  latest: string;
}

export interface SkillsCliUpdate {
  current: string;
  latest: string;
  hasUpdate: boolean;
  /** レジストリに問い合わせずに、前回の結果を使ったか */
  cached: boolean;
}

export type FetchLatest = () => Promise<string>;

/** 最新版の番号を npm のレジストリから取る（送るのはパッケージ名だけ） */
export const fetchLatestFromRegistry: FetchLatest = async () => {
  const res = await fetch(REGISTRY_LATEST_URL, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const body = (await res.json()) as { version?: unknown };
  if (typeof body.version !== 'string') throw new Error('no version in registry response');
  return body.version;
};

/** "1.2.3" の大小。a が新しければ正。プレリリース（-beta など）は数字の部分だけで比べる */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .replace(/^v/, '')
      .split(/[-+]/)[0]!
      .split('.')
      .map((x) => Number.parseInt(x, 10) || 0);
  const [pa, pb] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function updateStateFile(home: string): string {
  return path.join(home, '.agents', '.skillman-update-check.json');
}

async function readState(file: string): Promise<UpdateCheckState | null> {
  try {
    const s = JSON.parse(await fs.readFile(file, 'utf8')) as Partial<UpdateCheckState>;
    if (typeof s.checkedAt === 'string' && typeof s.latest === 'string') {
      return { checkedAt: s.checkedAt, latest: s.latest };
    }
  } catch {
    // 無い・壊れているときは問い合わせ直す
  }
  return null;
}

/**
 * 前回の確認から 24 時間たっていればレジストリに問い合わせ、結果を stateFile に残す。
 * たっていなければ前回の結果を使う。問い合わせに失敗したら throw する（記録はしないので次の起動でまた試す）
 */
export async function checkSkillsCliUpdate(opts: {
  current: string;
  stateFile: string;
  now?: Date;
  fetchLatest?: FetchLatest;
  intervalMs?: number;
}): Promise<SkillsCliUpdate> {
  const now = opts.now ?? new Date();
  const interval = opts.intervalMs ?? CHECK_INTERVAL_MS;
  const state = await readState(opts.stateFile);
  const age = state ? now.getTime() - Date.parse(state.checkedAt) : Infinity;
  let latest: string;
  let cached: boolean;
  if (state && age >= 0 && age < interval) {
    latest = state.latest;
    cached = true;
  } else {
    latest = await (opts.fetchLatest ?? fetchLatestFromRegistry)();
    cached = false;
    const next: UpdateCheckState = { checkedAt: now.toISOString(), latest };
    await fs.mkdir(path.dirname(opts.stateFile), { recursive: true });
    await fs.writeFile(opts.stateFile, `${JSON.stringify(next, null, 2)}\n`);
  }
  return {
    current: opts.current,
    latest,
    hasUpdate: compareVersions(latest, opts.current) > 0,
    cached,
  };
}
