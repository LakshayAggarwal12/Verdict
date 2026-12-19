import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { usersRepository } from '../repositories/users.repository.js';
import { organizationsRepository } from '../repositories/organizations.repository.js';
import { AuthenticationError, AuthorizationError } from '../utils/errors.js';

export function extractAccessToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string') {
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (!token) {
        return { token: null, malformedAuthHeader: true };
      }
      return { token, malformedAuthHeader: false };
    }
    return { token: null, malformedAuthHeader: true };
  }
  if (req.cookies?.verdict_access_token) {
    return { token: req.cookies.verdict_access_token, malformedAuthHeader: false };
  }
  return { token: null, malformedAuthHeader: false };
}

export async function resolveAuthenticatedPrincipal(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AuthenticationError('Authentication token has expired.', 'TOKEN_EXPIRED');
    }
    throw new AuthenticationError('Invalid authentication token.', 'INVALID_TOKEN');
  }

  if (!payload?.sub || !payload?.orgId || payload?.type !== 'access' || typeof payload?.tv !== 'number') {
    throw new AuthenticationError('Invalid token claims.', 'INVALID_TOKEN');
  }

  const user = await usersRepository.findById(payload.sub, payload.orgId);
  if (!user) {
    throw new AuthenticationError('Authenticated principal not found.');
  }
  if (user.status !== 'active') {
    throw new AuthorizationError('User account is disabled.');
  }
  if (payload.tv !== user.token_version) {
    throw new AuthenticationError('Session has been revoked. Please log in again.', 'TOKEN_REVOKED');
  }

  const org = await organizationsRepository.findById(user.organization_id);
  if (!org || org.status !== 'active') {
    throw new AuthorizationError('Organization is not active.');
  }

  return {
    userId: user.id,
    organizationId: user.organization_id,
    role: user.role,
    email: user.email,
    name: user.name,
    tokenVersion: user.token_version,
    organizationSlug: org.slug,
    organizationName: org.name,
    organizationSettings: org.settings || {}
  };
}

export async function authenticate(req, _res, next) {
  try {
    const { token, malformedAuthHeader } = extractAccessToken(req);
    if (malformedAuthHeader) {
      return next(new AuthenticationError('Invalid Authorization header format.', 'INVALID_TOKEN'));
    }
    if (!token) {
      return next(new AuthenticationError('Authentication token is missing.'));
    }

    req.auth = await resolveAuthenticatedPrincipal(token);
    return next();
  } catch (err) {
    return next(err);
  }
}
