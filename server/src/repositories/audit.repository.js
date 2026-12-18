import { getDb } from './db.js';

export const auditRepository = {
  async create(
    {
      organizationId,
      actorUserId = null,
      caseId = null,
      eventType,
      entityType,
      entityId = null,
      beforeState = null,
      afterState = null,
      metadata = {},
      occurredAt = new Date()
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO audit_events (
        organization_id, actor_user_id, case_id, event_type, entity_type, entity_id,
        before_state, after_state, metadata, occurred_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10)
      RETURNING id, organization_id, actor_user_id, case_id, event_type, entity_type, entity_id,
                before_state, after_state, metadata, occurred_at`,
      [
        organizationId,
        actorUserId,
        caseId,
        eventType,
        entityType,
        entityId,
        beforeState === null ? null : JSON.stringify(beforeState),
        afterState === null ? null : JSON.stringify(afterState),
        JSON.stringify(metadata),
        occurredAt
      ]
    );
    return rows[0];
  },

  async listByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT a.id, a.organization_id, a.actor_user_id, u.name AS actor_name, u.role AS actor_role,
              a.case_id, a.event_type, a.entity_type, a.entity_id,
              a.before_state, a.after_state, a.metadata, a.occurred_at
       FROM audit_events a
       LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE a.organization_id = $1 AND a.case_id = $2
       ORDER BY a.occurred_at ASC, a.id ASC`,
      [organizationId, caseId]
    );
    return rows;
  }
};
