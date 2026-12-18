import { getDb } from './db.js';

export const refreshTokensRepository = {
  async create({ organizationId, userId, tokenHash, expiresAt }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO refresh_tokens (organization_id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, organization_id, user_id, token_hash, expires_at, revoked_at, created_at`,
      [organizationId, userId, tokenHash, expiresAt]
    );
    return rows[0];
  },

  async findActiveByHash(tokenHash, client) {
    const { rows } = await getDb(client).query(
      `SELECT rt.id, rt.organization_id, rt.user_id, rt.token_hash, rt.expires_at, rt.revoked_at,
              u.name, u.email, u.role, u.status AS user_status, o.status AS organization_status,
              o.slug AS organization_slug, o.name AS organization_name
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id AND u.organization_id = rt.organization_id
       JOIN organizations o ON o.id = rt.organization_id
       WHERE rt.token_hash = $1
         AND rt.revoked_at IS NULL
         AND rt.expires_at > NOW()`,
      [tokenHash]
    );
    return rows[0] || null;
  },

  async revokeByHash(tokenHash, client) {
    await getDb(client).query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash]
    );
  },

  async revokeAllForUser(userId, organizationId, client) {
    await getDb(client).query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE user_id = $1 AND organization_id = $2 AND revoked_at IS NULL`,
      [userId, organizationId]
    );
  }
};
