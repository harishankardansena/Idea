import { ApiResponse, AuthTokensDto } from '@chs/shared';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

const ACCESS_TOKEN_KEY = 'chs_admin_access_token';
const REFRESH_TOKEN_KEY = 'chs_admin_refresh_token';
const USER_STORAGE_KEY = 'chs_admin_user';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 500, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  getUser<T>(): T | null {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setUser<T>(user: T): void {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  },
  clear(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};

type AuthExpiredListener = () => void;
let authExpiredListener: AuthExpiredListener | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAuthExpiredListener(listener: AuthExpiredListener | null): void {
  authExpiredListener = listener;
}

async function performRefresh(): Promise<string | null> {
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as ApiResponse<Partial<AuthTokensDto>>;
    const accessToken = json.data?.accessToken;
    const nextRefreshToken = json.data?.refreshToken ?? refreshToken;

    if (!accessToken) {
      return null;
    }

    tokenStorage.setTokens(accessToken, nextRefreshToken);
    if (json.data?.user) {
      tokenStorage.setUser(json.data.user);
    }
    return accessToken;
  } catch {
    return null;
  }
}

async function refreshAccessTokenOnce(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  _retried?: boolean;
}

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined | null>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions & { query?: Record<string, string | number | boolean | undefined | null> } = {}
): Promise<T> {
  const { skipAuth = false, _retried = false, query, headers: customHeaders, body, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (body && !(body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = tokenStorage.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...rest,
      headers,
      body,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? `Network error: ${err.message}` : 'Unable to reach API server.',
      0,
      'NETWORK_ERROR'
    );
  }

  if (response.status === 401 && !skipAuth && !_retried) {
    const newAccessToken = await refreshAccessTokenOnce();
    if (newAccessToken) {
      return apiRequest<T>(path, {
        ...options,
        _retried: true,
      });
    }

    tokenStorage.clear();
    authExpiredListener?.();
    throw new ApiError('Session expired. Please sign in again.', 401, 'SESSION_EXPIRED');
  }

  let payload: ApiResponse<T> | Record<string, unknown> | null = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = (await response.json()) as ApiResponse<T>;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const apiErr = (payload as ApiResponse<T> | null)?.error;
    const message =
      apiErr?.message ||
      (payload as ApiResponse<T> | null)?.message ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, apiErr?.code || 'HTTP_ERROR', apiErr?.details);
  }

  if (payload && typeof payload === 'object' && 'success' in payload) {
    const envelope = payload as ApiResponse<T>;
    if (!envelope.success) {
      throw new ApiError(
        envelope.error?.message || envelope.message || 'API request failed',
        response.status,
        envelope.error?.code || 'API_ERROR',
        envelope.error?.details
      );
    }
    return envelope.data as T;
  }

  return payload as T;
}

export const api = {
  get<T>(
    path: string,
    query?: Record<string, string | number | boolean | undefined | null>,
    options?: RequestOptions
  ): Promise<T> {
    return apiRequest<T>(path, { ...options, method: 'GET', query });
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return apiRequest<T>(path, {
      ...options,
      method: 'POST',
      body: body !== undefined ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
  },
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return apiRequest<T>(path, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return apiRequest<T>(path, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },
  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return apiRequest<T>(path, { ...options, method: 'DELETE' });
  },
};
