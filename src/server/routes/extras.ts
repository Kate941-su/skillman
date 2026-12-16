import type { Context } from 'hono';
import type { AppDeps, AppVars } from '../deps';
import type { CatalogExtras } from '../services/catalog';

/** skills check の結果は Project ごとに持つ（Project の無いときは ''） */
export function checkKey(c: Context<AppVars>): string {
  return c.get('project') ?? '';
}

/** 一覧と詳細に添える lock と check の結果 */
export async function catalogExtras(deps: AppDeps, c: Context<AppVars>): Promise<CatalogExtras> {
  return { lock: await deps.loadLock(c.get('env').cwd), check: deps.state.checks?.[checkKey(c)] };
}
