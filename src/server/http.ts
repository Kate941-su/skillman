import { HttpError } from './errors';

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (typeof body === 'object' && body !== null) return body as Record<string, unknown>;
  } catch {
    // 下で 400
  }
  throw new HttpError(400, 'server.jsonBodyRequired');
}
