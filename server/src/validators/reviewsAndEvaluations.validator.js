import { z } from 'zod';
import { DECISIONS, REVIEW_RESOLUTIONS, REVIEW_STATUSES } from '../constants/enums.js';

export const reviewIdParamSchema = z.object({
  reviewId: z.string().uuid()
});

export const listReviewsQuerySchema = z.object({
  status: z.enum(REVIEW_STATUSES).optional(),
  assignedTo: z.string().uuid().optional(),
  caseId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

export const assignReviewSchema = z
  .object({
    assignedTo: z.string().uuid()
  })
  .strict();

export const resolveReviewSchema = z
  .object({
    resolution: z.enum(REVIEW_RESOLUTIONS),
    reviewerNotes: z.string().min(1).max(4000).optional(),
    dismiss: z.boolean().default(false)
  })
  .strict();

export const addReviewNoteSchema = z
  .object({
    note: z.string().min(1).max(4000)
  })
  .strict();

export const suiteIdParamSchema = z.object({
  suiteId: z.string().uuid()
});

export const runIdParamSchema = z.object({
  runId: z.string().uuid()
});

export const createSuiteSchema = z
  .object({
    name: z.string().min(2).max(160),
    description: z.string().max(4000).optional()
  })
  .strict();

export const addSuiteCasesSchema = z
  .object({
    cases: z
      .array(
        z
          .object({
            caseId: z.string().uuid(),
            pairGroup: z.string().min(1).max(100).nullable().optional(),
            expectedDecision: z.enum(DECISIONS),
            expectedReasonCode: z.string().min(1).max(120).nullable().optional(),
            weight: z.number().positive().max(1000).default(1)
          })
          .strict()
      )
      .min(1)
      .max(200)
  })
  .strict();
