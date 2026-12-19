import { getDb } from './db.js';

export const refreshTokensRepository = {
  async create({ organizationId, userId, tokenHash, expiresAt, familyId = null }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO refresh_tokens (organization_id, user_id, token_hash, expires_at, family_id)
       VALUES ($1, $2, $3, $4, COALESCE($5::uuid, gen_random_uuid()))
       RETURNING id, organization_id, user_id, token_hash, family_id, replaced_by_hash, expires_at, revoked_at, created_at`,
      [organizationId, userId, tokenHash, expiresAt, familyId]
    );
    return rows[0];
  },

  async findByHash(tokenHash, client) {
    const { rows } = await getDb(client).query(
      `SELECT rt.id, rt.organization_id, rt.user_id, rt.token_hash, rt.family_id, rt.replaced_by_hash,
              rt.expires_at, rt.revoked_at,
              u.name, u.email, u.role, u.status AS user_status, u.token_version,
              o.status AS organization_status, o.slug AS organization_slug, o.name AS organization_name
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id AND u.organization_id = rt.organization_id
       JOIN organizations o ON o.id = rt.organization_id
       WHERE rt.token_hash = $1`,
      [tokenHash]
    );
    return rows[0] || null;
  },

  async findActiveByHash(tokenHash, client) {
    const { rows } = await getDb(client).query(
      `SELECT rt.id, rt.organization_id, rt.user_id, rt.token_hash, rt.family_id, rt.replaced_by_hash,
              rt.expires_at, rt.revoked_at,
              u.name, u.email, u.role, u.status AS user_status, u.token_version,
              o.status AS organization_status, o.slug AS organization_slug, o.name AS organization_name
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

  async revokeByHash(tokenHash, client, replacedByHash = null) {
    await getDb(client).query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(),
           replaced_by_hash = COALESCE($2, replaced_by_hash)
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash, replacedByHash]
    );
  },

  async revokeFamily(familyId, client) {
    await getDb(client).query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE family_id = $1 AND revoked_at IS NULL`,
      [familyId]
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
