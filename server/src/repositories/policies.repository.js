import { getDb } from './db.js';

export const policiesRepository = {
  async createDocument({ organizationId, policyCode, title, description = null, status = 'draft', createdBy = null }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO policy_documents (organization_id, policy_code, title, description, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [organizationId, policyCode, title, description, status, createdBy]
    );
    return rows[0];
  },

  async findDocumentById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM policy_documents WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async findDocumentByCode(organizationId, policyCode, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM policy_documents WHERE organization_id = $1 AND policy_code = $2`,
      [organizationId, policyCode]
    );
    return rows[0] || null;
  },

  async listDocuments(organizationId, { status, limit = 20, offset = 0 } = {}, client) {
    const conditions = ['organization_id = $1'];
    const params = [organizationId];
    let idx = 2;
    if (status) {
      conditions.push(`status = $${idx++}`);
      params.push(status);
    }
    const whereClause = conditions.join(' AND ');

    const countRes = await getDb(client).query(
      `SELECT COUNT(*)::int AS total FROM policy_documents WHERE ${whereClause}`,
      params
    );
    const dataRes = await getDb(client).query(
      `SELECT * FROM policy_documents
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );
    return { rows: dataRes.rows, total: countRes.rows[0]?.total ?? 0 };
  },

  async updateDocumentStatus(id, organizationId, status, client) {
    const { rows } = await getDb(client).query(
      `UPDATE policy_documents
       SET status = $3, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2
       RETURNING *`,
      [id, organizationId, status]
    );
    return rows[0] || null;
  },

  async getNextVersionNumber(policyDocumentId, client) {
    const { rows } = await getDb(client).query(
      `SELECT COALESCE(MAX(version_number), 0)::int + 1 AS next_version
       FROM policy_versions
       WHERE policy_document_id = $1`,
      [policyDocumentId]
    );
    return rows[0].next_version;
  },

  async createVersion(
    { policyDocumentId, versionNumber, effectiveFrom, effectiveTo = null, sourceText, metadata = {} },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO policy_versions (
        policy_document_id, version_number, effective_from, effective_to, status, source_text, metadata
      )
      VALUES ($1, $2, $3, $4, 'draft', $5, $6::jsonb)
      RETURNING *`,
      [policyDocumentId, versionNumber, effectiveFrom, effectiveTo, sourceText, JSON.stringify(metadata)]
    );
    return rows[0];
  },

  async findVersionById(versionId, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT pv.*, pd.organization_id, pd.policy_code, pd.title AS policy_title
       FROM policy_versions pv
       JOIN policy_documents pd ON pd.id = pv.policy_document_id
       WHERE pv.id = $1 AND pd.organization_id = $2`,
      [versionId, organizationId]
    );
    return rows[0] || null;
  },

  async listVersionsByDocument(policyDocumentId, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT pv.*
       FROM policy_versions pv
       JOIN policy_documents pd ON pd.id = pv.policy_document_id
       WHERE pv.policy_document_id = $1 AND pd.organization_id = $2
       ORDER BY pv.version_number DESC`,
      [policyDocumentId, organizationId]
    );
    return rows;
  },

  async findOverlappingPublishedVersions(policyDocumentId, effectiveFrom, effectiveTo, excludeVersionId, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, version_number, effective_from, effective_to
       FROM policy_versions
       WHERE policy_document_id = $1
         AND status = 'published'
         AND id <> $2
         AND effective_from < COALESCE($4::timestamptz, 'infinity'::timestamptz)
         AND COALESCE(effective_to, 'infinity'::timestamptz) > $3::timestamptz`,
      [policyDocumentId, excludeVersionId, effectiveFrom, effectiveTo]
    );
    return rows;
  },

  async publishVersion(versionId, publishedBy, client) {
    const { rows } = await getDb(client).query(
      `UPDATE policy_versions
       SET status = 'published', published_by = $2, published_at = NOW()
       WHERE id = $1 AND status = 'draft'
       RETURNING *`,
      [versionId, publishedBy]
    );
    return rows[0] || null;
  },

  async findPublishedEffectiveVersions(organizationId, effectiveAt, policyCode = null, client) {
    const params = [organizationId, effectiveAt];
    let policyFilter = '';
    if (policyCode) {
      policyFilter = 'AND pd.policy_code = $3';
      params.push(policyCode);
    }

    const { rows } = await getDb(client).query(
      `SELECT pv.*, pd.policy_code, pd.title AS policy_title, pd.organization_id
       FROM policy_versions pv
       JOIN policy_documents pd ON pd.id = pv.policy_document_id
       WHERE pd.organization_id = $1
         AND pd.status = 'active'
         AND pv.status = 'published'
         AND pv.effective_from <= $2::timestamptz
         AND (pv.effective_to IS NULL OR pv.effective_to > $2::timestamptz)
         ${policyFilter}
       ORDER BY pv.effective_from DESC, pv.version_number DESC`,
      params
    );
    return rows;
  },

  async createRule(
    { policyVersionId, ruleCode, title, description, ruleType, priority = 100, condition, effect, isActive = true },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO policy_rules (
        policy_version_id, rule_code, title, description, rule_type, priority, condition, effect, is_active
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
      RETURNING *`,
      [
        policyVersionId,
        ruleCode,
        title,
        description,
        ruleType,
        priority,
        JSON.stringify(condition),
        JSON.stringify(effect),
        isActive
      ]
    );
    return rows[0];
  },

  async listRulesByVersion(policyVersionId, organizationId, { activeOnly = false } = {}, client) {
    const activeCondition = activeOnly ? 'AND pr.is_active = true' : '';
    const { rows } = await getDb(client).query(
      `SELECT pr.*
       FROM policy_rules pr
       JOIN policy_versions pv ON pv.id = pr.policy_version_id
       JOIN policy_documents pd ON pd.id = pv.policy_document_id
       WHERE pr.policy_version_id = $1 AND pd.organization_id = $2 ${activeCondition}
       ORDER BY pr.priority ASC, pr.rule_code ASC`,
      [policyVersionId, organizationId]
    );
    return rows;
  }
};
