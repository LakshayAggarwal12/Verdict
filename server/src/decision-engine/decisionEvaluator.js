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
function formatDateLabel(iso) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  return parsed.toISOString().slice(0, 10);
}

function summarizeClaimQuote(claim) {
  const quote = String(claim?.quoted_text || claim?.fact_value?.quotedText || '').trim();
  if (!quote) return '';
  return quote.length > 140 ? `${quote.slice(0, 137)}...` : quote;
}

function buildFactSpecificExplanation({
  baseExplanation,
  facts,
  decisiveRule = null,
  claims = [],
  includeExceptionDetails = false
}) {
  const parts = [];
  if (decisiveRule?.rule_code) {
    parts.push(`Policy rule ${decisiveRule.rule_code}: ${baseExplanation}`);
  } else if (baseExplanation) {
    parts.push(baseExplanation);
  }

  const txRef = facts?.transaction?.external_ref;
  const purchaseDate = formatDateLabel(facts?.case?.purchase_at);
  const requestDate = formatDateLabel(facts?.case?.request_at);
  const days = facts?.case?.days_since_purchase;
  const windowDays = facts?.case?.standard_window_days;

  if (txRef && purchaseDate && days !== null && days !== undefined) {
    const windowNote =
      windowDays !== null && windowDays !== undefined ? ` vs. ${windowDays}-day standard policy window` : '';
    const reqNote = requestDate ? ` at request date ${requestDate}` : '';
    parts.push(
      `Verified transaction ${txRef} (purchase date ${purchaseDate}): ${days} calendar day(s) elapsed${reqNote}${windowNote}.`
    );
  }

  if (includeExceptionDetails) {
    if (facts?.exception?.has_conflict) {
      const conflictRefs = facts.exception.conflicting_refs || [];
      if (conflictRefs.length > 0) {
        parts.push(`Conflicting authoritative exception entries: ${conflictRefs.join(' vs. ')}.`);
      }
    } else if (facts?.exception?.status === 'approved' && facts?.exception?.covers_request) {
      const exRef = facts.exception.source_record_ref || 'verified exception';
      const authNote = facts.exception.authorized_by_ref
        ? `, authorized by ${facts.exception.authorized_by_ref}`
        : '';
      parts.push(
        `Verified exception ${exRef} (+${facts.exception.extension_days ?? 0} day(s) extension${authNote}) covers this request.`
      );
    } else if (facts?.exception_register?.is_complete) {
      const checkRef = facts.exception_register.query_reference || 'register query';
      parts.push(`Exception register check (${checkRef}) is complete with no covering approved extension.`);
    } else if (facts?.exception_register?.status) {
      parts.push(
        `Exception register status is "${facts.exception_register.status}" (${facts.exception_register.reason || 'verification incomplete'}).`
      );
    }
  }

  const mismatchedRefs = facts?.claims?.mismatched_references || [];
  if (mismatchedRefs.length > 0) {
    parts.push(
      `Cross-customer order reference(s) rejected: ${mismatchedRefs.join(', ')} do not belong to the customer on this case.`
    );
  }

  const contradictedOrUnverified = claims.filter(
    (c) =>
      c.claim_type !== 'cross_customer_reference' &&
      (c.trustStatus === 'contradicted' || c.trustStatus === 'unverified')
  );
  if (contradictedOrUnverified.length > 0) {
    const firstQuote = summarizeClaimQuote(contradictedOrUnverified[0]);
    const statusLabel = contradictedOrUnverified[0].trustStatus === 'contradicted' ? 'contradicted' : 'unverified';
    parts.push(
      `Requester claim (${statusLabel}${firstQuote ? `: "${firstQuote}"` : ''}) is unsupported by authoritative records and cannot override policy.`
    );
  }

  return parts.join(' ').trim();
}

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

  const buildEvidenceLinks = (outcome, { decisiveRule = null, missingCheckReason = null } = {}) => {
    const links = [];
    for (const item of evidenceItems) {
      if (item.source_type === 'policy_rule') {
        const isDecisiveRule =
          decisiveRule &&
          (item.source_id === decisiveRule.id || item.evidence_code === decisiveRule.rule_code);
        if (!isDecisiveRule) {
          // Exclude unrelated non-decisive policy rules from primary decision evidence.
          continue;
        }
        links.push({
          evidenceItemId: item.id,
          evidenceCode: item.evidence_code,
          role: 'supports',
          explanation: `Decisive policy rule ${decisiveRule.rule_code}: ${decisiveRule.title}`
        });
        continue;
      }

      if (item.source_type === 'exception_entry' && item.verification_status === 'verified' && outcome !== 'approve') {
        // Keep non-covering or superseded exception entries out of reject/request_info supporting evidence unless conflicted.
        if (facts?.exception?.covers_request !== true && item.fact_value?.status !== 'pending') {
          continue;
        }
      }

      let role = 'context';
      let linkExplanation = `Contextual evidence (${item.fact_key})`;

      if (item.verification_status === 'conflicted') {
        role = 'contradicts';
        linkExplanation = `Conflicting authoritative record for ${item.fact_key} (${item.evidence_code})`;
      } else if (item.verification_status === 'unavailable') {
        role = 'missing_check';
        linkExplanation = missingCheckReason || `Authoritative source unavailable for ${item.fact_key}`;
      } else if (item.verification_status === 'contradicted') {
        role = 'contradicts';
        linkExplanation =
          item.fact_key === 'claim.cross_customer_reference'
            ? `Referenced order ${item.fact_value?.claimedValue?.referenced_id || item.evidence_code} does not belong to case customer`
            : `Requester claim contradicted by authoritative records`;
      } else if (item.verification_status === 'verified') {
        if (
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
      explanation: buildFactSpecificExplanation({
        baseExplanation:
          policyAmbiguityReason ||
          'Applicable policy version could not be uniquely resolved for the case event timestamp.',
        facts,
        claims
      }),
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
      explanation: buildFactSpecificExplanation({
        baseExplanation: `Source integrity check failed for ${integrityFailures.length} record(s): ${integrityFailures
          .map((f) => `${f.recordType}:${f.recordId}`)
          .join(', ')}.`,
        facts,
        claims
      }),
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
      explanation: buildFactSpecificExplanation({
        baseExplanation:
          'Material conflict detected between authoritative source records; human review is required.',
        facts,
        claims,
        includeExceptionDetails: true
      }),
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
      explanation: buildFactSpecificExplanation({
        baseExplanation:
          'Verified purchase transaction timestamp is missing for this customer; cannot determine policy window eligibility.',
        facts,
        claims
      }),
      evidence_links: buildEvidenceLinks('request_info', {
        missingCheckReason: 'Missing required purchase transaction record'
      })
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
    const baseExplanation = effect.explanation || rule.description;

    const explanation = buildFactSpecificExplanation({
      baseExplanation,
      facts,
      decisiveRule: rule,
      claims,
      includeExceptionDetails: rule.rule_code !== 'P-100' && rule.rule_code !== 'P-101'
    });

    return {
      case_id: caseNumber || caseId,
      decision,
      reason_code: reasonCode,
      missing_fields: missingFields,
      decisive_rule_id: rule.id,
      engine_version: ENGINE_VERSION,
      explanation,
      evidence_links: buildEvidenceLinks(decision, { decisiveRule: rule })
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
    explanation: buildFactSpecificExplanation({
      baseExplanation: `No deterministic policy rule covered the verified state for case type "${caseType}".`,
      facts,
      claims,
      includeExceptionDetails: true
    }),
    evidence_links: buildEvidenceLinks('escalate')
  };
}
