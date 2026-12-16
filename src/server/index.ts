import fs from 'node:fs';
import path from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import type { ContextInfo } from '../shared/types';
import { agentConfigs, backupDir, canonicalDir } from './config/agents';
import type { AppDeps } from './deps';
import { HttpError } from './errors';
import { linksRoutes } from './routes/links';
import { skillsRoutes } from './routes/skills';
import { security } from './security';

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  app.use('*', security(deps.token));

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    console.error('[skills-ui]', err);
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
  });

  app.get('/api/context', (c) => {
    const { env } = deps;
    const info: ContextInfo = {
      cwd: env.cwd,
      home: env.home,
      canonical: { global: canonicalDir(env, 'global'), project: canonicalDir(env, 'project') },
      agents: agentConfigs(env),
      skillsCliVersion: deps.skillsCliVersion,
      backupDir: backupDir(env),
    };
    return c.json(info);
  });

  app.route('/api/skills', linksRoutes(deps));
  app.route('/api/skills', skillsRoutes(deps));
  app.all('/api/*', (c) => c.json({ error: 'not found' }, 404));

  if (deps.webRoot) {
    const root = deps.webRoot;
    app.use('/*', serveStatic({ root }));
    // SPA: 見つからないパスは index.html を返す
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    app.get('*', (c) => c.html(indexHtml));
  }

  return app;
}
