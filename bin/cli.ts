import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { serve } from '@hono/node-server';
import { createApp } from '../src/server/index';
import { envLocale } from '../src/server/envLocale';
import { HttpError } from '../src/server/errors';
import { resolveLocale, translator, type Translate } from '../src/shared/i18n';
import { runSkills } from '../src/server/services/cliRunner';
import { loadLockIndex } from '../src/server/services/lock';
import { resolveProject } from '../src/server/services/projects';
import {
  CHECK_INTERVAL_MS,
  checkSkillsCliUpdate,
  updateStateFile,
} from '../src/server/services/skillsCliUpdate';

const DEV_TOKEN = 'dev';
const DEV_WEB_URL = 'http://127.0.0.1:5173';
const PORT_TRIES = 20;

/**
 * 同梱の skills CLI に新しい版が出ていたらターミナルに知らせる（問い合わせは 1 日 1 回まで）。
 * ソースから動かしているとき（開発者）だけ。
 * ネットにつながらないときは何も出さない。SKILLMAN_NO_UPDATE_CHECK=1 で止める
 */
function watchSkillsCliUpdate(current: string, t: Translate): void {
  if (process.env.SKILLMAN_NO_UPDATE_CHECK || current === 'unknown') return;
  // dist/cli.js からも bin/cli.ts からも、1 つ上がリポジトリ。
  // npm から入れたもの（scripts/ を含めない）では上げられないので知らせない（版は公開する側が上げる）
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  if (!fs.existsSync(path.join(repo, 'scripts', 'upgrade-skills.ts'))) return;
  const check = () =>
    checkSkillsCliUpdate({ current, stateFile: updateStateFile(os.homedir()) })
      .then((u) => {
        if (!u.hasUpdate) return;
        console.log(`\n${t('cli.skillsUpdate', { current: u.current, latest: u.latest })}`);
        console.log(`  cd ${repo} && npm run skills:upgrade\n`);
      })
      .catch(() => {});
  void check();
  // 起動したままでも 1 日 1 回確かめる（前回から 24 時間たっていなければ前回の結果を使う）
  setInterval(() => void check(), CHECK_INTERVAL_MS).unref();
}

async function skillsCliVersion(): Promise<string> {
  try {
    const { version } = await import('skills');
    return version;
  } catch {
    return 'unknown';
  }
}

function listen(app: ReturnType<typeof createApp>, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }) as Server;
    server.once('listening', () => resolve(server));
    server.once('error', (e) => {
      server.close();
      reject(e);
    });
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', default: '3456' },
      cwd: { type: 'string' },
      lang: { type: 'string' },
      open: { type: 'boolean', default: true },
      dev: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowNegative: true,
  });
  const langOk = values.lang === undefined || resolveLocale(values.lang) !== null;
  const locale = (values.lang && resolveLocale(values.lang)) || envLocale();
  const t = translator(locale);
  if (!langOk) {
    console.error(t('cli.badLang', { value: values.lang ?? '' }));
    process.exit(1);
  }

  if (values.help) {
    process.stdout.write(t('cli.help'));
    return;
  }

  const home = os.homedir();
  // 起動時に選んでおく Project: --cwd か、ホーム以外（Project のフォルダ）で起動したときの今いるフォルダ。
  // ホームや / で起動したときは選ばない（Global だけ。Project は画面で選ぶ）
  let launchProject: string | null = null;
  if (values.cwd !== undefined) {
    try {
      launchProject = await resolveProject(home, path.resolve(values.cwd));
    } catch (e) {
      const msg = e instanceof HttpError ? e.localized(locale) : String(e);
      console.error(t('cli.cwdInvalid', { message: msg }));
      process.exit(1);
    }
  } else {
    const here = process.cwd();
    if (path.dirname(here) !== here) {
      launchProject = await resolveProject(home, here).catch(() => null);
    }
  }
  const startPort = Number(values.port);
  if (!Number.isInteger(startPort) || startPort <= 0 || startPort > 65535) {
    console.error(t('cli.badPort', { value: values.port }));
    process.exit(1);
  }

  const dev = values.dev;
  const token = dev ? DEV_TOKEN : randomBytes(24).toString('base64url');
  const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
  if (!dev && !fs.existsSync(path.join(webRoot, 'index.html'))) {
    console.error(t('cli.noWebFiles'));
    process.exit(1);
  }

  const cliVersion = await skillsCliVersion();
  const app = createApp({
    env: { home, platform: process.platform, locale },
    launchProject,
    token,
    loadLock: (dir) => loadLockIndex(dir, locale),
    runSkills,
    skillsCliVersion: cliVersion,
    webRoot: dev ? undefined : webRoot,
    state: {},
  });

  // 開発時は Vite のプロキシ先が固定なので、ポートを変えない
  const tries = dev ? 1 : PORT_TRIES;
  let port = startPort;
  for (let i = 0; ; i++) {
    try {
      await listen(app, port);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EADDRINUSE' && i + 1 < tries) {
        port++;
        continue;
      }
      console.error(t('cli.listenFailed', { port }), (e as Error).message);
      process.exit(1);
    }
  }

  const url = `${dev ? DEV_WEB_URL : `http://127.0.0.1:${port}`}/?token=${token}`;
  console.log(launchProject ? t('cli.started', { cwd: launchProject }) : t('cli.startedNoProject'));
  console.log(`  ${url}`);
  console.log(`  ${t('cli.quitHint')}`);
  if (values.open && !dev) {
    const { default: open } = await import('open');
    await open(url).catch(() => console.warn(t('cli.openFailed')));
  }
  watchSkillsCliUpdate(cliVersion, t);
}

void main();
