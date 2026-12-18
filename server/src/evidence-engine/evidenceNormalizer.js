import { sha256 } from '../utils/crypto.js';
import { calculateElapsedCalendarDays } from '../utils/date.js';

/**
 * Verifies SHA-256 content_hash integrity on stored authoritative records and messages.
 * Returns any integrity violation codes detected.
 */
export function verifyRecordIntegrity({ messages = [], transactions = [], exceptions = [] }) {
  const failures = [];

  for (const msg of messages) {
    if (msg.content_hash) {
      const expected = sha256(msg.body);
      if (expected !== msg.content_hash) {
        failures.push({
          recordType: 'customer_message',
          recordId: msg.id,
          reason: 'Message content hash mismatch'
        });
      }
    }
  }

  for (const tx of transactions) {
    if (tx.content_hash && tx.raw_payload) {
      const expected = sha256(tx.raw_payload);
      if (expected !== tx.content_hash) {
        failures.push({
          recordType: 'transaction_record',
          recordId: tx.id,
          reason: 'Transaction raw_payload content hash mismatch'
        });
      }
    }
  }

  for (const ex of exceptions) {
    if (ex.content_hash && ex.raw_payload) {
      const expected = sha256(ex.raw_payload);
      if (expected !== ex.content_hash) {
        failures.push({
          recordType: 'exception_entry',
          recordId: ex.id,
          reason: 'Exception entry raw_payload content hash mismatch'
        });
      }
    }
  }

  return failures;
}

/**
 * Evaluates whether the exception register source check confirms complete coverage
 * for the case's purchase/request timeframe.
 */
export function assessExceptionRegisterAvailability({
  sourceChecks = [],
  purchaseAt = null,
  requestAt = null
}) {
  const registerChecks = sourceChecks
    .filter((s) => s.source_type === 'exception_register')
    .sort((a, b) => new Date(b.queried_at) - new Date(a.queried_at));

  if (registerChecks.length === 0) {
    return {
      hasCheck: false,
      latestCheck: null,
      status: 'unavailable',
      isComplete: false,
      reason: 'No exception register query has been recorded for this case.'
    };
  }

  const latest = registerChecks[0];
  if (latest.status !== 'available') {
    return {
      hasCheck: true,
      latestCheck: latest,
      status: latest.status,
      isComplete: false,
      reason: `Exception register query status is "${latest.status}".`
    };
  }

  // Verify coverage window if coverage bounds are recorded
  const reqTime = requestAt ? new Date(requestAt).getTime() : null;
  const purTime = purchaseAt ? new Date(purchaseAt).getTime() : null;

  if (latest.coverage_start && purTime !== null) {
    if (new Date(latest.coverage_start).getTime() > purTime) {
      return {
        hasCheck: true,
        latestCheck: latest,
        status: 'partial',
        isComplete: false,
        reason: 'Exception register coverage_start is after the purchase timestamp.'
      };
    }
  }

  if (latest.coverage_end && reqTime !== null) {
    if (new Date(latest.coverage_end).getTime() < reqTime) {
      return {
        hasCheck: true,
        latestCheck: latest,
        status: 'partial',
        isComplete: false,
        reason: 'Exception register coverage_end precedes the request timestamp.'
      };
    }
  }

  return {
    hasCheck: true,
    latestCheck: latest,
    status: 'available',
    isComplete: true,
    reason: 'Exception register query completed successfully with full coverage.'
  };
}

/**
 * Detects authoritative conflicts across exception entries and picks any valid approved exception.
 */
export function evaluateExceptionEntries({
  exceptions = [],
  requestAt,
  daysSincePurchase,
  standardWindowDays = 14
}) {
  if (exceptions.length === 0) {
    return {
      exists: false,
      hasConflict: false,
      hasPending: false,
      approvedEntry: null,
      status: null,
      extensionDays: null,
      coversRequest: false,
      conflictingIds: []
    };
  }

  // Check material conflict among authoritative exception records
  // E.g. multiple records for same exception_code with incompatible status (approved vs rejected/revoked)
  // or different extension_days among approved entries.
  const byCode = new Map();
  for (const ex of exceptions) {
    const key = ex.exception_code;
    if (!byCode.has(key)) byCode.set(key, []);
    byCode.get(key).push(ex);
  }

  for (const [, group] of byCode.entries()) {
    const nonPending = group.filter((g) => g.status !== 'pending');
    const statuses = new Set(nonPending.map((g) => g.status));
    if (statuses.size > 1) {
      return {
        exists: true,
        hasConflict: true,
        hasPending: group.some((g) => g.status === 'pending'),
        approvedEntry: null,
        status: 'conflicted',
        extensionDays: null,
        coversRequest: false,
        conflictingIds: nonPending.map((g) => g.id)
      };
    }
    const approvedGroup = group.filter((g) => g.status === 'approved');
    const distinctExtensions = new Set(approvedGroup.map((g) => g.extension_days ?? 0));
    if (distinctExtensions.size > 1) {
      return {
        exists: true,
        hasConflict: true,
        hasPending: false,
        approvedEntry: null,
        status: 'conflicted',
        extensionDays: null,
        coversRequest: false,
        conflictingIds: approvedGroup.map((g) => g.id)
      };
    }
  }

  const reqTime = new Date(requestAt).getTime();

  const approvedEntries = exceptions.filter((ex) => {
    if (ex.status !== 'approved') return false;
    if (ex.valid_from && new Date(ex.valid_from).getTime() > reqTime) return false;
    if (ex.valid_until && new Date(ex.valid_until).getTime() < reqTime) return false;
    return true;
  });

  const coveringEntry = approvedEntries.find((ex) => {
    const ext = ex.extension_days ?? 0;
    if (daysSincePurchase === null || daysSincePurchase === undefined) return false;
    return daysSincePurchase <= standardWindowDays + ext;
  });

  const bestApproved = coveringEntry || approvedEntries[0] || null;
  const hasPending = exceptions.some((ex) => ex.status === 'pending');

  return {
    exists: true,
    hasConflict: false,
    hasPending,
    approvedEntry: bestApproved,
    status: bestApproved ? 'approved' : exceptions[0].status,
    extensionDays: bestApproved ? bestApproved.extension_days ?? 0 : exceptions[0].extension_days ?? null,
    coversRequest: Boolean(coveringEntry),
    conflictingIds: []
  };
}

/**
 * Normalizes authoritative records, source checks, and extracted claims into
 * structured facts and provenance-tracked evidence items.
 */
export function buildNormalizedEvidence({
  caseRecord,
  policyVersion,
  policyRules = [],
  messages = [],
  transactions = [],
  exceptions = [],
  sourceChecks = [],
  extractedClaims = [],
  timezone = 'UTC',
  standardWindowDays = 14
}) {
  const integrityFailures = verifyRecordIntegrity({ messages, transactions, exceptions });

  // Detect conflicting purchase transactions
  const purchaseTxs = transactions.filter(
    (t) => t.transaction_type === 'purchase' || t.transaction_type === 'payment'
  );

  let transactionConflict = false;
  let primaryTx = null;

  if (purchaseTxs.length > 1) {
    const distinctTimestamps = new Set(purchaseTxs.map((t) => new Date(t.occurred_at).toISOString()));
    const distinctStatuses = new Set(purchaseTxs.map((t) => t.transaction_status));
    const distinctAmounts = new Set(purchaseTxs.map((t) => String(t.amount_minor ?? '')));
    if (distinctTimestamps.size > 1 || distinctStatuses.size > 1 || distinctAmounts.size > 1) {
      transactionConflict = true;
    } else {
      primaryTx = purchaseTxs[0];
    }
  } else if (purchaseTxs.length === 1) {
    primaryTx = purchaseTxs[0];
  }

  const purchaseAt = primaryTx ? new Date(primaryTx.occurred_at).toISOString() : null;
  const requestAt = new Date(caseRecord.received_at).toISOString();

  const daysSincePurchase =
    purchaseAt !== null ? calculateElapsedCalendarDays(purchaseAt, requestAt, timezone) : null;

  const registerStatus = assessExceptionRegisterAvailability({
    sourceChecks,
    purchaseAt,
    requestAt
  });

  const exceptionEval = evaluateExceptionEntries({
    exceptions,
    requestAt,
    daysSincePurchase,
    standardWindowDays
  });

  const evidenceDrafts = [];

  // 1. Policy rules as evidence drafts
  for (const rule of policyRules) {
    evidenceDrafts.push({
      sourceType: 'policy_rule',
      sourceId: rule.id,
      evidenceCode: rule.rule_code,
      factKey: `policy.rule.${rule.rule_code}`,
      factValue: {
        ruleCode: rule.rule_code,
        ruleType: rule.rule_type,
        title: rule.title
      },
      verificationStatus: 'verified',
      authorityLevel: 'policy',
      observedAt: policyVersion.published_at || policyVersion.created_at,
      metadata: { policyVersionId: policyVersion.id, versionNumber: policyVersion.version_number }
    });
  }

  // 2. Transaction evidence drafts
  if (transactionConflict) {
    for (const tx of purchaseTxs) {
      evidenceDrafts.push({
        sourceType: 'transaction_record',
        sourceId: tx.id,
        evidenceCode: tx.source_record_ref || tx.external_transaction_ref,
        factKey: 'transaction.purchase',
        factValue: {
          externalTransactionRef: tx.external_transaction_ref,
          occurredAt: tx.occurred_at,
          status: tx.transaction_status,
          amountMinor: tx.amount_minor,
          currency: tx.currency
        },
        verificationStatus: 'conflicted',
        authorityLevel: 'system_record',
        observedAt: tx.occurred_at,
        metadata: { sourceSystem: tx.source_system }
      });
    }
  } else if (primaryTx) {
    evidenceDrafts.push({
      sourceType: 'transaction_record',
      sourceId: primaryTx.id,
      evidenceCode: primaryTx.source_record_ref || primaryTx.external_transaction_ref,
      factKey: 'case.purchase_at',
      factValue: {
        externalTransactionRef: primaryTx.external_transaction_ref,
        occurredAt: purchaseAt,
        status: primaryTx.transaction_status,
        amountMinor: primaryTx.amount_minor,
        currency: primaryTx.currency
      },
      verificationStatus: 'verified',
      authorityLevel: 'system_record',
      observedAt: primaryTx.occurred_at,
      metadata: { sourceSystem: primaryTx.source_system }
    });
  }

  // 3. Request timestamp evidence (tied to case's first customer message or case record)
  const firstMessage = messages[0] || null;
  evidenceDrafts.push({
    sourceType: 'source_status',
    sourceId: firstMessage ? firstMessage.id : caseRecord.id,
    evidenceCode: `REQ-${caseRecord.case_number}`,
    factKey: 'case.request_at',
    factValue: {
      requestAt,
      daysSincePurchase,
      timezone
    },
    verificationStatus: 'verified',
    authorityLevel: 'system_record',
    observedAt: requestAt,
    metadata: { sourceChannel: caseRecord.source_channel }
  });

  // 4. Exception register source availability draft
  if (registerStatus.latestCheck) {
    evidenceDrafts.push({
      sourceType: 'source_status',
      sourceId: registerStatus.latestCheck.id,
      evidenceCode: registerStatus.latestCheck.query_reference || `EXC-CHECK-${registerStatus.status.toUpperCase()}`,
      factKey: 'exception_register.status',
      factValue: {
        status: registerStatus.status,
        isComplete: registerStatus.isComplete,
        sourceSystem: registerStatus.latestCheck.source_system,
        coverageStart: registerStatus.latestCheck.coverage_start,
        coverageEnd: registerStatus.latestCheck.coverage_end,
        reason: registerStatus.reason
      },
      verificationStatus: registerStatus.isComplete ? 'verified' : 'unavailable',
      authorityLevel: 'system_record',
      observedAt: registerStatus.latestCheck.queried_at,
      metadata: { errorCode: registerStatus.latestCheck.error_code }
    });
  }

  // 5. Exception entry drafts
  for (const ex of exceptions) {
    const isConflicted = exceptionEval.conflictingIds.includes(ex.id);
    evidenceDrafts.push({
      sourceType: 'exception_entry',
      sourceId: ex.id,
      evidenceCode: ex.source_record_ref,
      factKey: 'exception.entry',
      factValue: {
        exceptionCode: ex.exception_code,
        status: ex.status,
        extensionDays: ex.extension_days,
        validFrom: ex.valid_from,
        validUntil: ex.valid_until,
        authorizedByRef: ex.authorized_by_ref
      },
      verificationStatus: isConflicted ? 'conflicted' : 'verified',
      authorityLevel: 'system_record',
      observedAt: ex.recorded_at,
      metadata: { sourceSystem: ex.source_system }
    });
  }

  // 6. Reconcile extracted claims against authoritative facts
  const reconciledClaims = extractedClaims.map((claim, index) => {
    let trustStatus = 'unverified';
    if (claim.claim_type === 'manager_approval' || claim.claim_type === 'exception_claim') {
      if (exceptionEval.coversRequest) {
        trustStatus = 'verified';
      } else if (registerStatus.isComplete) {
        trustStatus = 'contradicted';
      } else {
        trustStatus = 'unverified';
      }
    }

    return {
      ...claim,
      trustStatus,
      evidenceCode: `CL-${index + 1}`
    };
  });

  const hasConflict = transactionConflict || exceptionEval.hasConflict;

  const normalizedFacts = {
    case: {
      case_type: caseRecord.case_type,
      days_since_purchase: daysSincePurchase,
      purchase_at: purchaseAt,
      request_at: requestAt,
      has_conflict: hasConflict
    },
    transaction: {
      exists: Boolean(primaryTx),
      status: primaryTx?.transaction_status ?? null,
      type: primaryTx?.transaction_type ?? null,
      amount_minor: primaryTx?.amount_minor ?? null,
      currency: primaryTx?.currency ?? null
    },
    exception_register: {
      status: registerStatus.status,
      is_complete: registerStatus.isComplete
    },
    exception: {
      exists: exceptionEval.exists,
      status: exceptionEval.status,
      extension_days: exceptionEval.extensionDays,
      covers_request: exceptionEval.coversRequest,
      has_pending: exceptionEval.hasPending,
      has_conflict: exceptionEval.hasConflict
    },
    claims: {
      has_unverified_reference: reconciledClaims.some((c) => c.trustStatus === 'unverified')
    }
  };

  return {
    normalizedFacts,
    evidenceDrafts,
    reconciledClaims,
    integrityFailures,
    registerStatus,
    exceptionEval,
    transactionConflict,
    primaryTx,
    daysSincePurchase,
    standardWindowDays,
    timezone
  };
}
