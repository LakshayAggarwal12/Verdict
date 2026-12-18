import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { hashIp } from '../utils/crypto.js';

function setAuthCookies(res, { accessToken, refreshToken }) {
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
}

export const authController = {
  async register(req, res, next) {
    try {
      const result = await authService.register({
        ...req.validatedBody,
        actor: req.auth || null,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      setAuthCookies(res, result);
      res.status(201).json({ data: result });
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
      setAuthCookies(res, result);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async refresh(req, res, next) {
    try {
      const token = req.validatedBody?.refreshToken || req.cookies?.verdict_refresh_token;
      const result = await authService.refresh({ refreshToken: token });
      setAuthCookies(res, result);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async logout(req, res, next) {
    try {
      const token = req.body?.refreshToken || req.cookies?.verdict_refresh_token;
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
