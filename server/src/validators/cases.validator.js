import { z } from 'zod';
import { CASE_STATUSES, MESSAGE_SENDER_TYPES, SOURCE_CHANNELS } from '../constants/enums.js';

export const caseIdParamSchema = z.object({
  caseId: z.string().uuid()
});

export const createCaseSchema = z
  .object({
    caseNumber: z.string().min(2).max(40).optional(),
    caseType: z.enum(['refund_request', 'return_request', 'chargeback_dispute', 'general_policy']).default('refund_request'),
    subject: z.string().min(1).max(240).optional(),
    sourceChannel: z.enum(SOURCE_CHANNELS).default('api'),
    receivedAt: z.string().datetime({ offset: true }).optional(),
    externalReference: z.string().min(1).max(120).optional(),
    customer: z
      .object({
        externalCustomerRef: z.string().min(1).max(120).optional(),
        displayName: z.string().min(1).max(160).optional(),
        email: z.string().email().optional(),
        metadata: z.record(z.string(), z.unknown()).optional()
      })
      .strict()
      .optional(),
    message: z.string().min(1).max(10000),
    senderType: z.enum(MESSAGE_SENDER_TYPES).default('customer'),
    messageMetadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export const appendMessageSchema = z
  .object({
    senderType: z.enum(MESSAGE_SENDER_TYPES).default('customer'),
    body: z.string().min(1).max(10000),
    receivedAt: z.string().datetime({ offset: true }).optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export const evaluateCaseSchema = z
  .object({
    policyCode: z.string().min(1).max(80).optional(),
    policyVersionId: z.string().uuid().optional(),
    eventAt: z.string().datetime({ offset: true }).optional(),
    useLlmExtraction: z.boolean().default(true)
  })
  .strict()
  .default({});

export const listCasesQuerySchema = z.object({
  status: z.enum(CASE_STATUSES).optional(),
  caseType: z.string().min(1).max(80).optional(),
  sourceChannel: z.enum(SOURCE_CHANNELS).optional(),
  search: z.string().min(1).max(120).optional(),
  sortBy: z.enum(['received_at', 'created_at', 'updated_at', 'case_number', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});
