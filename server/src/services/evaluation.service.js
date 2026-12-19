import { withTransaction } from '../config/database.js';
import { logger } from '../config/logger.js';
import {
  DECISION_TO_SIMULATED_ACTION,
  ENGINE_VERSION
} from '../constants/enums.js';
import { casesRepository } from '../repositories/cases.repository.js';
import { messagesRepository } from '../repositories/messages.repository.js';
import { policiesRepository } from '../repositories/policies.repository.js';
import { recordsRepository } from '../repositories/records.repository.js';
import { evidenceRepository } from '../repositories/evidence.repository.js';
import { decisionsRepository } from '../repositories/decisions.repository.js';
import { reviewsRepository } from '../repositories/reviews.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { idempotencyRepository } from '../repositories/idempotency.repository.js';
import { extractClaimsFromMessage } from '../ai/claimExtractor.js';
import { buildNormalizedEvidence } from '../evidence-engine/evidenceNormalizer.js';
import { evaluatePolicyDecision } from '../decision-engine/decisionEvaluator.js';
import { decisionOutputSchema } from '../decision-engine/decisionOutputSchema.js';
import { sha256 } from '../utils/crypto.js';
import { ConflictError, DomainValidationError, NotFoundError } from '../utils/errors.js';

export const evaluationService = {
  async evaluateCase({
    organizationId,
    userId = null,
    caseId,
    options = {},
    idempotencyKey = null,
    requestMeta = {}
  }) {
    const requestHash = sha256({ caseId, options });

    if (idempotencyKey) {
      const existing = await idempotencyRepository.find(
        organizationId,
        `evaluate_case:${caseId}`,
        idempotencyKey
      );
      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw new ConflictError('Idempotency key reused with different evaluation parameters.');
        }
        if (existing.status === 'completed' && existing.response_body) {
          return { replay: true, statusCode: existing.response_status, body: existing.response_body };
        }
      }
    }

    const caseRecord = await casesRepository.findById(caseId, organizationId);
    if (!caseRecord) {
      throw new NotFoundError('Case not found.');
    }

    const eventAt = options.eventAt ? new Date(options.eventAt) : new Date(caseRecord.received_at);

    // 1. Resolve policy version
    let selectedPolicyVersion = null;
    let policyRules = [];
    let policyVersionAmbiguous = false;
    let policyAmbiguityReason = null;

    if (options.policyVersionId) {
      const explicitVersion = await policiesRepository.findVersionById(
        options.policyVersionId,
        organizationId
      );
      if (!explicitVersion) {
        throw new NotFoundError('Specified policy version not found.');
      }
      if (explicitVersion.status !== 'published') {
        throw new DomainValidationError('Only published policy versions can be used for evaluation.');
      }
      selectedPolicyVersion = explicitVersion;
    } else {
      const effectiveVersions = await policiesRepository.findPublishedEffectiveVersions(
        organizationId,
        eventAt,
        options.policyCode || null
      );

      if (effectiveVersions.length === 0) {
        throw new DomainValidationError(
          'No published policy version is effective at the case event timestamp.'
        );
      }

      if (effectiveVersions.length > 1) {
        policyVersionAmbiguous = true;
        policyAmbiguityReason = `Multiple published policy versions (${effectiveVersions
          .map((v) => `${v.policy_code} v${v.version_number}`)
          .join(', ')}) overlap at ${eventAt.toISOString()}.`;
      }
      selectedPolicyVersion = effectiveVersions[0];
    }

    policyRules = await policiesRepository.listRulesByVersion(
      selectedPolicyVersion.id,
      organizationId,
      { activeOnly: true }
    );

    // 2. Load messages, source checks, transactions, and exceptions
    const [messages, sourceChecks] = await Promise.all([
      messagesRepository.listByCase(organizationId, caseId),
      evidenceRepository.listSourceChecksByCase(organizationId, caseId)
    ]);

    // 3. Extract claims from customer messages (never inside DB transaction)
    const customerMessages = messages.filter((m) => m.sender_type === 'customer');
    const extractedClaimsWithMessage = [];
    const referencedIds = new Set();
    const referencedIdMessageMap = new Map();
    if (caseRecord.external_reference) {
      referencedIds.add(caseRecord.external_reference);
      if (customerMessages[0]?.id) {
        referencedIdMessageMap.set(caseRecord.external_reference, customerMessages[0].id);
      }
    }

    const extractionLogs = [];
    for (const msg of customerMessages) {
      const { extraction, meta } = await extractClaimsFromMessage(msg.body, {
        useLlm: options.useLlmExtraction !== false
      });
      extractionLogs.push({ messageId: msg.id, ...meta });

      for (const ref of extraction.referenced_ids || []) {
        referencedIds.add(ref);
        if (!referencedIdMessageMap.has(ref)) {
          referencedIdMessageMap.set(ref, msg.id);
        }
      }
      for (const claim of extraction.claims || []) {
        extractedClaimsWithMessage.push({
          ...claim,
          customerMessageId: msg.id
        });
      }
    }

    // 4. Resolve authoritative transactions & exceptions (enforcing customer ownership)
    const transactionsMap = new Map();
    const mismatchedReferences = [];
    for (const ref of referencedIds) {
      const tx = await recordsRepository.findTransactionByExternalRef(organizationId, ref);
      if (!tx) continue;

      if (caseRecord.customer_id && tx.customer_id !== caseRecord.customer_id) {
        mismatchedReferences.push({
          referencedId: ref,
          customerMessageId: referencedIdMessageMap.get(ref) || customerMessages[0]?.id || null
        });
        continue;
      }

      transactionsMap.set(tx.id, tx);
    }
    if (transactionsMap.size === 0 && caseRecord.customer_id && mismatchedReferences.length === 0) {
      const { rows } = await recordsRepository.listTransactions(organizationId, {
        customerId: caseRecord.customer_id,
        transactionType: 'purchase',
        limit: 10,
        offset: 0
      });
      for (const tx of rows) {
        transactionsMap.set(tx.id, tx);
      }
    }
    const transactions = Array.from(transactionsMap.values());

    const exceptionsMap = new Map();
    if (transactions.length > 0) {
      for (const tx of transactions) {
        const matched = await recordsRepository.findMatchingExceptions(organizationId, {
          customerId: caseRecord.customer_id || tx.customer_id,
          transactionRecordId: tx.id
        });
        for (const ex of matched) {
          exceptionsMap.set(ex.id, ex);
        }
      }
    } else if (caseRecord.customer_id) {
      const matched = await recordsRepository.findMatchingExceptions(organizationId, {
        customerId: caseRecord.customer_id
      });
      for (const ex of matched) {
        exceptionsMap.set(ex.id, ex);
      }
    }
    const exceptions = Array.from(exceptionsMap.values());

    const policyMeta = selectedPolicyVersion.metadata || {};
    const timezone = policyMeta.timezone || 'UTC';
    const standardWindowDays = Number.isFinite(policyMeta.standardWindowDays)
      ? policyMeta.standardWindowDays
      : 14;

    // 5. Normalize evidence & reconcile claims
    const normalized = buildNormalizedEvidence({
      caseRecord,
      policyVersion: selectedPolicyVersion,
      policyRules,
      messages,
      transactions,
      exceptions,
      sourceChecks,
      extractedClaims: extractedClaimsWithMessage,
      mismatchedReferences,
      timezone,
      standardWindowDays
    });

    const startTime = Date.now();

    // 6. Persist evaluation atomically in a single PostgreSQL transaction
    const responseBody = await withTransaction(async (client) => {
      if (idempotencyKey) {
        const reservation = await idempotencyRepository.reserve(
          {
            organizationId,
            scope: `evaluate_case:${caseId}`,
            idempotencyKey,
            requestHash
          },
          client
        );
        if (reservation && !reservation.reserved && reservation.status === 'completed') {
          return {
            replay: true,
            statusCode: reservation.response_status,
            body: reservation.response_body
          };
        }
      }

      await casesRepository.updateStatus(caseId, organizationId, 'processing', {}, client);

      // Log extraction failures if any occurred
      for (const extLog of extractionLogs) {
        if (extLog.extractionFailed) {
          await auditRepository.create(
            {
              organizationId,
              actorUserId: userId,
              caseId,
              eventType: 'CLAIM_EXTRACTION_FAILED',
              entityType: 'customer_message',
              entityId: extLog.messageId,
              metadata: {
                provider: extLog.provider,
                model: extLog.model,
                promptVersion: extLog.promptVersion,
                error: extLog.error
              }
            },
            client
          );
        }
      }

      // Persist claims and create evidence items for each claim
      const persistedClaims = [];
      const persistedEvidenceItems = [];

      for (const claim of normalized.reconciledClaims) {
        const savedClaim = await evidenceRepository.createClaim(
          {
            organizationId,
            caseId,
            customerMessageId: claim.customerMessageId,
            claimType: claim.claim_type,
            subject: claim.subject || null,
            predicate: claim.predicate,
            claimedValue: claim.claimed_value,
            quotedText: claim.quoted_text,
            confidence: claim.confidence,
            trustStatus: claim.trustStatus
          },
          client
        );
        persistedClaims.push(savedClaim);

        const claimEvidence = await evidenceRepository.createEvidenceItem(
          {
            organizationId,
            caseId,
            sourceType: 'customer_claim',
            sourceId: savedClaim.id,
            evidenceCode: claim.evidenceCode,
            factKey: `claim.${claim.claim_type}`,
            factValue: {
              claimedValue: claim.claimed_value,
              quotedText: claim.quoted_text,
              confidence: claim.confidence
            },
            verificationStatus:
              claim.trustStatus === 'verified'
                ? 'verified'
                : claim.trustStatus === 'contradicted'
                  ? 'contradicted'
                  : 'unverified',
            authorityLevel: 'requester',
            observedAt: new Date(),
            metadata: { customerMessageId: claim.customerMessageId }
          },
          client
        );
        persistedEvidenceItems.push(claimEvidence);
      }

      // Persist authoritative evidence items
      for (const draft of normalized.evidenceDrafts) {
        const savedItem = await evidenceRepository.createEvidenceItem(
          {
            organizationId,
            caseId,
            ...draft
          },
          client
        );
        persistedEvidenceItems.push(savedItem);
      }

      // Run pure deterministic policy engine
      const decisionResult = evaluatePolicyDecision({
        caseId: caseRecord.id,
        caseNumber: caseRecord.case_number,
        caseType: caseRecord.case_type,
        policyVersionId: selectedPolicyVersion.id,
        policyVersionAmbiguous,
        policyAmbiguityReason,
        integrityFailures: normalized.integrityFailures,
        facts: normalized.normalizedFacts,
        rules: policyRules,
        evidenceItems: persistedEvidenceItems,
        claims: normalized.reconciledClaims
      });

      // Lock latest decision for monotonic sequence_number & superseding
      const latestDecision = await decisionsRepository.getLatestDecisionForUpdate(
        organizationId,
        caseId,
        client
      );
      const nextSequence = latestDecision ? latestDecision.sequence_number + 1 : 1;

      if (latestDecision?.is_current) {
        await decisionsRepository.markPreviousNotCurrent(organizationId, caseId, client);
      }

      const inputSnapshot = {
        caseId: caseRecord.id,
        caseNumber: caseRecord.case_number,
        caseType: caseRecord.case_type,
        policyVersionId: selectedPolicyVersion.id,
        policyCode: selectedPolicyVersion.policy_code,
        policyVersionNumber: selectedPolicyVersion.version_number,
        timezone,
        standardWindowDays,
        facts: normalized.normalizedFacts,
        claims: normalized.reconciledClaims,
        extractionMeta: extractionLogs
      };

      const savedDecision = await decisionsRepository.create(
        {
          organizationId,
          caseId,
          sequenceNumber: nextSequence,
          decision: decisionResult.decision,
          reasonCode: decisionResult.reason_code,
          explanation: decisionResult.explanation,
          missingFields: decisionResult.missing_fields,
          decisiveRuleId: decisionResult.decisive_rule_id,
          policyVersionId: selectedPolicyVersion.id,
          engineVersion: ENGINE_VERSION,
          inputSnapshot,
          evaluatedAt: new Date(),
          supersedesDecisionId: latestDecision ? latestDecision.id : null,
          isCurrent: true
        },
        client
      );

      for (const link of decisionResult.evidence_links) {
        await decisionsRepository.linkEvidence(
          {
            decisionId: savedDecision.id,
            evidenceItemId: link.evidenceItemId,
            role: link.role,
            explanation: link.explanation
          },
          client
        );
      }

      const actionType = DECISION_TO_SIMULATED_ACTION[savedDecision.decision];
      const simulatedAction = await decisionsRepository.createSimulatedAction(
        {
          organizationId,
          caseId,
          decisionId: savedDecision.id,
          actionType,
          status: 'simulated',
          payload: {
            caseNumber: caseRecord.case_number,
            decision: savedDecision.decision,
            reasonCode: savedDecision.reason_code,
            missingFields: savedDecision.missing_fields,
            simulatedOnly: true
          }
        },
        client
      );

      let createdReview = null;
      if (savedDecision.decision === 'escalate') {
        createdReview = await reviewsRepository.create(
          {
            organizationId,
            caseId,
            decisionId: savedDecision.id,
            status: 'open'
          },
          client
        );
        await casesRepository.updateStatus(caseId, organizationId, 'under_review', {}, client);
      } else {
        await casesRepository.updateStatus(caseId, organizationId, 'decided', {}, client);
      }

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId,
          eventType: 'CASE_EVALUATED',
          entityType: 'decision',
          entityId: savedDecision.id,
          beforeState: latestDecision ? { priorDecisionId: latestDecision.id } : null,
          afterState: {
            decision: savedDecision.decision,
            reasonCode: savedDecision.reason_code,
            sequenceNumber: savedDecision.sequence_number,
            simulatedActionId: simulatedAction.id
          },
          metadata: {
            ...requestMeta,
            engineVersion: ENGINE_VERSION,
            policyVersionId: selectedPolicyVersion.id,
            latencyMs: Date.now() - startTime
          }
        },
        client
      );

      const output = {
        case_id: caseRecord.case_number,
        decision: savedDecision.decision,
        reason_code: savedDecision.reason_code,
        evidence_ids: decisionResult.evidence_links.map((l) => l.evidenceCode),
        missing_fields: savedDecision.missing_fields,
        explanation: savedDecision.explanation,
        decision_id: savedDecision.id,
        sequence_number: savedDecision.sequence_number,
        policy_version_id: savedDecision.policy_version_id,
        engine_version: savedDecision.engine_version,
        evaluated_at: savedDecision.evaluated_at,
        simulated_action: {
          id: simulatedAction.id,
          action_type: simulatedAction.action_type,
          status: simulatedAction.status,
          external_side_effect: simulatedAction.external_side_effect
        },
        ...(createdReview ? { review_id: createdReview.id } : {})
      };

      // Validate strict output contract
      decisionOutputSchema.parse(output);

      if (idempotencyKey) {
        await idempotencyRepository.complete(
          {
            organizationId,
            scope: `evaluate_case:${caseId}`,
            idempotencyKey,
            responseStatus: 200,
            responseBody: output
          },
          client
        );
      }

      logger.info(
        {
          organizationId,
          caseId,
          decision: savedDecision.decision,
          reasonCode: savedDecision.reason_code,
          engineVersion: ENGINE_VERSION,
          policyVersionId: selectedPolicyVersion.id
        },
        'Case evaluation completed'
      );

      return { replay: false, statusCode: 200, body: output };
    });

    return responseBody;
  }
};
