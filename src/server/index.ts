import fs from 'node:fs';
import path from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { PROJECT_HEADER, type ContextInfo } from '../shared/types';
import { agentConfigs, backupDir, canonicalDir } from './config/agents';
import type { AppDeps, AppVars } from './deps';
import { HttpError } from './errors';
import { requestLocale } from './i18n';
import { ruleTargetConfigs, rulesCanonicalDir } from './config/rules';
import { linksRoutes } from './routes/links';
import { projectsRoutes } from './routes/projects';
import { rulesRoutes } from './routes/rules';
import { skillsRoutes } from './routes/skills';
import { security } from './security';
import { resolveProject } from './services/projects';

export function createApp(deps: AppDeps): Hono<AppVars> {
  const app = new Hono<AppVars>();
  app.use('*', security(deps.token, deps.env.locale));

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.localized(requestLocale(c, deps.env.locale)) }, err.status);
    }
    console.error('[skillman]', err);
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
  });

  // Project は画面がリクエストごとに送る（タブごとに別の Project を開けるように）
  app.use('/api/*', async (c, next) => {
    const raw = c.req.header(PROJECT_HEADER);
    let project: string | null = null;
    if (raw) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(raw);
      } catch {
        throw new HttpError(400, 'server.project.notAbsolute', { path: raw });
      }
      project = await resolveProject(deps.env.home, decoded);
    }
    c.set('project', project);
    // Project が無いときの cwd はホーム（skills CLI を動かす場所。Project スコープは parseScopeFor で拒む）
    c.set('env', { ...deps.env, cwd: project ?? deps.env.home });
    await next();
  });

  app.get('/api/context', (c) => {
    const env = c.get('env');
    const info: ContextInfo = {
      project: c.get('project'),
      home: env.home,
      canonical: { global: canonicalDir(env, 'global'), project: canonicalDir(env, 'project') },
      agents: agentConfigs(env),
      skillsCliVersion: deps.skillsCliVersion,
      backupDir: backupDir(env),
      rules: {
        canonical: {
          global: rulesCanonicalDir(env, 'global'),
          project: rulesCanonicalDir(env, 'project'),
        },
        targets: ruleTargetConfigs(env),
      },
    };
    return c.json(info);
  });

  app.route('/api/projects', projectsRoutes(deps));
  app.route('/api/skills', linksRoutes(deps));
  app.route('/api/skills', skillsRoutes(deps));
  app.route('/api/rules', rulesRoutes());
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
