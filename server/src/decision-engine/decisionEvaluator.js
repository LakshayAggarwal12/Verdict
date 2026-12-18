import { ENGINE_VERSION, REASON_CODES } from '../constants/enums.js';
import { evaluateCondition } from './ruleDslEvaluator.js';

/**
 * Pure deterministic policy decision engine.
 * Never calls LLMs, never performs DB I/O, never depends on Express or server-local timezone.
 *
 * Precedence (Section 9.3):
 * 1. Policy version ambiguity -> escalate
 * 2. Source integrity failure -> escalate
 * 3. Authoritative record conflict -> escalate
 * 4. Required transaction data missing -> request_info
 * 5. Deterministic policy rules sorted by ascending priority
 * 6. Safe unhandled fallback -> escalate
 */
export function evaluatePolicyDecision({
  caseId,
  caseNumber,
  caseType,
  policyVersionId = null,
  policyVersionAmbiguous = false,
  policyAmbiguityReason = null,
  integrityFailures = [],
  facts,
  rules = [],
  evidenceItems = [],
  claims = []
}) {
  const activeRules = [...rules]
    .filter((r) => r.is_active !== false)
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));

  const buildEvidenceLinks = (outcome, missingCheckReason = null) => {
    const links = [];
    for (const item of evidenceItems) {
      let role = 'context';
      let linkExplanation = `Contextual evidence (${item.fact_key})`;

      if (item.verification_status === 'conflicted') {
        role = 'contradicts';
        linkExplanation = `Conflicting authoritative record for ${item.fact_key}`;
      } else if (item.verification_status === 'unavailable') {
        role = 'missing_check';
        linkExplanation = missingCheckReason || `Authoritative source unavailable for ${item.fact_key}`;
      } else if (item.verification_status === 'contradicted') {
        role = 'contradicts';
        linkExplanation = `Requester claim contradicted by authoritative records`;
      } else if (item.verification_status === 'verified') {
        if (
          item.source_type === 'policy_rule' ||
          item.source_type === 'transaction_record' ||
          item.source_type === 'exception_entry' ||
          item.source_type === 'source_status'
        ) {
          role = 'supports';
          linkExplanation = `Verified ${item.source_type} (${item.evidence_code})`;
        }
      }

      links.push({
        evidenceItemId: item.id,
        evidenceCode: item.evidence_code,
        role,
        explanation: linkExplanation
      });
    }
    return links;
  };

  // 1. Policy ambiguity check
  if (policyVersionAmbiguous || !policyVersionId) {
    return {
      case_id: caseNumber || caseId,
      decision: 'escalate',
      reason_code: REASON_CODES.POLICY_VERSION_AMBIGUOUS,
      missing_fields: [],
      decisive_rule_id: null,
      engine_version: ENGINE_VERSION,
      explanation:
        policyAmbiguityReason ||
        'Applicable policy version could not be uniquely resolved for the case event timestamp.',
      evidence_links: buildEvidenceLinks('escalate')
    };
  }

  // 2. Source integrity failure
  if (integrityFailures.length > 0) {
    return {
      case_id: caseNumber || caseId,
      decision: 'escalate',
      reason_code: REASON_CODES.SOURCE_INTEGRITY_FAILURE,
      missing_fields: [],
      decisive_rule_id: null,
      engine_version: ENGINE_VERSION,
      explanation: `Source integrity check failed for ${integrityFailures.length} record(s): ${integrityFailures
        .map((f) => `${f.recordType}:${f.recordId}`)
        .join(', ')}.`,
      evidence_links: buildEvidenceLinks('escalate')
    };
  }

  // 3. Authoritative record conflict
  if (facts?.case?.has_conflict || facts?.exception?.has_conflict) {
    return {
      case_id: caseNumber || caseId,
      decision: 'escalate',
      reason_code: REASON_CODES.AUTHORITATIVE_RECORD_CONFLICT,
      missing_fields: [],
      decisive_rule_id: null,
      engine_version: ENGINE_VERSION,
      explanation:
        'Material conflict detected between authoritative source records; human review is required.',
      evidence_links: buildEvidenceLinks('escalate')
    };
  }

  // 4. Required transaction data missing
  if (!facts?.transaction?.exists || facts?.case?.purchase_at === null || facts?.case?.days_since_purchase === null) {
    return {
      case_id: caseNumber || caseId,
      decision: 'request_info',
      reason_code: REASON_CODES.REQUIRED_TRANSACTION_DATA_MISSING,
      missing_fields: ['purchase_at', 'transaction_record'],
      decisive_rule_id: null,
      engine_version: ENGINE_VERSION,
      explanation:
        'Verified purchase transaction timestamp is missing; cannot determine policy window eligibility.',
      evidence_links: buildEvidenceLinks('request_info', 'Missing required purchase transaction record')
    };
  }

  // 5. Evaluate deterministic policy rules in priority order
  for (const rule of activeRules) {
    const matched = evaluateCondition(facts, rule.condition);
    if (!matched) continue;

    const effect = rule.effect || {};
    const decision = effect.decision;
    const reasonCode = effect.reasonCode;
    const missingFields = Array.isArray(effect.missingFields) ? effect.missingFields : [];

    // Build grounded explanation citing unverified/contradicted claims when applicable
    const unverifiedOrContradictedClaims = claims.filter(
      (c) => c.trustStatus === 'contradicted' || c.trustStatus === 'unverified'
    );

    let explanation = effect.explanation || rule.description;
    if (
      decision === 'reject' &&
      unverifiedOrContradictedClaims.length > 0 &&
      !explanation.toLowerCase().includes('claim')
    ) {
      explanation +=
        ' Requester-supplied claims (e.g., manager approval) are not verified by authoritative records and do not override policy.';
    }

    return {
      case_id: caseNumber || caseId,
      decision,
      reason_code: reasonCode,
      missing_fields: missingFields,
      decisive_rule_id: rule.id,
      engine_version: ENGINE_VERSION,
      explanation,
      evidence_links: buildEvidenceLinks(decision)
    };
  }

  // 6. Unhandled policy state -> safe escalate fallback (never approve silently)
  return {
    case_id: caseNumber || caseId,
    decision: 'escalate',
    reason_code: REASON_CODES.UNHANDLED_POLICY_STATE,
    missing_fields: [],
    decisive_rule_id: null,
    engine_version: ENGINE_VERSION,
    explanation: `No deterministic policy rule covered the verified state for case type "${caseType}".`,
    evidence_links: buildEvidenceLinks('escalate')
  };
}
