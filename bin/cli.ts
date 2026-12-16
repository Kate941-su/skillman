import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { serve } from '@hono/node-server';
import { createApp } from '../src/server/index';
import { runSkills } from '../src/server/services/cliRunner';
import { loadLockIndex } from '../src/server/services/lock';

const HELP = `skills-ui: ローカルの AI エージェント用スキルをブラウザで管理する

使い方: skills-ui [オプション]

  --port <番号>   待ち受けるポート（既定: 3456。使われていれば次の番号）
  --cwd <パス>    Project スコープの基準ディレクトリ（既定: 今いるディレクトリ）
  --no-open       ブラウザを自動で開かない
  --dev           開発用（Vite の dev サーバー http://localhost:5173 から使う）
  -h, --help      この説明を表示
`;

const DEV_TOKEN = 'dev';
const DEV_WEB_URL = 'http://127.0.0.1:5173';
const PORT_TRIES = 20;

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
      open: { type: 'boolean', default: true },
      dev: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowNegative: true,
  });
  if (values.help) {
    process.stdout.write(HELP);
    return;
  }

  const cwd = path.resolve(values.cwd ?? process.cwd());
  if (!fs.existsSync(cwd)) {
    console.error(`--cwd のディレクトリがありません: ${cwd}`);
    process.exit(1);
  }
  const startPort = Number(values.port);
  if (!Number.isInteger(startPort) || startPort <= 0 || startPort > 65535) {
    console.error(`--port が不正です: ${values.port}`);
    process.exit(1);
  }

  const dev = values.dev;
  const token = dev ? DEV_TOKEN : randomBytes(24).toString('base64url');
  const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
  if (!dev && !fs.existsSync(path.join(webRoot, 'index.html'))) {
    console.error('画面のファイル（dist/web）がありません。先に npm run build を実行してください');
    process.exit(1);
  }

  const app = createApp({
    env: { cwd, home: os.homedir(), platform: process.platform },
    token,
    loadLock: loadLockIndex,
    runSkills,
    skillsCliVersion: await skillsCliVersion(),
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
      console.error(`ポート ${port} で起動できませんでした:`, (e as Error).message);
      process.exit(1);
    }
  }

  const url = `${dev ? DEV_WEB_URL : `http://127.0.0.1:${port}`}/?token=${token}`;
  console.log(`skills-ui を起動しました（Project: ${cwd}）`);
  console.log(`  ${url}`);
  console.log('  終了するには Ctrl+C');
  if (values.open && !dev) {
    const { default: open } = await import('open');
    await open(url).catch(() =>
      console.warn('ブラウザを開けませんでした。上の URL を開いてください'),
    );
  }
}

void main();
