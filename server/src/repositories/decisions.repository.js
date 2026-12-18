import { getDb } from './db.js';

export const decisionsRepository = {
  async findCurrentByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT d.*, pv.version_number AS policy_version_number, pd.policy_code
       FROM decisions d
       JOIN policy_versions pv ON pv.id = d.policy_version_id
       JOIN policy_documents pd ON pd.id = pv.policy_document_id
       WHERE d.organization_id = $1 AND d.case_id = $2 AND d.is_current = true`,
      [organizationId, caseId]
    );
    return rows[0] || null;
  },

  async findById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM decisions WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async listByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM decisions
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY sequence_number DESC`,
      [organizationId, caseId]
    );
    return rows;
  },

  async getLatestDecisionForUpdate(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, sequence_number, is_current
       FROM decisions
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY sequence_number DESC
       LIMIT 1
       FOR UPDATE`,
      [organizationId, caseId]
    );
    return rows[0] || null;
  },

  async markPreviousNotCurrent(organizationId, caseId, client) {
    await getDb(client).query(
      `UPDATE decisions
       SET is_current = false
       WHERE organization_id = $1 AND case_id = $2 AND is_current = true`,
      [organizationId, caseId]
    );
  },

  async create(
    {
      organizationId,
      caseId,
      sequenceNumber,
      decision,
      reasonCode,
      explanation,
      missingFields = [],
      decisiveRuleId = null,
      policyVersionId,
      engineVersion,
      inputSnapshot,
      evaluatedAt = new Date(),
      supersedesDecisionId = null,
      isCurrent = true
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO decisions (
        organization_id, case_id, sequence_number, decision, reason_code, explanation,
        missing_fields, decisive_rule_id, policy_version_id, engine_version,
        input_snapshot, evaluated_at, supersedes_decision_id, is_current
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb, $12, $13, $14)
      RETURNING *`,
      [
        organizationId,
        caseId,
        sequenceNumber,
        decision,
        reasonCode,
        explanation,
        JSON.stringify(missingFields),
        decisiveRuleId,
        policyVersionId,
        engineVersion,
        JSON.stringify(inputSnapshot),
        evaluatedAt,
        supersedesDecisionId,
        isCurrent
      ]
    );
    return rows[0];
  },

  async linkEvidence({ decisionId, evidenceItemId, role, explanation }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO decision_evidence (decision_id, evidence_item_id, role, explanation)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (decision_id, evidence_item_id, role) DO NOTHING
       RETURNING *`,
      [decisionId, evidenceItemId, role, explanation]
    );
    return rows[0] || null;
  },

  async listEvidenceForDecision(decisionId, client) {
    const { rows } = await getDb(client).query(
      `SELECT de.id AS link_id, de.role, de.explanation AS link_explanation, ei.*
       FROM decision_evidence de
       JOIN evidence_items ei ON ei.id = de.evidence_item_id
       WHERE de.decision_id = $1
       ORDER BY ei.observed_at ASC`,
      [decisionId]
    );
    return rows;
  },

  async createSimulatedAction(
    { organizationId, caseId, decisionId, actionType, status = 'simulated', payload, simulatedAt = new Date() },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO simulated_actions (
        organization_id, case_id, decision_id, action_type, status, payload, simulated_at, external_side_effect
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, false)
      RETURNING *`,
      [organizationId, caseId, decisionId, actionType, status, JSON.stringify(payload), simulatedAt]
    );
    return rows[0];
  },

  async listSimulatedActionsByCase(organizationId, caseId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM simulated_actions
       WHERE organization_id = $1 AND case_id = $2
       ORDER BY simulated_at DESC`,
      [organizationId, caseId]
    );
    return rows;
  }
};
