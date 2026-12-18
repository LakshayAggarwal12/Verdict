import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { usersRepository } from '../repositories/users.repository.js';
import { organizationsRepository } from '../repositories/organizations.repository.js';
import { AuthenticationError, AuthorizationError } from '../utils/errors.js';

function extractAccessToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.verdict_access_token) {
    return req.cookies.verdict_access_token;
  }
  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(new AuthenticationError('Authentication token is missing.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return next(new AuthenticationError('Authentication token has expired.', 'TOKEN_EXPIRED'));
      }
      return next(new AuthenticationError('Invalid authentication token.', 'INVALID_TOKEN'));
    }

    if (!payload?.sub || !payload?.orgId || payload?.type !== 'access') {
      return next(new AuthenticationError('Invalid token claims.', 'INVALID_TOKEN'));
    }

    const user = await usersRepository.findById(payload.sub, payload.orgId);
    if (!user) {
      return next(new AuthenticationError('Authenticated principal not found.'));
    }
    if (user.status !== 'active') {
      return next(new AuthorizationError('User account is disabled.'));
    }

    const org = await organizationsRepository.findById(user.organization_id);
    if (!org || org.status !== 'active') {
      return next(new AuthorizationError('Organization is not active.'));
    }

    req.auth = {
      userId: user.id,
      organizationId: user.organization_id,
      role: user.role,
      email: user.email,
      name: user.name,
      organizationSlug: org.slug,
      organizationName: org.name,
      organizationSettings: org.settings || {}
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
