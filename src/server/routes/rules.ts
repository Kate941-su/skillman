import { Hono } from 'hono';
import type { AppDeps } from '../deps';
import { readJson } from '../http';
import {
  adoptRule,
  getRuleDetail,
  getRuleSummary,
  listRuleSummaries,
  ruleAdoptPlan,
  setRuleTarget,
  syncRuleExports,
} from '../services/rules';
import { parseAgentId, parseBoolean, parseRuleId, parseScope } from '../validate';

/** /api/rules */
export function rulesRoutes(deps: AppDeps): Hono {
  const app = new Hono();
  const { env } = deps;

  app.get('/', async (c) => {
    const scope = parseScope(c.req.query('scope'));
    return c.json(await listRuleSummaries(env, scope));
  });

  // 古くなった書き出しを作り直す
  app.post('/sync', async (c) => {
    const body = await readJson(c.req.raw);
    return c.json(await syncRuleExports(env, parseScope(body.scope)));
  });

  app.get('/:id', async (c) => {
    const scope = parseScope(c.req.query('scope'));
    const id = parseRuleId(c.req.param('id'));
    return c.json(await getRuleDetail(env, scope, id));
  });

  app.put('/:id/targets/:agentId', async (c) => {
    const id = parseRuleId(c.req.param('id'));
    const agentId = parseAgentId(c.req.param('agentId'));
    const body = await readJson(c.req.raw);
    const scope = parseScope(body.scope);
    await setRuleTarget(env, scope, id, agentId, parseBoolean(body.enabled, 'enabled'));
    const summary = await getRuleSummary(env, scope, id).catch(() => null);
    return c.json(summary?.targets.find((t) => t.agentId === agentId) ?? null);
  });

  // 実行前の確認ダイアログ用
  app.get('/:id/adopt', (c) => {
    const id = parseRuleId(c.req.param('id'));
    const scope = parseScope(c.req.query('scope'));
    const fromAgent = parseAgentId(c.req.query('fromAgent'));
    return c.json(ruleAdoptPlan(env, scope, id, fromAgent));
  });

  app.post('/:id/adopt', async (c) => {
    const id = parseRuleId(c.req.param('id'));
    const body = await readJson(c.req.raw);
    const scope = parseScope(body.scope);
    return c.json(await adoptRule(env, scope, id, parseAgentId(body.fromAgent)));
  });

  return app;
}
