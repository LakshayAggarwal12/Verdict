import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { hashIp } from '../utils/crypto.js';
import {
  clearCsrfCookie,
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  setCsrfCookie
} from '../middleware/csrf.middleware.js';

function setAuthCookies(res, { accessToken, refreshToken }, csrfToken = generateCsrfToken()) {
  const baseOptions = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/'
  };

  res.cookie('verdict_access_token', accessToken, {
    ...baseOptions,
    maxAge: 15 * 60 * 1000
  });
  res.cookie('verdict_refresh_token', refreshToken, {
    ...baseOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  setCsrfCookie(res, csrfToken);
  return csrfToken;
}

function clearAuthCookies(res) {
  const baseOptions = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/'
  };
  res.clearCookie('verdict_access_token', baseOptions);
  res.clearCookie('verdict_refresh_token', baseOptions);
  clearCsrfCookie(res);
}

export const authController = {
  async csrf(req, res) {
    const existingToken = req.cookies?.[CSRF_COOKIE_NAME];
    const csrfToken =
      typeof existingToken === 'string' && existingToken.length >= 32
        ? existingToken
        : generateCsrfToken();
    setCsrfCookie(res, csrfToken);
    res.status(200).json({ data: { csrfToken } });
  },

  async register(req, res, next) {
    try {
      const result = await authService.register({
        ...req.validatedBody,
        actor: req.auth || null,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      // Only overwrite the browser session cookies on unauthenticated signup;
      // when an admin invites a user, keep the admin's current cookies intact.
      const csrfToken = req.auth
        ? req.cookies?.[CSRF_COOKIE_NAME] || null
        : setAuthCookies(res, result);
      res.status(201).json({ data: csrfToken ? { ...result, csrfToken } : result });
    } catch (err) {
      next(err);
    }
  },

  async login(req, res, next) {
    try {
      const result = await authService.login({
        ...req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      const csrfToken = setAuthCookies(res, result);
      res.status(200).json({ data: { ...result, csrfToken } });
    } catch (err) {
      next(err);
    }
  },

  async refresh(req, res, next) {
    try {
      const token = req.validatedBody?.refreshToken || req.cookies?.verdict_refresh_token;
      const result = await authService.refresh({
        refreshToken: token,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      const csrfToken = setAuthCookies(res, result);
      res.status(200).json({ data: { ...result, csrfToken } });
    } catch (err) {
      next(err);
    }
  },

  async logout(req, res, next) {
    try {
      const token = req.validatedBody?.refreshToken || req.cookies?.verdict_refresh_token;
      await authService.logout({
        refreshToken: token,
        auth: req.auth || null,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      clearAuthCookies(res);
      res.status(200).json({ data: { loggedOut: true } });
    } catch (err) {
      next(err);
    }
  },

  async me(req, res) {
    res.status(200).json({ data: req.auth });
  }
};
