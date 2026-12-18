import { z } from 'zod';
import {
  EVIDENCE_SOURCE_CHECK_TYPES,
  EXCEPTION_STATUSES,
  SOURCE_AVAILABILITY_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES
} from '../constants/enums.js';

const transactionImportItemSchema = z
  .object({
    externalCustomerRef: z.string().min(1).max(120).optional(),
    externalTransactionRef: z.string().min(1).max(120),
    transactionType: z.enum(TRANSACTION_TYPES),
    transactionStatus: z.enum(TRANSACTION_STATUSES),
    amountMinor: z.number().int().optional(),
    currency: z.string().length(3).toUpperCase().optional(),
    occurredAt: z.string().datetime({ offset: true }),
    productRef: z.string().min(1).max(120).optional(),
    sourceSystem: z.string().min(1).max(100),
    sourceRecordRef: z.string().min(1).max(160),
    rawPayload: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export const importTransactionsSchema = z
  .object({
    records: z.array(transactionImportItemSchema).min(1).max(500)
  })
  .strict();

export const listTransactionsQuerySchema = z.object({
  customerId: z.string().uuid().optional(),
  externalTransactionRef: z.string().min(1).max(120).optional(),
  transactionType: z.enum(TRANSACTION_TYPES).optional(),
  transactionStatus: z.enum(TRANSACTION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

const exceptionImportItemSchema = z
  .object({
    externalCustomerRef: z.string().min(1).max(120).optional(),
    externalTransactionRef: z.string().min(1).max(120).optional(),
    exceptionCode: z.string().min(1).max(100),
    status: z.enum(EXCEPTION_STATUSES),
    extensionDays: z.number().int().min(0).max(3650).nullable().optional(),
    validFrom: z.string().datetime({ offset: true }).nullable().optional(),
    validUntil: z.string().datetime({ offset: true }).nullable().optional(),
    authorizedByRef: z.string().min(1).max(120).nullable().optional(),
    sourceSystem: z.string().min(1).max(100),
    sourceRecordRef: z.string().min(1).max(160),
    recordedAt: z.string().datetime({ offset: true }),
    rawPayload: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export const importExceptionsSchema = z
  .object({
    records: z.array(exceptionImportItemSchema).min(1).max(500)
  })
  .strict();

export const listExceptionsQuerySchema = z.object({
  customerId: z.string().uuid().optional(),
  transactionRecordId: z.string().uuid().optional(),
  status: z.enum(EXCEPTION_STATUSES).optional(),
  exceptionCode: z.string().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

export const recordSourceCheckSchema = z
  .object({
    caseId: z.string().uuid(),
    sourceType: z.enum(EVIDENCE_SOURCE_CHECK_TYPES),
    sourceSystem: z.string().min(1).max(100),
    status: z.enum(SOURCE_AVAILABILITY_STATUSES),
    queriedAt: z.string().datetime({ offset: true }).optional(),
    coverageStart: z.string().datetime({ offset: true }).nullable().optional(),
    coverageEnd: z.string().datetime({ offset: true }).nullable().optional(),
    queryReference: z.string().min(1).max(160).nullable().optional(),
    errorCode: z.string().min(1).max(100).nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict();
