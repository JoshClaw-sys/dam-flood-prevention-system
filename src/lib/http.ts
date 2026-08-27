import type { ApiResult } from './damwatch/types';

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'Content-Type',
  'cache-control': 'no-store',
};

export function jsonResponse<T>(body: ApiResult<T> | Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8' },
  });
}

export function optionsResponse(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export function ok<T>(result: T, status = 200): Response {
  return jsonResponse({ ok: true, result }, status);
}

export function fail(code: string, message: string, status: number): Response {
  return jsonResponse({ ok: false, error: { code, message } }, status);
}

export class HttpInputError extends Error {
  readonly code = 'INVALID_JSON';

  constructor(message: string) {
    super(message);
    this.name = 'HttpInputError';
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object required');
    return value as Record<string, unknown>;
  } catch {
    throw new HttpInputError('Request body must be a JSON object.');
  }
}

export function numberParam(value: string | null, fallback: number): number {
  if (value === null || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function routeErrorResponse(error: unknown): Response {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : 'INTERNAL_ERROR';
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  const status = code === 'DAM_NOT_FOUND' ? 404 : code === 'VALIDATION_ERROR' ? 422 : 500;
  return fail(code, message, status);
}

export { CORS_HEADERS };

export const __openApi = true;

export function isOpenApiResponse(response: Response): boolean {
  return response.headers.get('access-control-allow-origin') === '*';
}

export function withJsonHeaders(headers: HeadersInit = {}): Headers {
  const result = new Headers(CORS_HEADERS);
  new Headers(headers).forEach((value, key) => result.set(key, value));
  return result;
}
