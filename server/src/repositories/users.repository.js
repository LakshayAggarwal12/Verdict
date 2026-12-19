import { getDb } from './db.js';

export const usersRepository = {
  async findById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, organization_id, name, email, role, status, token_version, last_login_at, created_at, updated_at
       FROM users
       WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async findForAuthByEmail(email, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT u.id, u.organization_id, u.name, u.email, u.password_hash, u.role, u.status, u.token_version,
              u.last_login_at, o.slug AS organization_slug, o.name AS organization_name, o.status AS organization_status
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.email = $1 AND u.organization_id = $2`,
      [email, organizationId]
    );
    return rows[0] || null;
  },

  async findForAuthByEmailUnique(email, client) {
    const { rows } = await getDb(client).query(
      `SELECT u.id, u.organization_id, u.name, u.email, u.password_hash, u.role, u.status, u.token_version,
              u.last_login_at, o.slug AS organization_slug, o.name AS organization_name, o.status AS organization_status
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.email = $1`,
      [email]
    );
    return rows;
  },

  async create({ organizationId, name, email, passwordHash, role, status = 'active' }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO users (organization_id, name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, organization_id, name, email, role, status, token_version, last_login_at, created_at, updated_at`,
      [organizationId, name, email, passwordHash, role, status]
    );
    return rows[0];
  },

  async incrementTokenVersion(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `UPDATE users
       SET token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2
       RETURNING token_version`,
      [id, organizationId]
    );
    return rows[0]?.token_version ?? null;
  },

  async updateLastLogin(id, organizationId, client) {
    await getDb(client).query(
      `UPDATE users
       SET last_login_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
  }
};
