/** One invalid field, as sent with a VALIDATION_ERROR. */
export interface FieldError {
  path: string;
  message: string;
}

/**
 * Every failed request. `code` is what to branch on; `message` is written for
 * people. `status` is 0 when the server was never reached.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type Query = Record<string, string | number | undefined>;

export interface ApiClient {
  get<T>(path: string, query?: Query): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
  delete(path: string): Promise<void>;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Read on every request, so the client never holds a stale token. */
  getToken: () => string | null;
  /** Called when the server no longer accepts the current session. */
  onUnauthorized: () => void;
}

/** A 401 from these means "wrong credentials", not "your session ended". */
const CREDENTIAL_PATHS = new Set(['/api/auth/login', '/api/auth/register']);

function buildUrl(baseUrl: string, path: string, query: Query = {}): string {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}${path}`);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: FieldError[] };
}

async function toApiError(response: Response): Promise<ApiError> {
  // A proxy or a crash can answer with HTML, so the body may not parse.
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  return new ApiError(
    response.status,
    body?.error?.code ?? 'UNKNOWN_ERROR',
    body?.error?.message ?? 'Something went wrong. Please try again.',
    body?.error?.details,
  );
}

/** A small wrapper around fetch that knows the API's conventions. */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const { baseUrl, getToken, onUnauthorized } = options;

  async function request<T>(method: string, path: string, query?: Query, body?: unknown) {
    const token = getToken();
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    let response: Response;
    try {
      response = await fetch(buildUrl(baseUrl, path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        'Could not reach the server. Check your connection and try again.',
      );
    }

    if (!response.ok) {
      // Only the session that sent the request can be ended by its answer.
      if (response.status === 401 && !CREDENTIAL_PATHS.has(path) && getToken() === token) {
        onUnauthorized();
      }
      throw await toApiError(response);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  return {
    get: <T>(path: string, query?: Query) => request<T>('GET', path, query),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, undefined, body),
    put: <T>(path: string, body: unknown) => request<T>('PUT', path, undefined, body),
    delete: (path: string) => request<void>('DELETE', path),
  };
}
