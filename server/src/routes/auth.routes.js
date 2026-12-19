import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import {
  authenticate,
  extractAccessToken,
  resolveAuthenticatedPrincipal
} from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rateLimiter.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { AuthenticationError } from '../utils/errors.js';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema
} from '../validators/auth.validator.js';

async function optionalAdminAuth(req, _res, next) {
  try {
    const { token, malformedAuthHeader } = extractAccessToken(req);
    if (malformedAuthHeader) {
      return next(new AuthenticationError('Invalid Authorization header format.', 'INVALID_TOKEN'));
    }
    if (!token) {
      return next();
    }

    req.auth = await resolveAuthenticatedPrincipal(token);
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalLogoutAuth(req, _res, next) {
  try {
    const { token, malformedAuthHeader } = extractAccessToken(req);
    if (!token || malformedAuthHeader) {
      return next();
    }
    req.auth = await resolveAuthenticatedPrincipal(token);
  } catch {
    // Allow logout even if the access token expired; refresh token family revocation handles invalidation
  }
  return next();
}

export const authRouter = Router();

authRouter.get('/csrf', authController.csrf);
authRouter.post(
  '/register',
  authRateLimiter,
  optionalAdminAuth,
  validate({ body: registerSchema }),
  authController.register
);
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', authRateLimiter, validate({ body: refreshSchema }), authController.refresh);
authRouter.post(
  '/logout',
  authRateLimiter,
  optionalLogoutAuth,
  validate({ body: logoutSchema }),
  authController.logout
);
authRouter.get('/me', authenticate, authController.me);
