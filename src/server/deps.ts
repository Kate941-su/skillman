import type { CheckResult } from '../shared/types';
import type { Env } from './config/agents';
import type { SkillsRunner } from './services/cliRunner';
import type { LockLoader } from './services/lock';

/** Project を除いた、起動時に決まる基準（Project はリクエストごとに画面が選ぶ） */
export type BaseEnv = Omit<Env, 'cwd'>;

export interface AppDeps {
  env: BaseEnv;
  token: string;
  loadLock: LockLoader;
  runSkills: SkillsRunner;
  skillsCliVersion: string;
  /** 起動時に選んでおく Project（--cwd か、ホーム以外で起動したときの今いるフォルダ）。無ければ null */
  launchProject?: string | null;
  /** dist/web の絶対パス。開発時（Vite の dev サーバーを使う）は無し */
  webRoot?: string;
  /** 直近の `skills check` の結果（メモリ上だけに持つ）。キーは Project のパス（無ければ ''） */
  state: { checks?: Record<string, CheckResult> };
}

/** Hono の c.get / c.set で使う、リクエストごとの値 */
export interface AppVars {
  Variables: {
    /** Project を選んでいないときの cwd はホーム（Project スコープは使わせない） */
    env: Env;
    project: string | null;
  };
}
