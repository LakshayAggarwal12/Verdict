import { getDb } from './db.js';

export const evaluationsRepository = {
  async createSuite({ organizationId, name, description = null }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evaluation_suites (organization_id, name, description)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [organizationId, name, description]
    );
    return rows[0];
  },

  async findSuiteById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM evaluation_suites WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async addCaseToSuite(
    { suiteId, caseId, pairGroup = null, expectedDecision, expectedReasonCode = null, weight = 1 },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evaluation_cases (suite_id, case_id, pair_group, expected_decision, expected_reason_code, weight)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [suiteId, caseId, pairGroup, expectedDecision, expectedReasonCode, weight]
    );
    return rows[0];
  },

  async listCasesInSuite(suiteId, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT ec.*, c.case_number, c.case_type, c.received_at, c.external_reference, c.customer_id
       FROM evaluation_cases ec
       JOIN evaluation_suites es ON es.id = ec.suite_id
       JOIN cases c ON c.id = ec.case_id
       WHERE ec.suite_id = $1 AND es.organization_id = $2
       ORDER BY ec.pair_group ASC NULLS LAST, ec.created_at ASC`,
      [suiteId, organizationId]
    );
    return rows;
  },

  async createRun({ suiteId, engineVersion, status = 'running' }, client) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evaluation_runs (suite_id, engine_version, status, started_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *`,
      [suiteId, engineVersion, status]
    );
    return rows[0];
  },

  async completeRun(runId, { status, summary }, client) {
    const { rows } = await getDb(client).query(
      `UPDATE evaluation_runs
       SET status = $2, completed_at = NOW(), summary = $3::jsonb
       WHERE id = $1
       RETURNING *`,
      [runId, status, JSON.stringify(summary)]
    );
    return rows[0] || null;
  },

  async createResult(
    {
      runId,
      evaluationCaseId,
      actualDecision,
      actualReasonCode,
      decisionCorrect,
      evidenceScore,
      uncertaintyScore,
      reliabilityScore,
      totalScore,
      details = {}
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO evaluation_results (
        run_id, evaluation_case_id, actual_decision, actual_reason_code, decision_correct,
        evidence_score, uncertainty_score, reliability_score, total_score, details
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
      RETURNING *`,
      [
        runId,
        evaluationCaseId,
        actualDecision,
        actualReasonCode,
        decisionCorrect,
        evidenceScore,
        uncertaintyScore,
        reliabilityScore,
        totalScore,
        JSON.stringify(details)
      ]
    );
    return rows[0];
  },

  async findRunById(runId, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT er.*, es.name AS suite_name, es.organization_id
       FROM evaluation_runs er
       JOIN evaluation_suites es ON es.id = er.suite_id
       WHERE er.id = $1 AND es.organization_id = $2`,
      [runId, organizationId]
    );
    return rows[0] || null;
  },

  async listResultsByRun(runId, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT res.*, ec.pair_group, ec.expected_decision, ec.expected_reason_code, ec.weight,
              ec.case_id, c.case_number
       FROM evaluation_results res
       JOIN evaluation_runs er ON er.id = res.run_id
       JOIN evaluation_suites es ON es.id = er.suite_id
       JOIN evaluation_cases ec ON ec.id = res.evaluation_case_id
       JOIN cases c ON c.id = ec.case_id
       WHERE res.run_id = $1 AND es.organization_id = $2
       ORDER BY ec.pair_group ASC NULLS LAST, c.case_number ASC`,
      [runId, organizationId]
    );
    return rows;
  }
};
