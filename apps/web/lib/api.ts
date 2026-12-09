import type { ErrorResponse } from '@tacticians-arena/contracts';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ErrorResponse };

/** Calls the API through the same-origin /api/v1 proxy, with the session cookie. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const json: unknown = text ? JSON.parse(text) : null;
    if (res.ok) return { ok: true, data: json as T };
    return { ok: false, error: json as ErrorResponse };
  } catch {
    return {
      ok: false,
      error: { statusCode: 0, code: 'network', message: 'Could not reach the server. Try again.' },
    };
  }
}
