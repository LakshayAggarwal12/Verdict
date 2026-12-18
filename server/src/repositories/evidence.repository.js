import { getDb } from './db.js';

export const evidenceRepository = {
  async createSourceCheck(
    {
      organizationId,
      caseId,
      sourceType,
      sourceSystem,
      status,
      queriedAt = new Date(),
      coverageStart = null,
      coverageEnd = null,
      queryReference = null,
      errorCode = null,
      metadata = {}
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evidence_sources (
        organization_id, case_id, source_type, source_system, status, queried_at,
        coverage_start, coverage_end, query_reference, error_code, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
      RETURNING *`,
      [
        organizationId,
        caseId,
        sourceType,
        sourceSystem,
        status,
        queriedAt,
        coverageStart,
        coverageEnd,
        queryReference,
        errorCode,
        JSON.stringify(metadata)
      ]
    );
    return rows[0];
  },

  async listSourceChecksByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM evidence_sources
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY queried_at DESC`,
      [organizationId, caseId]
    );
    return rows;
  },

  async createClaim(
    {
      organizationId,
      caseId,
      customerMessageId,
      claimType,
      subject = null,
      predicate,
      claimedValue,
      quotedText,
      confidence = null,
      trustStatus = 'unverified'
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO claims (
        organization_id, case_id, customer_message_id, claim_type, subject,
        predicate, claimed_value, quoted_text, confidence, trust_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
      RETURNING *`,
      [
        organizationId,
        caseId,
        customerMessageId,
        claimType,
        subject,
        predicate,
        JSON.stringify(claimedValue),
        quotedText,
        confidence,
        trustStatus
      ]
    );
    return rows[0];
  },

  async listClaimsByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM claims
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY created_at ASC`,
      [organizationId, caseId]
    );
    return rows;
  },

  async createEvidenceItem(
    {
      organizationId,
      caseId,
      sourceType,
      sourceId,
      evidenceCode,
      factKey,
      factValue,
      verificationStatus,
      authorityLevel,
      observedAt = new Date(),
      metadata = {}
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evidence_items (
        organization_id, case_id, source_type, source_id, evidence_code,
        fact_key, fact_value, verification_status, authority_level, observed_at, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb)
      RETURNING *`,
      [
        organizationId,
        caseId,
        sourceType,
        sourceId,
        evidenceCode,
        factKey,
        JSON.stringify(factValue),
        verificationStatus,
        authorityLevel,
        observedAt,
        JSON.stringify(metadata)
      ]
    );
    return rows[0];
  },

  async listEvidenceItemsByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM evidence_items
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY observed_at ASC`,
      [organizationId, caseId]
    );
    return rows;
  }
};
