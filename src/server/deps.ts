import type { CheckResult } from '../shared/types';
import type { Env } from './config/agents';
import type { SkillsRunner } from './services/cliRunner';
import type { LockLoader } from './services/lock';

export interface AppDeps {
  env: Env;
  token: string;
  loadLock: LockLoader;
  runSkills: SkillsRunner;
  skillsCliVersion: string;
  /** dist/web の絶対パス。開発時（Vite の dev サーバーを使う）は無し */
  webRoot?: string;
  /** 直近の `skills check` の結果（メモリ上だけに持つ） */
  state: { check?: CheckResult };
}
