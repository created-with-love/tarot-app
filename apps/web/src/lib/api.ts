import { langFromDocument, pick } from './i18n-core';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

const t = (uk: string, en: string) => pick(langFromDocument(), uk, en);
/** Nest's built-in English messages (as opposed to ours, which the API translates). */
const NEST_DEFAULT =
  /^(Unauthorized|Forbidden|Not Found|Bad Request|Too Many Requests|ThrottlerException.*|Internal server error|property \S+ should not exist|\S+ must .*)$/;

/** Refreshes the access token once, even if several requests hit 401 at the same time. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

async function errorMessage(res: Response) {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    const m = Array.isArray(body.message) ? body.message[0] : body.message;
    // Our own messages come translated by the API; Nest's built-in ones ("Unauthorized",
    // "property x should not exist") are replaced with friendlier generic text.
    const generic: Record<number, [string, string]> = {
      400: ['Перевірте введені дані', 'Please check what you entered'],
      401: ['Сесія завершилась, увійдіть знову', 'Your session has ended, please sign in again'],
      403: ['Недостатньо прав', 'Not allowed'],
      404: ['Не знайдено', 'Not found'],
      429: ['Забагато спроб. Зачекайте хвилинку', 'Too many attempts. Please wait a minute'],
    };
    if (m && !NEST_DEFAULT.test(m)) return m;
    if (generic[res.status]) return t(...generic[res.status]);
    if (m) return m;
  } catch {}
  if (res.status >= 500 || res.status === 404) {
    return t('Сервер не відповідає. Спробуйте ще раз за хвилину.', 'The server isn’t responding. Try again in a minute.');
  }
  return t('Щось пішло не так', 'Something went wrong');
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const req = (): Promise<Response> =>
    fetch(`/api${path}`, {
      ...rest,
      headers: { ...(json !== undefined && { 'content-type': 'application/json' }), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });

  let res = await req();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await req();
    else {
      window.location.href = '/login';
      throw new ApiError(401, t('Сесія завершилась', 'Session ended'));
    }
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
