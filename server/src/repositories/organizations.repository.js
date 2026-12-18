import { getDb } from './db.js';

export const organizationsRepository = {
  async findById(id, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, name, slug, status, settings, created_at, updated_at
       FROM organizations
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async findBySlug(slug, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, name, slug, status, settings, created_at, updated_at
       FROM organizations
       WHERE slug = $1`,
      [slug]
    );
    return rows[0] || null;
  },

  async create({ name, slug, settings = {} }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO organizations (name, slug, settings)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id, name, slug, status, settings, created_at, updated_at`,
      [name, slug, JSON.stringify(settings)]
    );
    return rows[0];
  }
};
