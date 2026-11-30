export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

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
    if (m) return m;
  } catch {}
  if (res.status >= 500 || res.status === 404) return 'Сервер не відповідає. Спробуйте ще раз за хвилину.';
  return 'Щось пішло не так';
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
      throw new ApiError(401, 'Сесія завершилась');
    }
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
