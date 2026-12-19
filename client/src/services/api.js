import axios from 'axios';

const RAW_API_URL = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);
export const API_ORIGIN = RAW_API_URL.endsWith('/api/v1')
  ? RAW_API_URL.slice(0, -'/api/v1'.length)
  : RAW_API_URL;
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

const LEGACY_ACCESS_TOKEN_KEY = 'verdict_access_token';
const LEGACY_REFRESH_TOKEN_KEY = 'verdict_refresh_token';
const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

let inMemoryAccessToken = null;
let inMemoryCsrfToken = null;

function clearLegacyBrowserTokens() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

clearLegacyBrowserTokens();

export const tokenStorage = {
  getAccessToken: () => inMemoryAccessToken,
  getRefreshToken: () => null,
  getCsrfToken: () => inMemoryCsrfToken || readCookie('verdict_csrf_token'),
  setTokens: ({ accessToken, csrfToken } = {}) => {
    if (accessToken) inMemoryAccessToken = accessToken;
    if (csrfToken) inMemoryCsrfToken = csrfToken;
    clearLegacyBrowserTokens();
  },
  clear: () => {
    inMemoryAccessToken = null;
    inMemoryCsrfToken = null;
    clearLegacyBrowserTokens();
  }
};

export function normalizeApiError(error) {
  if (!error) {
    return { status: 0, code: 'UNKNOWN_ERROR', message: 'An unknown error occurred.', details: [] };
  }
  if (!error.response) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the VERDICT API server. Check your network connection or server status.',
      details: []
    };
  }
  const { status, data } = error.response;
  const errPayload = data?.error;
  const defaultMessages = {
    400: 'Invalid request payload.',
    401: 'Your session is invalid or has expired. Please sign in again.',
    403: 'You do not have permission to perform this action.',
    404: 'The requested resource was not found.',
    409: 'A state conflict occurred.',
    422: 'The request could not be processed due to domain validation rules.',
    429: 'Too many requests. Please wait a moment and try again.',
    500: 'An internal server error occurred.'
  };
  return {
    status,
    code: errPayload?.code || `HTTP_${status}`,
    message: errPayload?.message || defaultMessages[status] || 'Request failed.',
    details: Array.isArray(errPayload?.details) ? errPayload.details : [],
    requestId: errPayload?.requestId || null
  };
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

let onSessionExpiredCallback = null;
export function setOnSessionExpired(cb) {
  onSessionExpiredCallback = cb;
}

let csrfPromise = null;
export async function ensureCsrfToken() {
  const existing = tokenStorage.getCsrfToken();
  if (existing) return existing;
  if (!csrfPromise) {
    csrfPromise = axios
      .get(`${API_BASE_URL}/auth/csrf`, { withCredentials: true })
      .then((res) => {
        const token = res.data?.data?.csrfToken || null;
        if (token) {
          tokenStorage.setTokens({ csrfToken: token });
        }
        return token;
      })
      .catch(() => null)
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

api.interceptors.request.use(async (config) => {
  const token = tokenStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const method = String(config.method || 'get').toLowerCase();
  if (STATE_CHANGING_METHODS.has(method)) {
    const csrfToken = tokenStorage.getCsrfToken() || (await ensureCsrfToken());
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (status === 401 && !originalRequest?._retry && !isAuthRoute) {
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = ensureCsrfToken()
          .then((csrfToken) =>
            axios.post(
              `${API_BASE_URL}/auth/refresh`,
              {},
              {
                withCredentials: true,
                headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {}
              }
            )
          )
          .then((res) => {
            const tokens = res.data?.data;
            if (!tokens?.accessToken) {
              throw new Error('Refresh did not return an accessToken');
            }
            tokenStorage.setTokens(tokens);
            return tokens.accessToken;
          })
          .catch((refreshErr) => {
            tokenStorage.clear();
            onSessionExpiredCallback?.();
            throw refreshErr;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      try {
        const newToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        return Promise.reject(normalizeApiError(refreshErr));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
