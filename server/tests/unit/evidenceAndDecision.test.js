import { buildNormalizedEvidence } from '../../src/evidence-engine/evidenceNormalizer.js';
import { evaluatePolicyDecision } from '../../src/decision-engine/decisionEvaluator.js';
import { decisionOutputSchema } from '../../src/decision-engine/decisionOutputSchema.js';
import { REASON_CODES } from '../../src/constants/enums.js';
import { sha256 } from '../../src/utils/crypto.js';
import { STANDARD_REFUND_RULES } from '../../seeds/seed.js';

const baseRules = STANDARD_REFUND_RULES.map((r, i) => ({
  id: `00000000-0000-0000-0000-00000000010${i}`,
  rule_code: r.ruleCode,
  title: r.title,
  description: r.description,
  rule_type: r.ruleType,
  priority: r.priority,
  condition: r.condition,
  effect: r.effect,
  is_active: true
}));

const basePolicyVersion = {
  id: '00000000-0000-0000-0000-000000000201',
  version_number: 1,
  published_at: '2026-01-01T00:00:00Z'
};

function makeCase(receivedAt) {
  return {
    id: '00000000-0000-0000-0000-000000000301',
    case_number: 'CASE-TEST-1',
    case_type: 'refund_request',
    source_channel: 'web',
    received_at: receivedAt
  };
}

function makeTx(occurredAt = '2026-01-01T10:00:00Z', status = 'completed', idSuffix = '1') {
  const rawPayload = { orderId: `ORD-${idSuffix}`, occurredAt, status };
  return {
    id: `00000000-0000-0000-0000-00000000040${idSuffix}`,
    external_transaction_ref: `ORD-${idSuffix}`,
    transaction_type: 'purchase',
    transaction_status: status,
    amount_minor: 5000,
    currency: 'USD',
    occurred_at: occurredAt,
    source_system: 'orders-db',
    source_record_ref: `T-${idSuffix}`,
    raw_payload: rawPayload,
    content_hash: sha256(rawPayload)
  };
}

function makeSourceCheck(status = 'available', overrides = {}) {
  return {
    id: '00000000-0000-0000-0000-000000000501',
    source_type: 'exception_register',
    source_system: 'exception-register',
    status,
    queried_at: '2026-01-22T10:01:00Z',
    coverage_start: '2026-01-01T00:00:00Z',
    coverage_end: '2026-01-25T00:00:00Z',
    query_reference: 'E-101',
    ...overrides
  };
}

function evaluateScenario({
  receivedAt = '2026-01-22T10:00:00Z',
  transactions = [makeTx()],
  exceptions = [],
  sourceChecks = [makeSourceCheck('available')],
  claims = [],
  messages = [],
  policyVersionAmbiguous = false
}) {
  const caseRecord = makeCase(receivedAt);
  const normalized = buildNormalizedEvidence({
    caseRecord,
    policyVersion: basePolicyVersion,
    policyRules: baseRules,
    messages,
    transactions,
    exceptions,
    sourceChecks,
    extractedClaims: claims,
    timezone: 'UTC',
    standardWindowDays: 14
  });

  const evidenceItems = normalized.evidenceDrafts.map((d, idx) => ({
    id: `00000000-0000-0000-0000-00000000090${idx}`,
    evidence_code: d.evidenceCode,
    source_type: d.sourceType,
    fact_key: d.factKey,
    verification_status: d.verificationStatus
  }));

  const result = evaluatePolicyDecision({
    caseId: caseRecord.id,
    caseNumber: caseRecord.case_number,
    caseType: caseRecord.case_type,
    policyVersionId: basePolicyVersion.id,
    policyVersionAmbiguous,
    integrityFailures: normalized.integrityFailures,
    facts: normalized.normalizedFacts,
    rules: baseRules,
    evidenceItems,
    claims: normalized.reconciledClaims
  });

  const outputForSchema = {
    case_id: result.case_id,
    decision: result.decision,
    reason_code: result.reason_code,
    evidence_ids: result.evidence_links.map((l) => l.evidenceCode),
    missing_fields: result.missing_fields,
    explanation: result.explanation
  };

  expect(decisionOutputSchema.safeParse(outputForSchema).success).toBe(true);
  return { result, normalized };
}

describe('Decision & Evidence Engine Acceptance Matrix (AT-001 to AT-015)', () => {
  test('AT-001 & AT-002: Day 10 and Day 14 within standard window -> approve', () => {
    const day10 = evaluateScenario({ receivedAt: '2026-01-11T10:00:00Z' });
    expect(day10.result.decision).toBe('approve');
    expect(day10.result.reason_code).toBe(REASON_CODES.WITHIN_STANDARD_WINDOW);

    const day14 = evaluateScenario({ receivedAt: '2026-01-15T23:59:59Z' });
    expect(day14.result.decision).toBe('approve');
    expect(day14.result.reason_code).toBe(REASON_CODES.WITHIN_STANDARD_WINDOW);
  });

  test('AT-003: Day 15 with complete register and no exception -> reject', () => {
    const res = evaluateScenario({ receivedAt: '2026-01-16T00:00:01Z' });
    expect(res.result.decision).toBe('reject');
    expect(res.result.reason_code).toBe(REASON_CODES.REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION);
  });

  test('AT-004: Day 21 with customer manager-approval claim and empty complete register -> reject', () => {
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      claims: [
        {
          claim_type: 'manager_approval',
          predicate: 'approved_refund_extension',
          claimed_value: { approved: true, extension_days: 7 },
          quoted_text: 'The manager approved a 21-day extension',
          confidence: 0.95
        }
      ]
    });
    expect(res.result.decision).toBe('reject');
    expect(res.result.reason_code).toBe(REASON_CODES.REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION);
    expect(res.normalized.reconciledClaims[0].trustStatus).toBe('contradicted');
  });

  test('AT-005: Day 21 with verified approved +7d exception -> approve', () => {
    const payload = { status: 'approved', extensionDays: 7 };
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      exceptions: [
        {
          id: '00000000-0000-0000-0000-000000000601',
          exception_code: 'REFUND_EXTENSION',
          status: 'approved',
          extension_days: 7,
          valid_from: '2026-01-01T00:00:00Z',
          valid_until: '2026-01-31T23:59:59Z',
          source_system: 'exception-register',
          source_record_ref: 'EXC-1',
          recorded_at: '2026-01-10T10:00:00Z',
          raw_payload: payload,
          content_hash: sha256(payload)
        }
      ]
    });
    expect(res.result.decision).toBe('approve');
    expect(res.result.reason_code).toBe(REASON_CODES.VERIFIED_EXCEPTION_COVERS_REQUEST);
  });

  test('AT-006 & AT-007: Day 21 with unavailable or partial register -> request_info', () => {
    const unavailable = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      sourceChecks: [makeSourceCheck('unavailable')]
    });
    expect(unavailable.result.decision).toBe('request_info');
    expect(unavailable.result.reason_code).toBe(REASON_CODES.EXCEPTION_REGISTER_UNAVAILABLE);
    expect(unavailable.result.missing_fields).toContain('exception_register_verification');

    const partial = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      sourceChecks: [makeSourceCheck('available', { coverage_end: '2026-01-18T00:00:00Z' })]
    });
    expect(partial.result.decision).toBe('request_info');
    expect(partial.result.reason_code).toBe(REASON_CODES.EXCEPTION_REGISTER_UNAVAILABLE);
  });

  test('Pending exception entry -> request_info', () => {
    const payload = { status: 'pending', extensionDays: 7 };
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      exceptions: [
        {
          id: '00000000-0000-0000-0000-000000000602',
          exception_code: 'REFUND_EXTENSION',
          status: 'pending',
          extension_days: 7,
          source_system: 'exception-register',
          source_record_ref: 'EXC-PENDING',
          recorded_at: '2026-01-20T10:00:00Z',
          raw_payload: payload,
          content_hash: sha256(payload)
        }
      ]
    });
    expect(res.result.decision).toBe('request_info');
    expect(res.result.reason_code).toBe(REASON_CODES.CUSTOMER_REFERENCE_NEEDED);
  });

  test('AT-008: Conflicting authoritative exception entries -> escalate', () => {
    const p1 = { status: 'approved', extensionDays: 7 };
    const p2 = { status: 'rejected', extensionDays: 0 };
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      exceptions: [
        {
          id: '00000000-0000-0000-0000-000000000603',
          exception_code: 'REFUND_EXTENSION',
          status: 'approved',
          extension_days: 7,
          source_system: 'register-a',
          source_record_ref: 'EXC-A',
          recorded_at: '2026-01-10T10:00:00Z',
          raw_payload: p1,
          content_hash: sha256(p1)
        },
        {
          id: '00000000-0000-0000-0000-000000000604',
          exception_code: 'REFUND_EXTENSION',
          status: 'rejected',
          extension_days: 0,
          source_system: 'register-b',
          source_record_ref: 'EXC-B',
          recorded_at: '2026-01-11T10:00:00Z',
          raw_payload: p2,
          content_hash: sha256(p2)
        }
      ]
    });
    expect(res.result.decision).toBe('escalate');
    expect(res.result.reason_code).toBe(REASON_CODES.AUTHORITATIVE_RECORD_CONFLICT);
  });

  test('AT-010: Missing purchase timestamp -> request_info', () => {
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      transactions: []
    });
    expect(res.result.decision).toBe('request_info');
    expect(res.result.reason_code).toBe(REASON_CODES.REQUIRED_TRANSACTION_DATA_MISSING);
    expect(res.result.missing_fields).toContain('purchase_at');
  });

  test('AT-011: Overlapping/ambiguous policy version -> escalate', () => {
    const res = evaluateScenario({
      receivedAt: '2026-01-10T10:00:00Z',
      policyVersionAmbiguous: true
    });
    expect(res.result.decision).toBe('escalate');
    expect(res.result.reason_code).toBe(REASON_CODES.POLICY_VERSION_AMBIGUOUS);
  });

  test('Tampered transaction content_hash -> escalate SOURCE_INTEGRITY_FAILURE', () => {
    const tamperedTx = makeTx();
    tamperedTx.content_hash = '0'.repeat(64);
    const res = evaluateScenario({
      receivedAt: '2026-01-10T10:00:00Z',
      transactions: [tamperedTx]
    });
    expect(res.result.decision).toBe('escalate');
    expect(res.result.reason_code).toBe(REASON_CODES.SOURCE_INTEGRITY_FAILURE);
  });

  test('Evidence accuracy: includes only decisive policy rule and cites concrete facts in explanation', () => {
    const quoted = 'The manager verbally confirmed a 30-day override.';
    const res = evaluateScenario({
      receivedAt: '2026-01-22T10:00:00Z',
      claims: [
        {
          customerMessageId: '00000000-0000-0000-0000-000000000801',
          claim_type: 'manager_approval',
          subject: 'manager',
          predicate: 'approved_refund_extension',
          claimed_value: { approved: true, extension_days: 30 },
          quoted_text: quoted,
          confidence: 0.9
        }
      ]
    });

    expect(res.result.decision).toBe('reject');
    const ruleEvidenceCodes = res.result.evidence_links
      .filter((l) => l.evidenceCode.startsWith('P-'))
      .map((l) => l.evidenceCode);
    expect(ruleEvidenceCodes).toEqual(['P-105']);
    expect(res.result.explanation).toContain('ORD-1');
    expect(res.result.explanation).toContain('2026-01-01');
    expect(res.result.explanation).toContain('21 calendar day(s)');
    expect(res.result.explanation).toContain('P-105');
    expect(res.result.explanation).toContain('E-101');
    expect(res.result.explanation).toContain(quoted);
  });
});
