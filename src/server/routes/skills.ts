import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { CliEvent, Scope } from '../../shared/types';
import { CANONICAL_AGENT } from '../config/agents';
import type { AppDeps, AppVars } from '../deps';
import { HttpError } from '../errors';
import { catalogExtras, checkKey } from './extras';
import { readJson } from '../http';
import { getSkillDetail, getSkillSummary, listSkillSummaries } from '../services/catalog';
import {
  buildAddArgs,
  buildCheckArgs,
  buildRemoveArgs,
  buildUpdateArgs,
  isCheckOk,
  parseCheckOutput,
  release,
  tryAcquire,
} from '../services/cliRunner';
import { readSkillFile } from '../services/reader';
import {
  parseAgentId,
  parseRepo,
  parseScopeFor,
  parseSkillId,
  parseSkillSelector,
} from '../validate';

export function skillsRoutes(deps: AppDeps): Hono<AppVars> {
  const app = new Hono<AppVars>();

  app.get('/', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    return c.json(await listSkillSummaries(c.get('env'), scope, await catalogExtras(deps, c)));
  });

  // SSE: skills add
  app.post('/add', async (c) => {
    const body = await readJson(c.req.raw);
    const scope = parseScopeFor(body.scope, c.get('project'));
    const repo = parseRepo(body.repo);
    if (!Array.isArray(body.agents)) throw new HttpError(400, 'server.agentsMustBeArray');
    // 正本には必ず入れる（Codex を渡すと正本に入る）。選んだエージェントにはリンクを張る
    const agents = [...new Set([...body.agents.map(parseAgentId), CANONICAL_AGENT])];
    const skillNames = Array.isArray(body.skillNames)
      ? body.skillNames.map(parseSkillSelector)
      : undefined;
    return runCli(c, deps, buildAddArgs({ repo, scope, agents, skillNames }), false);
  });

  // SSE: skills check / update
  app.post('/update', async (c) => {
    const body = await readJson(c.req.raw);
    const scope: Scope = parseScopeFor(body.scope, c.get('project'));
    const checkOnly = body.checkOnly === true;
    return runCli(c, deps, checkOnly ? buildCheckArgs() : buildUpdateArgs(scope), checkOnly);
  });

  app.get('/:id', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const id = parseSkillId(c.req.param('id'));
    return c.json(await getSkillDetail(c.get('env'), scope, id, await catalogExtras(deps, c)));
  });

  app.get('/:id/file', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const id = parseSkillId(c.req.param('id'));
    const summary = await getSkillSummary(c.get('env'), scope, id, await catalogExtras(deps, c));
    if (!summary.rootPath) throw new HttpError(404, 'server.skillFolderUnreadable');
    return c.json(await readSkillFile(summary.rootPath, c.req.query('path') ?? ''));
  });

  app.delete('/:id', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const id = parseSkillId(c.req.param('id'));
    const summary = await getSkillSummary(c.get('env'), scope, id, await catalogExtras(deps, c));
    if (!summary.managedByCli) {
      throw new HttpError(409, 'server.notInstalledByCli');
    }
    if (!tryAcquire()) throw new HttpError(409, 'server.busy');
    try {
      const lines: string[] = [];
      const code = await deps.runSkills(buildRemoveArgs(id, scope), {
        cwd: c.get('env').cwd,
        onLine: (_s, l) => lines.push(l),
      });
      return c.json({ success: code === 0, code, log: lines });
    } finally {
      release();
    }
  });

  return app;
}

function runCli(c: Context<AppVars>, deps: AppDeps, args: string[], checkOnly: boolean) {
  if (!tryAcquire()) throw new HttpError(409, 'server.busy');
  const controller = new AbortController();
  return streamSSE(c, async (stream) => {
    stream.onAbort(() => controller.abort());
    let chain = Promise.resolve();
    const send = (ev: CliEvent) => {
      chain = chain.then(() => stream.writeSSE({ event: ev.type, data: JSON.stringify(ev) }));
      return chain;
    };
    const lines: string[] = [];
    try {
      void send({ type: 'log', stream: 'info', line: `$ skills ${args.join(' ')}` });
      const code = await deps.runSkills(args, {
        cwd: c.get('env').cwd,
        signal: controller.signal,
        onLine: (s, line) => {
          lines.push(line);
          void send({ type: 'log', stream: s, line });
        },
      });
      if (checkOnly) {
        const check = parseCheckOutput(lines);
        deps.state.checks = { ...deps.state.checks, [checkKey(c)]: check };
        await send({ type: 'done', code, ok: isCheckOk(code, lines), check });
      } else {
        await send({ type: 'done', code, ok: code === 0 });
      }
    } catch (e) {
      await send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      release();
    }
  });
}
