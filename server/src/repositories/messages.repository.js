import { getDb } from './db.js';

export const messagesRepository = {
  async create(
    { organizationId, caseId, senderType = 'customer', body, receivedAt = new Date(), contentHash, metadata = {} },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO customer_messages (
        organization_id, case_id, sender_type, body, received_at, content_hash, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      RETURNING *`,
      [organizationId, caseId, senderType, body, receivedAt, contentHash, JSON.stringify(metadata)]
    );
    return rows[0];
  },

  async listByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM customer_messages
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY received_at ASC, created_at ASC`,
      [organizationId, caseId]
    );
    return rows;
  }
};
