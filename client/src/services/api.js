import axios from 'axios';

const RAW_API_URL = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);
export const API_ORIGIN = RAW_API_URL.endsWith('/api/v1')
  ? RAW_API_URL.slice(0, -'/api/v1'.length)
  : RAW_API_URL;
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

const ACCESS_TOKEN_KEY = 'verdict_access_token';
const REFRESH_TOKEN_KEY = 'verdict_refresh_token';

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: ({ accessToken, refreshToken }) => {
    if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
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

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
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
      url.includes('/auth/refresh');

    if (status === 401 && !originalRequest?._retry && !isAuthRoute) {
      originalRequest._retry = true;
      const storedRefreshToken = tokenStorage.getRefreshToken();

      if (!refreshPromise) {
        refreshPromise = axios
          .post(
            `${API_BASE_URL}/auth/refresh`,
            storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
            { withCredentials: true }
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
