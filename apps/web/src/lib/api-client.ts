import type { ApiErrorResponse, ApiSuccessResponse } from '@dineflow/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options?: RequestInit & {
    token?: string;
    restaurantId?: string;
    sessionToken?: string;
    idempotencyKey?: string;
  }
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type') && options?.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (options?.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  if (options?.restaurantId) {
    headers.set('X-Restaurant-Id', options.restaurantId);
  }
  if (options?.sessionToken) {
    headers.set('X-Table-Session-Token', options.sessionToken);
  }
  if (options?.idempotencyKey) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }

  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
  });

  const body = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  if (!response.ok || !body.success) {
    const errorPayload = !body.success ? body.error : undefined;
    throw new ApiClientError(
      response.status,
      errorPayload?.code ?? 'REQUEST_FAILED',
      errorPayload?.message ?? 'Request failed'
    );
  }

  return body.data;
}
