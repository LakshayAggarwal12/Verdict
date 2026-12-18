import crypto from 'node:crypto';
import { withTransaction } from '../config/database.js';
import { casesRepository } from '../repositories/cases.repository.js';
import { customersRepository } from '../repositories/customers.repository.js';
import { messagesRepository } from '../repositories/messages.repository.js';
import { evidenceRepository } from '../repositories/evidence.repository.js';
import { decisionsRepository } from '../repositories/decisions.repository.js';
import { reviewsRepository } from '../repositories/reviews.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { idempotencyRepository } from '../repositories/idempotency.repository.js';
import { sha256 } from '../utils/crypto.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { formatPaginatedResponse, parsePagination } from '../utils/pagination.js';

function generateCaseNumber() {
  const short = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CASE-${Date.now().toString().slice(-6)}-${short}`;
}

export const casesService = {
  async createCase({ organizationId, userId, payload, idempotencyKey = null, requestMeta = {} }) {
    const requestHash = sha256(payload);

    if (idempotencyKey) {
      const existing = await idempotencyRepository.find(organizationId, 'create_case', idempotencyKey);
      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw new ConflictError('Idempotency key reused with different payload.');
        }
        if (existing.status === 'completed' && existing.response_body) {
          return { replay: true, statusCode: existing.response_status, body: existing.response_body };
        }
      }
    }

    const result = await withTransaction(async (client) => {
      if (idempotencyKey) {
        const reservation = await idempotencyRepository.reserve(
          { organizationId, scope: 'create_case', idempotencyKey, requestHash },
          client
        );
        if (reservation && !reservation.reserved) {
          if (reservation.request_hash !== requestHash) {
            throw new ConflictError('Idempotency key reused with different payload.');
          }
          if (reservation.status === 'completed' && reservation.response_body) {
            return { replay: true, statusCode: reservation.response_status, body: reservation.response_body };
          }
        }
      }

      let customer = null;
      if (payload.customer) {
        customer = await customersRepository.upsertByExternalRef(
          {
            organizationId,
            externalCustomerRef: payload.customer.externalCustomerRef || null,
            displayName: payload.customer.displayName || null,
            email: payload.customer.email || null,
            metadata: payload.customer.metadata || {}
          },
          client
        );
      }

      const caseNumber = payload.caseNumber || generateCaseNumber();
      const receivedAt = payload.receivedAt ? new Date(payload.receivedAt) : new Date();

      const createdCase = await casesRepository.create(
        {
          organizationId,
          caseNumber,
          customerId: customer?.id || null,
          caseType: payload.caseType,
          subject: payload.subject || null,
          status: 'received',
          sourceChannel: payload.sourceChannel,
          receivedAt,
          externalReference: payload.externalReference || null
        },
        client
      );

      const initialMessage = await messagesRepository.create(
        {
          organizationId,
          caseId: createdCase.id,
          senderType: payload.senderType || 'customer',
          body: payload.message,
          receivedAt,
          contentHash: sha256(payload.message),
          metadata: payload.messageMetadata || {}
        },
        client
      );

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId: createdCase.id,
          eventType: 'CASE_CREATED',
          entityType: 'case',
          entityId: createdCase.id,
          afterState: {
            caseNumber: createdCase.case_number,
            caseType: createdCase.case_type,
            status: createdCase.status
          },
          metadata: requestMeta
        },
        client
      );

      const responseBody = {
        case: createdCase,
        customer,
        initialMessage
      };

      if (idempotencyKey) {
        await idempotencyRepository.complete(
          {
            organizationId,
            scope: 'create_case',
            idempotencyKey,
            responseStatus: 201,
            responseBody
          },
          client
        );
      }

      return { replay: false, statusCode: 201, body: responseBody };
    });

    return result;
  },

  async listCases(organizationId, query) {
    const pagination = parsePagination(query);
    const { rows, total } = await casesRepository.list(organizationId, {
      status: query.status,
      caseType: query.caseType,
      sourceChannel: query.sourceChannel,
      search: query.search,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      limit: pagination.limit,
      offset: pagination.offset
    });
    return formatPaginatedResponse(rows, total, pagination);
  },

  async getCaseDetail(organizationId, caseId) {
    const caseRecord = await casesRepository.findById(caseId, organizationId);
    if (!caseRecord) {
      throw new NotFoundError('Case not found.');
    }

    const [
      messages,
      claims,
      evidenceItems,
      sourceChecks,
      currentDecision,
      decisionHistory,
      simulatedActions,
      reviewsRes
    ] = await Promise.all([
      messagesRepository.listByCase(organizationId, caseId),
      evidenceRepository.listClaimsByCase(organizationId, caseId),
      evidenceRepository.listEvidenceItemsByCase(organizationId, caseId),
      evidenceRepository.listSourceChecksByCase(organizationId, caseId),
      decisionsRepository.findCurrentByCase(organizationId, caseId),
      decisionsRepository.listByCase(organizationId, caseId),
      decisionsRepository.listSimulatedActionsByCase(organizationId, caseId),
      reviewsRepository.list(organizationId, { caseId, limit: 50, offset: 0 })
    ]);

    let citedEvidence = [];
    if (currentDecision) {
      citedEvidence = await decisionsRepository.listEvidenceForDecision(currentDecision.id);
    }

    return {
      case: caseRecord,
      messages,
      claims,
      evidenceItems,
      sourceChecks,
      currentDecision: currentDecision
        ? {
            ...currentDecision,
            citedEvidence
          }
        : null,
      decisionHistory,
      simulatedActions,
      reviews: reviewsRes.rows
    };
  },

  async appendMessage({ organizationId, userId, caseId, payload, requestMeta = {} }) {
    const existingCase = await casesRepository.findById(caseId, organizationId);
    if (!existingCase) {
      throw new NotFoundError('Case not found.');
    }

    return withTransaction(async (client) => {
      const msg = await messagesRepository.create(
        {
          organizationId,
          caseId,
          senderType: payload.senderType,
          body: payload.body,
          receivedAt: payload.receivedAt ? new Date(payload.receivedAt) : new Date(),
          contentHash: sha256(payload.body),
          metadata: payload.metadata || {}
        },
        client
      );

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId,
          eventType: 'MESSAGE_INGESTED',
          entityType: 'customer_message',
          entityId: msg.id,
          afterState: { senderType: msg.sender_type, contentHash: msg.content_hash },
          metadata: requestMeta
        },
        client
      );

      return msg;
    });
  },

  async getCurrentDecision(organizationId, caseId) {
    const caseRecord = await casesRepository.findById(caseId, organizationId);
    if (!caseRecord) {
      throw new NotFoundError('Case not found.');
    }
    const decision = await decisionsRepository.findCurrentByCase(organizationId, caseId);
    if (!decision) {
      throw new NotFoundError('No evaluation decision exists for this case yet.');
    }
    const citedEvidence = await decisionsRepository.listEvidenceForDecision(decision.id);

    return {
      case_id: caseRecord.case_number,
      decision: decision.decision,
      reason_code: decision.reason_code,
      evidence_ids: citedEvidence.map((e) => e.evidence_code),
      missing_fields: decision.missing_fields,
      explanation: decision.explanation,
      decision_id: decision.id,
      sequence_number: decision.sequence_number,
      policy_version_id: decision.policy_version_id,
      engine_version: decision.engine_version,
      evaluated_at: decision.evaluated_at,
      cited_evidence: citedEvidence
    };
  },

  async getTimeline(organizationId, caseId) {
    const caseRecord = await casesRepository.findById(caseId, organizationId);
    if (!caseRecord) {
      throw new NotFoundError('Case not found.');
    }
    const [auditEvents, messages, sourceChecks, decisions, simulatedActions] = await Promise.all([
      auditRepository.listByCase(organizationId, caseId),
      messagesRepository.listByCase(organizationId, caseId),
      evidenceRepository.listSourceChecksByCase(organizationId, caseId),
      decisionsRepository.listByCase(organizationId, caseId),
      decisionsRepository.listSimulatedActionsByCase(organizationId, caseId)
    ]);

    return {
      case: caseRecord,
      auditEvents,
      messages,
      sourceChecks,
      decisions,
      simulatedActions
    };
  }
};
