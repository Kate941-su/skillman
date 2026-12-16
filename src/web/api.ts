import { DEFAULT_LOCALE, LOCALE_HEADER, type Locale } from '../shared/i18n';
import { PROJECT_HEADER, type CliEvent } from '../shared/types';

const TOKEN_KEY = 'skillman-token';

/** 起動時の URL の ?token= を sessionStorage に移し、URL からは消す */
function initToken(): string {
  const url = new URL(window.location.href);
  const t = url.searchParams.get('token');
  if (t) {
    sessionStorage.setItem(TOKEN_KEY, t);
    url.searchParams.delete('token');
    window.history.replaceState(null, '', url.toString());
  }
  return sessionStorage.getItem(TOKEN_KEY) ?? '';
}

const token = initToken();
let locale: Locale = DEFAULT_LOCALE;
let project: string | null = null;

/** サーバーのエラーメッセージの言語（I18nProvider が決める） */
export function setApiLocale(l: Locale): void {
  locale = l;
}

/** 選んでいる Project（App が決める）。リクエストごとにサーバーへ送る */
export function setApiProject(p: string | null): void {
  project = p;
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function errorOf(res: Response): Promise<ApiRequestError> {
  let message = `${res.status} ${res.statusText}`;
  try {
    const body = (await res.json()) as { error?: string };
    if (body.error) message = body.error;
  } catch {
    // JSON でなければステータスだけ
  }
  return new ApiRequestError(res.status, message);
}

function headers(): HeadersInit {
  return {
    'x-skillman-token': token,
    [LOCALE_HEADER]: locale,
    'content-type': 'application/json',
    // ヘッダーには ASCII しか書けないので、日本語などを含むパスはエンコードして送る
    ...(project ? { [PROJECT_HEADER]: encodeURIComponent(project) } : {}),
  };
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: headers() });
  if (!res.ok) throw await errorOf(res);
  return (await res.json()) as T;
}

export function qs(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

/** SSE（POST）で CLI のログを受け取る */
export async function streamCli(
  path: string,
  body: unknown,
  onEvent: (ev: CliEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw await errorOf(res);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const frames = buf.split(/\r?\n\r?\n/);
    buf = frames.pop() ?? '';
    for (const frame of frames) {
      const data = frame
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).replace(/^ /, ''))
        .join('\n');
      if (data) onEvent(JSON.parse(data) as CliEvent);
    }
  }
}
