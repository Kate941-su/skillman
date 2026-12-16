import { Hono } from 'hono';
import type { AppVars } from '../deps';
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
import { parseAgentId, parseBoolean, parseRuleId, parseScopeFor } from '../validate';

/** /api/rules */
export function rulesRoutes(): Hono<AppVars> {
  const app = new Hono<AppVars>();

  app.get('/', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    return c.json(await listRuleSummaries(c.get('env'), scope));
  });

  // 古くなった書き出しを作り直す
  app.post('/sync', async (c) => {
    const body = await readJson(c.req.raw);
    return c.json(await syncRuleExports(c.get('env'), parseScopeFor(body.scope, c.get('project'))));
  });

  app.get('/:id', async (c) => {
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const id = parseRuleId(c.req.param('id'));
    return c.json(await getRuleDetail(c.get('env'), scope, id));
  });

  app.put('/:id/targets/:agentId', async (c) => {
    const id = parseRuleId(c.req.param('id'));
    const agentId = parseAgentId(c.req.param('agentId'));
    const body = await readJson(c.req.raw);
    const scope = parseScopeFor(body.scope, c.get('project'));
    await setRuleTarget(c.get('env'), scope, id, agentId, parseBoolean(body.enabled, 'enabled'));
    const summary = await getRuleSummary(c.get('env'), scope, id).catch(() => null);
    return c.json(summary?.targets.find((t) => t.agentId === agentId) ?? null);
  });

  // 実行前の確認ダイアログ用
  app.get('/:id/adopt', (c) => {
    const id = parseRuleId(c.req.param('id'));
    const scope = parseScopeFor(c.req.query('scope'), c.get('project'));
    const fromAgent = parseAgentId(c.req.query('fromAgent'));
    return c.json(ruleAdoptPlan(c.get('env'), scope, id, fromAgent));
  });

  app.post('/:id/adopt', async (c) => {
    const id = parseRuleId(c.req.param('id'));
    const body = await readJson(c.req.raw);
    const scope = parseScopeFor(body.scope, c.get('project'));
    return c.json(await adoptRule(c.get('env'), scope, id, parseAgentId(body.fromAgent)));
  });

  return app;
}
