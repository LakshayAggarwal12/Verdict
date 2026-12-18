import { getDb } from './db.js';

export const reviewsRepository = {
  async create({ organizationId, caseId, decisionId, assignedTo = null, status = 'open' }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO reviews (organization_id, case_id, decision_id, assigned_to, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [organizationId, caseId, decisionId, assignedTo, status]
    );
    return rows[0];
  },

  async findById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT r.*, c.case_number, c.subject, d.decision AS automated_decision, d.reason_code AS automated_reason_code
       FROM reviews r
       JOIN cases c ON c.id = r.case_id
       JOIN decisions d ON d.id = r.decision_id
       WHERE r.id = $1 AND r.organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async list(organizationId, { status, assignedTo, caseId, limit = 20, offset = 0 } = {}, client) {
    const conditions = ['r.organization_id = $1'];
    const params = [organizationId];
    let idx = 2;

    if (status) {
      conditions.push(`r.status = $${idx++}`);
      params.push(status);
    }
    if (assignedTo) {
      conditions.push(`r.assigned_to = $${idx++}`);
      params.push(assignedTo);
    }
    if (caseId) {
      conditions.push(`r.case_id = $${idx++}`);
      params.push(caseId);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await getDb(client).query(
      `SELECT COUNT(*)::int AS total FROM reviews r WHERE ${whereClause}`,
      params
    );
    const dataRes = await getDb(client).query(
      `SELECT r.*, c.case_number, c.subject, d.decision AS automated_decision,
              d.reason_code AS automated_reason_code, u.name AS assigned_to_name
       FROM reviews r
       JOIN cases c ON c.id = r.case_id
       JOIN decisions d ON d.id = r.decision_id
       LEFT JOIN users u ON u.id = r.assigned_to
       WHERE ${whereClause}
       ORDER BY r.created_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    return { rows: dataRes.rows, total: countRes.rows[0]?.total ?? 0 };
  },

  async assign(id, organizationId, assignedTo, client) {
    const { rows } = await getDb(client).query(
      `UPDATE reviews
       SET assigned_to = $3,
           status = CASE WHEN status = 'open' THEN 'in_progress' ELSE status END,
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND status IN ('open', 'in_progress')
       RETURNING *`,
      [id, organizationId, assignedTo]
    );
    return rows[0] || null;
  },

  async resolve(id, organizationId, { resolution, reviewerNotes = null, status = 'resolved' }, client) {
    const { rows } = await getDb(client).query(
      `UPDATE reviews
       SET status = $3,
           resolution = $4,
           reviewer_notes = COALESCE($5, reviewer_notes),
           resolved_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND status IN ('open', 'in_progress')
       RETURNING *`,
      [id, organizationId, status, resolution, reviewerNotes]
    );
    return rows[0] || null;
  },

  async addNote({ organizationId, reviewId, authorUserId, note }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO review_notes (organization_id, review_id, author_user_id, note)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [organizationId, reviewId, authorUserId, note]
    );
    return rows[0];
  },

  async listNotes(organizationId, reviewId, client) {
    const { rows } = await getDb(client).query(
      `SELECT rn.*, u.name AS author_name, u.role AS author_role
       FROM review_notes rn
       JOIN users u ON u.id = rn.author_user_id
       WHERE rn.organization_id = $1 AND rn.review_id = $2
       ORDER BY rn.created_at ASC`,
      [organizationId, reviewId]
    );
    return rows;
  }
};
