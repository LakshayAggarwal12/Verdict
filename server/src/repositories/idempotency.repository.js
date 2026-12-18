import { getDb } from './db.js';

export const idempotencyRepository = {
  async find(organizationId, scope, idempotencyKey, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM idempotency_keys
       WHERE organization_id = $1 AND scope = $2 AND idempotency_key = $3`,
      [organizationId, scope, idempotencyKey]
    );
    return rows[0] || null;
  },

  async reserve({ organizationId, scope, idempotencyKey, requestHash }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO idempotency_keys (organization_id, scope, idempotency_key, request_hash, status)
       VALUES ($1, $2, $3, $4, 'in_progress')
       ON CONFLICT (organization_id, scope, idempotency_key) DO NOTHING
       RETURNING *, true AS reserved`,
      [organizationId, scope, idempotencyKey, requestHash]
    );

    if (rows[0]) {
      return rows[0];
    }

    const existing = await this.find(organizationId, scope, idempotencyKey, client);
    return existing ? { ...existing, reserved: false } : null;
  },

  async complete({ organizationId, scope, idempotencyKey, responseStatus, responseBody }, client) {
    const { rows } = await getDb(client).query(
      `UPDATE idempotency_keys
       SET status = 'completed',
           response_status = $4,
           response_body = $5::jsonb,
           updated_at = NOW()
       WHERE organization_id = $1 AND scope = $2 AND idempotency_key = $3
       RETURNING *`,
      [organizationId, scope, idempotencyKey, responseStatus, JSON.stringify(responseBody)]
    );
    return rows[0] || null;
  },

  async releaseFailed({ organizationId, scope, idempotencyKey }, client) {
    await getDb(client).query(
      `DELETE FROM idempotency_keys
       WHERE organization_id = $1 AND scope = $2 AND idempotency_key = $3 AND status = 'in_progress'`,
      [organizationId, scope, idempotencyKey]
    );
  }
};
