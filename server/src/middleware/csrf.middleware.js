import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AuthorizationError } from '../utils/errors.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_COOKIE_NAME = 'verdict_csrf_token';

export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function setCsrfCookie(res, token) {
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export function clearCsrfCookie(res) {
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/'
  });
}

function timingSafeMatches(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Enforces double-submit CSRF protection on state-changing requests that rely on
 * browser cookies (either when no Authorization Bearer token is present and auth cookies
 * are attached, or when an endpoint like /auth/refresh reads the httpOnly refresh cookie).
 */
export function requireCsrfProtection(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const authHeader = req.headers.authorization;
  const hasBearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && authHeader.slice(7).trim().length > 0;
  const hasAccessCookie = Boolean(req.cookies?.verdict_access_token);
  const hasRefreshCookie = Boolean(req.cookies?.verdict_refresh_token);

  // Explicit API clients using Bearer tokens on non-refresh/logout routes (without refresh cookie)
  // or explicit body-based refresh/logout without cookies are not vulnerable to ambient cookie CSRF.
  const isAuthRefreshOrLogout =
    req.path === '/auth/refresh' ||
    req.path === '/auth/logout' ||
    (req.baseUrl === '/api/v1/auth' && (req.path === '/refresh' || req.path === '/logout'));
  const bodyHasRefreshToken = Boolean(req.body && typeof req.body.refreshToken === 'string' && req.body.refreshToken.length > 0);

  const usesAccessCookie = !hasBearer && hasAccessCookie;
  const usesRefreshCookie = isAuthRefreshOrLogout && !bodyHasRefreshToken && hasRefreshCookie;

  if (!usesAccessCookie && !usesRefreshCookie) {
    return next();
  }

  const origin = req.headers.origin;
  if (origin && !env.allowedOrigins.includes(origin)) {
    return next(new AuthorizationError('Cross-origin request denied by CSRF policy.'));
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];

  if (!timingSafeMatches(cookieToken, typeof headerToken === 'string' ? headerToken.trim() : '')) {
    return next(new AuthorizationError('Invalid or missing CSRF token.'));
  }

  return next();
}
