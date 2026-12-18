import { getDb } from './db.js';

export const metricsRepository = {
  async getTenantMetrics(organizationId, client) {
    const db = getDb(client);

    const [decisionCounts, reasonCounts, sourceFailures, extractionFailures, reviewCounts] =
      await Promise.all([
        db.query(
          `SELECT decision, COUNT(*)::int AS count
           FROM decisions
           WHERE organization_id = $1 AND is_current = true
           GROUP BY decision`,
          [organizationId]
        ),
        db.query(
          `SELECT reason_code, COUNT(*)::int AS count
           FROM decisions
           WHERE organization_id = $1 AND is_current = true
           GROUP BY reason_code
           ORDER BY count DESC`,
          [organizationId]
        ),
        db.query(
          `SELECT source_type, status, COUNT(*)::int AS count
           FROM evidence_sources
           WHERE organization_id = $1 AND status <> 'available'
           GROUP BY source_type, status`,
          [organizationId]
        ),
        db.query(
          `SELECT COUNT(*)::int AS count
           FROM audit_events
           WHERE organization_id = $1 AND event_type = 'CLAIM_EXTRACTION_FAILED'`,
          [organizationId]
        ),
        db.query(
          `SELECT status, COUNT(*)::int AS count
           FROM reviews
           WHERE organization_id = $1
           GROUP BY status`,
          [organizationId]
        )
      ]);

    return {
      decisionCounts: decisionCounts.rows,
      reasonCodeCounts: reasonCounts.rows,
      sourceAvailabilityFailures: sourceFailures.rows,
      extractionFailuresCount: extractionFailures.rows[0]?.count ?? 0,
      reviewCounts: reviewCounts.rows
    };
  }
};
