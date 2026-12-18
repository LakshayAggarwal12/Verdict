import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { usersRepository } from '../repositories/users.repository.js';
import { authController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rateLimiter.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { loginSchema, refreshSchema, registerSchema } from '../validators/auth.validator.js';

async function optionalAdminAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  const token =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : req.cookies?.verdict_access_token || null;

  if (!token) {
    return next();
  }

  try {
    const payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
    if (payload?.sub && payload?.orgId && payload?.type === 'access') {
      const user = await usersRepository.findById(payload.sub, payload.orgId);
      if (user && user.status === 'active') {
        req.auth = {
          userId: user.id,
          organizationId: user.organization_id,
          role: user.role
        };
      }
    }
  } catch {
    // Ignore invalid optional token on public register; handled as unauthenticated signup
  }
  return next();
}

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimiter,
  optionalAdminAuth,
  validate({ body: registerSchema }),
  authController.register
);
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', authRateLimiter, validate({ body: refreshSchema }), authController.refresh);
authRouter.post('/logout', optionalAdminAuth, authController.logout);
authRouter.get('/me', authenticate, authController.me);
