import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { withTransaction } from '../config/database.js';
import { organizationsRepository } from '../repositories/organizations.repository.js';
import { usersRepository } from '../repositories/users.repository.js';
import { refreshTokensRepository } from '../repositories/refreshTokens.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { sha256 } from '../utils/crypto.js';
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  ValidationError
} from '../utils/errors.js';

const BCRYPT_ROUNDS = 12;

function parseDurationMs(expr) {
  const match = String(expr).match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const n = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return n * multipliers[unit];
}

function issueAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      orgId: user.organization_id,
      role: user.role,
      tv: user.token_version ?? 1,
      type: 'access'
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn, algorithm: 'HS256' }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    organizationId: user.organization_id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    lastLoginAt: user.last_login_at
  };
}

export const authService = {
  async register({ organizationName, organizationSlug, name, email, password, role, actor = null, requestMeta = {} }) {
    if (!actor && !env.allowPublicRegister) {
      throw new AuthorizationError('Public registration is disabled.');
    }
    if (actor && actor.role !== 'admin') {
      throw new AuthorizationError('Only organization admins can register new users for an organization.');
    }

    const assignedRole = actor?.role === 'admin' && role ? role : actor ? 'viewer' : 'admin';
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await withTransaction(async (client) => {
      let org;
      if (actor) {
        org = await organizationsRepository.findById(actor.organizationId, client);
      } else {
        const slug =
          organizationSlug ||
          `${(organizationName || name)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
            .slice(0, 40)}-${crypto.randomBytes(3).toString('hex')}`;

        const existingOrg = await organizationsRepository.findBySlug(slug, client);
        if (existingOrg) {
          throw new ConflictError('Organization slug is already taken.');
        }

        org = await organizationsRepository.create(
          {
            name: organizationName || `${name}'s Organization`,
            slug,
            settings: { timezone: env.appTimezone }
          },
          client
        );
      }

      const existingUser = await usersRepository.findForAuthByEmail(email, org.id, client);
      if (existingUser) {
        throw new ConflictError('A user with this email already exists in the organization.');
      }

      const user = await usersRepository.create(
        {
          organizationId: org.id,
          name,
          email,
          passwordHash,
          role: assignedRole,
          status: 'active'
        },
        client
      );

      const rawRefreshToken = crypto.randomBytes(48).toString('hex');
      const refreshHash = sha256(rawRefreshToken);
      const familyId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + parseDurationMs(env.jwtRefreshExpiresIn));

      await refreshTokensRepository.create(
        {
          organizationId: org.id,
          userId: user.id,
          tokenHash: refreshHash,
          expiresAt,
          familyId
        },
        client
      );

      await auditRepository.create(
        {
          organizationId: org.id,
          actorUserId: actor?.userId || user.id,
          eventType: 'USER_REGISTERED',
          entityType: 'user',
          entityId: user.id,
          afterState: { role: user.role, status: user.status },
          metadata: requestMeta
        },
        client
      );

      return { user, org, rawRefreshToken };
    });

    const accessToken = issueAccessToken(result.user);
    return {
      user: sanitizeUser(result.user),
      organization: {
        id: result.org.id,
        name: result.org.name,
        slug: result.org.slug
      },
      accessToken,
      refreshToken: result.rawRefreshToken
    };
  },

  async login({ email, password, organizationSlug, requestMeta = {} }) {
    let userRecord;
    if (organizationSlug) {
      const org = await organizationsRepository.findBySlug(organizationSlug);
      if (!org) {
        throw new AuthenticationError('Invalid email or password.', 'INVALID_CREDENTIALS');
      }
      userRecord = await usersRepository.findForAuthByEmail(email, org.id);
    } else {
      const matches = await usersRepository.findForAuthByEmailUnique(email);
      if (matches.length > 1) {
        throw new ValidationError('Multiple organizations match this email; provide organizationSlug.', [
          { field: 'organizationSlug', issue: 'Required when email exists in multiple organizations' }
        ]);
      }
      userRecord = matches[0] || null;
    }

    if (!userRecord || !userRecord.password_hash) {
      throw new AuthenticationError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches) {
      throw new AuthenticationError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (userRecord.status !== 'active') {
      throw new AuthorizationError('User account is disabled.');
    }
    if (userRecord.organization_status !== 'active') {
      throw new AuthorizationError('Organization is suspended.');
    }

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const refreshHash = sha256(rawRefreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + parseDurationMs(env.jwtRefreshExpiresIn));

    await withTransaction(async (client) => {
      await usersRepository.updateLastLogin(userRecord.id, userRecord.organization_id, client);
      await refreshTokensRepository.create(
        {
          organizationId: userRecord.organization_id,
          userId: userRecord.id,
          tokenHash: refreshHash,
          expiresAt,
          familyId
        },
        client
      );
      await auditRepository.create(
        {
          organizationId: userRecord.organization_id,
          actorUserId: userRecord.id,
          eventType: 'USER_LOGGED_IN',
          entityType: 'user',
          entityId: userRecord.id,
          metadata: requestMeta
        },
        client
      );
    });

    const accessToken = issueAccessToken(userRecord);
    return {
      user: sanitizeUser(userRecord),
      organization: {
        id: userRecord.organization_id,
        name: userRecord.organization_name,
        slug: userRecord.organization_slug
      },
      accessToken,
      refreshToken: rawRefreshToken
    };
  },

  async refresh({ refreshToken, requestMeta = {} }) {
    if (!refreshToken) {
      throw new AuthenticationError('Refresh token is missing.', 'INVALID_TOKEN');
    }

    const tokenHash = sha256(refreshToken);
    const existing = await refreshTokensRepository.findByHash(tokenHash);
    if (!existing) {
      throw new AuthenticationError('Refresh token is invalid or expired.', 'INVALID_TOKEN');
    }

    // Reuse detection: if a previously rotated/revoked refresh token is presented again,
    // revoke the entire token family and bump token_version to kill active access tokens.
    if (existing.revoked_at !== null) {
      await withTransaction(async (client) => {
        await refreshTokensRepository.revokeFamily(existing.family_id, client);
        await usersRepository.incrementTokenVersion(existing.user_id, existing.organization_id, client);
        await auditRepository.create(
          {
            organizationId: existing.organization_id,
            actorUserId: existing.user_id,
            eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
            entityType: 'user',
            entityId: existing.user_id,
            metadata: {
              ...requestMeta,
              familyId: existing.family_id
            }
          },
          client
        );
      });
      throw new AuthenticationError(
        'Refresh token reuse detected. Session family revoked.',
        'TOKEN_REUSE_DETECTED'
      );
    }

    if (new Date(existing.expires_at) <= new Date()) {
      throw new AuthenticationError('Refresh token is invalid or expired.', 'INVALID_TOKEN');
    }
    if (existing.user_status !== 'active' || existing.organization_status !== 'active') {
      throw new AuthorizationError('Account or organization is not active.');
    }

    const newRawRefreshToken = crypto.randomBytes(48).toString('hex');
    const newHash = sha256(newRawRefreshToken);
    const expiresAt = new Date(Date.now() + parseDurationMs(env.jwtRefreshExpiresIn));

    await withTransaction(async (client) => {
      await refreshTokensRepository.revokeByHash(tokenHash, client, newHash);
      await refreshTokensRepository.create(
        {
          organizationId: existing.organization_id,
          userId: existing.user_id,
          tokenHash: newHash,
          expiresAt,
          familyId: existing.family_id
        },
        client
      );
    });

    const accessToken = issueAccessToken({
      id: existing.user_id,
      organization_id: existing.organization_id,
      role: existing.role,
      token_version: existing.token_version
    });

    return {
      user: {
        id: existing.user_id,
        organizationId: existing.organization_id,
        name: existing.name,
        email: existing.email,
        role: existing.role,
        status: existing.user_status
      },
      organization: {
        id: existing.organization_id,
        name: existing.organization_name,
        slug: existing.organization_slug
      },
      accessToken,
      refreshToken: newRawRefreshToken
    };
  },

  async logout({ refreshToken, auth = null, requestMeta = {} }) {
    await withTransaction(async (client) => {
      let tokenRecord = null;
      if (refreshToken) {
        const tokenHash = sha256(refreshToken);
        tokenRecord = await refreshTokensRepository.findByHash(tokenHash, client);
        if (tokenRecord?.family_id) {
          await refreshTokensRepository.revokeFamily(tokenRecord.family_id, client);
        } else {
          await refreshTokensRepository.revokeByHash(tokenHash, client);
        }
      }

      const targetUserId = auth?.userId || tokenRecord?.user_id || null;
      const targetOrgId = auth?.organizationId || tokenRecord?.organization_id || null;

      if (targetUserId && targetOrgId) {
        await usersRepository.incrementTokenVersion(targetUserId, targetOrgId, client);
        await auditRepository.create(
          {
            organizationId: targetOrgId,
            actorUserId: targetUserId,
            eventType: 'USER_LOGGED_OUT',
            entityType: 'user',
            entityId: targetUserId,
            metadata: requestMeta
          },
          client
        );
      }
    });
  }
};
