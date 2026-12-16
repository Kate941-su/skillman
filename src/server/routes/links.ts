import path from 'node:path';
import { Hono } from 'hono';
import {
  agentDir,
  canonicalDir,
  isCanonicalDir,
  readsCanonical,
  symlinkType,
} from '../config/agents';
import type { AppDeps } from '../deps';
import { HttpError } from '../errors';
import { readJson } from '../http';
import { adoptPlan, adoptSkill } from '../services/adopt';
import { getSkillSummary } from '../services/catalog';
import { setLink } from '../services/symlink';
import { parseAgentId, parseBoolean, parseScope, parseSkillId } from '../validate';

/** /api/skills/:id/links/:agentId と /api/skills/:id/adopt */
export function linksRoutes(deps: AppDeps): Hono {
  const app = new Hono();
  const extras = async () => ({ lock: await deps.loadLock(deps.env.cwd), check: deps.state.check });

  app.put('/:id/links/:agentId', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const agentId = parseAgentId(c.req.param('agentId'));
    const body = await readJson(c.req.raw);
    const scope = parseScope(body.scope);
    const enabled = parseBoolean(body.enabled, 'enabled');
    if (isCanonicalDir(deps.env, agentId, scope)) {
      throw new HttpError(
        400,
        'このエージェントのフォルダは正本そのものなので、リンクの切り替えはできません',
      );
    }
    if (enabled && readsCanonical(agentId)) {
      // 正本と自分のフォルダの両方から同じスキルが見えて重複するため
      throw new HttpError(400, 'このエージェントは正本を直接読むので、リンクは要りません');
    }
    const canonicalPath = path.join(canonicalDir(deps.env, scope), id);
    const entryPath = path.join(agentDir(deps.env, agentId, scope), id);
    await setLink(entryPath, canonicalPath, enabled, symlinkType(deps.env));
    const summary = await getSkillSummary(deps.env, scope, id, await extras());
    return c.json(summary.links.find((l) => l.agentId === agentId));
  });

  // 実行前の確認ダイアログ用
  app.get('/:id/adopt', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const scope = parseScope(c.req.query('scope'));
    const fromAgent = parseAgentId(c.req.query('fromAgent'));
    return c.json(adoptPlan(deps.env, scope, id, fromAgent));
  });

  app.post('/:id/adopt', async (c) => {
    const id = parseSkillId(c.req.param('id'));
    const body = await readJson(c.req.raw);
    const scope = parseScope(body.scope);
    const fromAgent = parseAgentId(body.fromAgent);
    const result = await adoptSkill(deps.env, scope, id, fromAgent);
    return c.json(result);
  });

  return app;
}
