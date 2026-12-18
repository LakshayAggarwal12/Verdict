import { withTransaction } from '../config/database.js';
import { customersRepository } from '../repositories/customers.repository.js';
import { recordsRepository } from '../repositories/records.repository.js';
import { casesRepository } from '../repositories/cases.repository.js';
import { evidenceRepository } from '../repositories/evidence.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { sha256 } from '../utils/crypto.js';
import { NotFoundError } from '../utils/errors.js';
import { formatPaginatedResponse, parsePagination } from '../utils/pagination.js';

export const recordsService = {
  async importTransactions({ organizationId, userId, records, requestMeta = {} }) {
    return withTransaction(async (client) => {
      let insertedCount = 0;
      let duplicateCount = 0;
      const savedRecords = [];

      for (const item of records) {
        let customerId = null;
        if (item.externalCustomerRef) {
          const customer = await customersRepository.upsertByExternalRef(
            {
              organizationId,
              externalCustomerRef: item.externalCustomerRef
            },
            client
          );
          customerId = customer.id;
        }

        const rawPayload = item.rawPayload || item;
        const contentHash = sha256(rawPayload);

        const row = await recordsRepository.upsertTransaction(
          {
            organizationId,
            customerId,
            externalTransactionRef: item.externalTransactionRef,
            transactionType: item.transactionType,
            transactionStatus: item.transactionStatus,
            amountMinor: item.amountMinor ?? null,
            currency: item.currency ?? null,
            occurredAt: new Date(item.occurredAt),
            productRef: item.productRef ?? null,
            sourceSystem: item.sourceSystem,
            sourceRecordRef: item.sourceRecordRef,
            rawPayload,
            contentHash
          },
          client
        );

        if (row.inserted) insertedCount++;
        else duplicateCount++;
        savedRecords.push(row);
      }

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          eventType: 'TRANSACTIONS_IMPORTED',
          entityType: 'transaction_record',
          afterState: { total: records.length, insertedCount, duplicateCount },
          metadata: requestMeta
        },
        client
      );

      return { insertedCount, duplicateCount, records: savedRecords };
    });
  },

  async listTransactions(organizationId, query) {
    const pagination = parsePagination(query);
    const { rows, total } = await recordsRepository.listTransactions(organizationId, {
      customerId: query.customerId,
      externalTransactionRef: query.externalTransactionRef,
      transactionType: query.transactionType,
      transactionStatus: query.transactionStatus,
      limit: pagination.limit,
      offset: pagination.offset
    });
    return formatPaginatedResponse(rows, total, pagination);
  },

  async importExceptions({ organizationId, userId, records, requestMeta = {} }) {
    return withTransaction(async (client) => {
      let insertedCount = 0;
      let duplicateCount = 0;
      const savedRecords = [];

      for (const item of records) {
        let customerId = null;
        if (item.externalCustomerRef) {
          const customer = await customersRepository.upsertByExternalRef(
            {
              organizationId,
              externalCustomerRef: item.externalCustomerRef
            },
            client
          );
          customerId = customer.id;
        }

        let transactionRecordId = null;
        if (item.externalTransactionRef) {
          const tx = await recordsRepository.findTransactionByExternalRef(
            organizationId,
            item.externalTransactionRef,
            client
          );
          if (tx) {
            transactionRecordId = tx.id;
          }
        }

        const rawPayload = item.rawPayload || item;
        const contentHash = sha256(rawPayload);

        const row = await recordsRepository.upsertException(
          {
            organizationId,
            customerId,
            transactionRecordId,
            exceptionCode: item.exceptionCode,
            status: item.status,
            extensionDays: item.extensionDays ?? null,
            validFrom: item.validFrom ? new Date(item.validFrom) : null,
            validUntil: item.validUntil ? new Date(item.validUntil) : null,
            authorizedByRef: item.authorizedByRef ?? null,
            sourceSystem: item.sourceSystem,
            sourceRecordRef: item.sourceRecordRef,
            recordedAt: new Date(item.recordedAt),
            rawPayload,
            contentHash
          },
          client
        );

        if (row.inserted) insertedCount++;
        else duplicateCount++;
        savedRecords.push(row);
      }

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          eventType: 'EXCEPTIONS_IMPORTED',
          entityType: 'exception_entry',
          afterState: { total: records.length, insertedCount, duplicateCount },
          metadata: requestMeta
        },
        client
      );

      return { insertedCount, duplicateCount, records: savedRecords };
    });
  },

  async listExceptions(organizationId, query) {
    const pagination = parsePagination(query);
    const { rows, total } = await recordsRepository.listExceptions(organizationId, {
      customerId: query.customerId,
      transactionRecordId: query.transactionRecordId,
      status: query.status,
      exceptionCode: query.exceptionCode,
      limit: pagination.limit,
      offset: pagination.offset
    });
    return formatPaginatedResponse(rows, total, pagination);
  },

  async recordSourceCheck({ organizationId, userId, payload, requestMeta = {} }) {
    const existingCase = await casesRepository.findById(payload.caseId, organizationId);
    if (!existingCase) {
      throw new NotFoundError('Case not found.');
    }

    return withTransaction(async (client) => {
      const check = await evidenceRepository.createSourceCheck(
        {
          organizationId,
          caseId: payload.caseId,
          sourceType: payload.sourceType,
          sourceSystem: payload.sourceSystem,
          status: payload.status,
          queriedAt: payload.queriedAt ? new Date(payload.queriedAt) : new Date(),
          coverageStart: payload.coverageStart ? new Date(payload.coverageStart) : null,
          coverageEnd: payload.coverageEnd ? new Date(payload.coverageEnd) : null,
          queryReference: payload.queryReference ?? null,
          errorCode: payload.errorCode ?? null,
          metadata: payload.metadata || {}
        },
        client
      );

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId: payload.caseId,
          eventType: 'SOURCE_CHECK_RECORDED',
          entityType: 'evidence_source',
          entityId: check.id,
          afterState: {
            sourceType: check.source_type,
            sourceSystem: check.source_system,
            status: check.status
          },
          metadata: requestMeta
        },
        client
      );

      return check;
    });
  }
};
