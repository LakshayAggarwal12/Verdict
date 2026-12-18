import { getDb } from './db.js';

export const casesRepository = {
  async create(
    {
      organizationId,
      caseNumber,
      customerId = null,
      caseType,
      subject = null,
      status = 'received',
      sourceChannel = 'api',
      receivedAt = new Date(),
      externalReference = null
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO cases (
        organization_id, case_number, customer_id, case_type, subject,
        status, source_channel, received_at, external_reference
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        organizationId,
        caseNumber,
        customerId,
        caseType,
        subject,
        status,
        sourceChannel,
        receivedAt,
        externalReference
      ]
    );
    return rows[0];
  },

  async findById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT c.*, cust.external_customer_ref, cust.display_name AS customer_display_name, cust.email AS customer_email
       FROM cases c
       LEFT JOIN customers cust ON cust.id = c.customer_id AND cust.organization_id = c.organization_id
       WHERE c.id = $1 AND c.organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async findByCaseNumber(caseNumber, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM cases WHERE organization_id = $1 AND case_number = $2`,
      [organizationId, caseNumber]
    );
    return rows[0] || null;
  },

  async list(
    organizationId,
    { status, caseType, sourceChannel, search, sortBy = 'received_at', sortOrder = 'desc', limit = 20, offset = 0 },
    client
  ) {
    const conditions = ['c.organization_id = $1'];
    const params = [organizationId];
    let idx = 2;

    if (status) {
      conditions.push(`c.status = $${idx++}`);
      params.push(status);
    }
    if (caseType) {
      conditions.push(`c.case_type = $${idx++}`);
      params.push(caseType);
    }
    if (sourceChannel) {
      conditions.push(`c.source_channel = $${idx++}`);
      params.push(sourceChannel);
    }
    if (search) {
      conditions.push(
        `(c.case_number ILIKE $${idx} OR c.subject ILIKE $${idx} OR c.external_reference ILIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx++;
    }

    const sortColumns = {
      received_at: 'c.received_at',
      created_at: 'c.created_at',
      updated_at: 'c.updated_at',
      case_number: 'c.case_number',
      status: 'c.status'
    };
    const safeSortCol = sortColumns[sortBy] || 'c.received_at';
    const safeSortDir = sortOrder?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereClause = conditions.join(' AND ');

    const countRes = await getDb(client).query(
      `SELECT COUNT(*)::int AS total FROM cases c WHERE ${whereClause}`,
      params
    );

    const dataRes = await getDb(client).query(
      `SELECT c.*, cust.external_customer_ref, cust.display_name AS customer_display_name,
              d.decision AS current_decision, d.reason_code AS current_reason_code, d.evaluated_at AS last_evaluated_at
       FROM cases c
       LEFT JOIN customers cust ON cust.id = c.customer_id AND cust.organization_id = c.organization_id
       LEFT JOIN decisions d ON d.case_id = c.id AND d.is_current = true
       WHERE ${whereClause}
       ORDER BY ${safeSortCol} ${safeSortDir}, c.id DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    return {
      rows: dataRes.rows,
      total: countRes.rows[0]?.total ?? 0
    };
  },

  async updateStatus(id, organizationId, status, { closedAt = undefined } = {}, client) {
    const { rows } = await getDb(client).query(
      `UPDATE cases
       SET status = $3,
           closed_at = CASE WHEN $4::timestamptz IS NOT NULL THEN $4::timestamptz ELSE closed_at END,
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $2
       RETURNING *`,
      [id, organizationId, status, closedAt ?? null]
    );
    return rows[0] || null;
  }
};
