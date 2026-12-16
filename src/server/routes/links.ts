import path from 'node:path';
import { Hono } from 'hono';
import {
  agentDir,
  canonicalDir,
  isCanonicalDir,
  readsCanonical,
  symlinkType,
} from '../config/agents';
import type { AppDeps, AppVars } from '../deps';
import { HttpError } from '../errors';
import { catalogExtras } from './extras';
import { readJson } from '../http';
import { adoptPlan, adoptSkill } from '../services/adopt';
import { getSkillSummary } from '../services/catalog';
import { setLink } from '../services/symlink';
import { parseAgentId, parseBoolean, parseScopeFor, parseSkillId } from '../validate';

/** /api/skills/:id/links/:agentId と /api/skills/:id/adopt */
export function linksRoutes(deps: AppDeps): Hono<AppVars> {
  const app = new Hono<AppVars>();

  app.put('/:id/links/:agentId', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const agentId = parseAgentId(c.req.param('agentId'));
    const body = await readJson(c.req.raw);
    const scope = parseScopeFor(body.scope, c.get('project'));
    const enabled = parseBoolean(body.enabled, 'enabled');
    if (isCanonicalDir(c.get('env'), agentId, scope)) {
      throw new HttpError(400, 'server.link.agentDirIsCanonical');
    }
    if (enabled && readsCanonical(agentId)) {
      // 正本と自分のフォルダの両方から同じスキルが見えて重複するため
      throw new HttpError(400, 'server.link.readsCanonical');
    }
    const canonicalPath = path.join(canonicalDir(c.get('env'), scope), id);
    const entryPath = path.join(agentDir(c.get('env'), agentId, scope), id);
    await setLink(entryPath, canonicalPath, enabled, symlinkType(c.get('env')));
    const summary = await getSkillSummary(c.get('env'), scope, id, await catalogExtras(deps, c));
    return c.json(summary.links.find((l) => l.agentId === agentId));
  });

  // 実行前の確認ダイアログ用
  app.get('/:id/adopt', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const fromAgent = parseAgentId(c.req.query('fromAgent'));
    return c.json(adoptPlan(c.get('env'), scope, id, fromAgent));
  });

  app.post('/:id/adopt', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const body = await readJson(c.req.raw);
    const scope = parseScopeFor(body.scope, c.get('project'));
    const fromAgent = parseAgentId(body.fromAgent);
    const result = await adoptSkill(c.get('env'), scope, id, fromAgent);
    return c.json(result);
  });

  return app;
}
