import { timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import { translate, type Locale } from '../shared/i18n';
import { requestLocale } from './i18n';

export const TOKEN_HEADER = 'x-skillman-token';

const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

function hostnameOf(host: string): string {
  // "[::1]:3456" / "127.0.0.1:3456" / "localhost"
  return host.replace(/:\d+$/, '').toLowerCase();
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function isLocalOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return u.protocol === 'http:' && LOCAL_HOSTNAMES.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * - Host がローカル以外なら拒否（DNS リバインディング対策）
 * - Origin があり、ローカル以外なら拒否（他のサイトからのリクエスト対策）
 * - /api は起動ごとのトークンが無ければ拒否
 */
export function security(token: string, fallbackLocale: Locale): MiddlewareHandler {
  return async (c, next) => {
    const locale = () => requestLocale(c, fallbackLocale);
    const host = c.req.header('host');
    if (!host || !LOCAL_HOSTNAMES.has(hostnameOf(host))) {
      return c.json({ error: translate(locale(), 'server.hostNotAllowed') }, 403);
    }
    const origin = c.req.header('origin');
    if (origin && !isLocalOrigin(origin)) {
      return c.json({ error: translate(locale(), 'server.originNotAllowed') }, 403);
    }
    if (c.req.path.startsWith('/api/')) {
      const given = c.req.header(TOKEN_HEADER) ?? '';
      if (!safeEqual(given, token)) {
        return c.json({ error: translate(locale(), 'server.badToken') }, 401);
      }
    }
    await next();
  };
}
