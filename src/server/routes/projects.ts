import { Hono } from 'hono';
import type { ProjectsInfo } from '../../shared/types';
import type { AppDeps, AppVars } from '../deps';
import { HttpError } from '../errors';
import { readJson } from '../http';
import {
  addRecent,
  existing,
  listDirs,
  loadRecent,
  removeRecent,
  resolveProject,
} from '../services/projects';

/** /api/projects: Project を選ぶための一覧（最近選んだもの・フォルダ） */
export function projectsRoutes(deps: AppDeps): Hono<AppVars> {
  const app = new Hono<AppVars>();
  const { home } = deps.env;

  app.get('/', async (c) => {
    const info: ProjectsInfo = {
      recent: await existing(await loadRecent(home)),
      launch: deps.launchProject ?? null,
    };
    return c.json(info);
  });

  // 選んだ Project を確かめて、最近の一覧の先頭に足す
  app.post('/', async (c) => {
    const body = await readJson(c.req.raw);
    if (typeof body.path !== 'string') throw new HttpError(400, 'server.project.pathRequired');
    const project = await resolveProject(home, body.path);
    return c.json({ project, recent: await addRecent(home, project) });
  });

  app.delete('/', async (c) => {
    const body = await readJson(c.req.raw);
    if (typeof body.path !== 'string') throw new HttpError(400, 'server.project.pathRequired');
    return c.json({ recent: await removeRecent(home, body.path) });
  });

  app.get('/dirs', async (c) => c.json(await listDirs(home, c.req.query('path'))));

  return app;
}
