// skills CLI を新しい版に上げてよいかを確かめ、通れば上げる。
//   npm run skills:upgrade                 最新版で試す。通らなければ元の版に戻す
//   npm run skills:upgrade -- --keep       通らなくても新しい版のままにする（直すとき）
//   npm run skills:upgrade -- --to 1.12.0  版を指定する
// 手順の全体と、通らなかったときの直し方は .claude/skills/upgrade-skills-cli/SKILL.md
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { envLocale } from '../src/server/envLocale';
import { compareVersions, fetchLatestFromRegistry } from '../src/server/services/skillsCliUpdate';
import { translator } from '../src/shared/i18n';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASES_URL = 'https://github.com/vercel-labs/skills/releases';
const t = translator(envLocale());

/** 確かめる順。速く、壊れたところがわかりやすいものから */
const CHECKS: { name: string; cmd: string[] }[] = [
  { name: 'contract', cmd: ['npm', 'run', 'test:contract'] },
  { name: 'typecheck', cmd: ['npm', 'run', 'typecheck'] },
  { name: 'test', cmd: ['npm', 'test'] },
  { name: 'lint', cmd: ['npm', 'run', 'lint'] },
  { name: 'build', cmd: ['npm', 'run', 'build'] },
];

function sh(cmd: string[]): boolean {
  console.log(`\n$ ${cmd.join(' ')}`);
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: ROOT, stdio: 'inherit' });
  return r.status === 0;
}

function pinnedVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
  };
  return pkg.dependencies.skills ?? '';
}

const install = (v: string) => sh(['npm', 'install', '--save-exact', `skills@${v}`]);

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: { to: { type: 'string' }, keep: { type: 'boolean', default: false } },
  });

  const current = pinnedVersion();
  if (!/^\d+\.\d+\.\d+$/.test(current)) {
    console.error(t('upgrade.notPinned', { value: current }));
    return 1;
  }
  let target = values.to;
  if (!target) {
    try {
      target = await fetchLatestFromRegistry();
    } catch (e) {
      console.error(
        t('upgrade.fetchFailed', { message: e instanceof Error ? e.message : String(e) }),
      );
      return 1;
    }
  }
  if (compareVersions(target, current) <= 0) {
    console.log(t('upgrade.upToDate', { current, latest: target }));
    return 0;
  }

  console.log(t('upgrade.start', { current, latest: target }));
  console.log(`  ${t('upgrade.notes')} ${RELEASES_URL}`);
  console.log(`  ${t('upgrade.diff')} npm diff --diff=skills@${current} --diff=skills@${target}`);

  if (!install(target)) {
    console.error(t('upgrade.installFailed', { latest: target }));
    install(current);
    return 1;
  }

  const failed = CHECKS.filter((c) => !sh(c.cmd)).map((c) => c.name);

  console.log('');
  if (failed.length === 0) {
    console.log(t('upgrade.ok', { current, latest: target }));
    console.log(t('upgrade.okNext'));
    return 0;
  }
  console.error(t('upgrade.failed', { latest: target, steps: failed.join(', ') }));
  if (values.keep) {
    console.error(t('upgrade.kept', { latest: target }));
  } else {
    // dist も node_modules も元の版の状態に戻す（グローバルの skillman はこれを使う）
    install(current);
    sh(['npm', 'run', 'build']);
    console.error(t('upgrade.reverted', { current }));
  }
  return 1;
}

process.exitCode = await main();
