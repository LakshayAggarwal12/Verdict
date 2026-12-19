import { z } from 'zod';
import { POLICY_DOCUMENT_STATUSES } from '../constants/enums.js';
import { isValidTimezone } from '../utils/date.js';
import { policyRuleInputSchema } from './ruleDsl.validator.js';

export const policyIdParamSchema = z.object({
  policyId: z.string().uuid()
});

export const policyVersionParamSchema = z.object({
  policyId: z.string().uuid(),
  versionId: z.string().uuid()
});

export const createPolicySchema = z
  .object({
    policyCode: z.string().min(2).max(80).regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(2).max(200),
    description: z.string().max(4000).optional()
  })
  .strict();

export const listPoliciesQuerySchema = z.object({
  status: z.enum(POLICY_DOCUMENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

export const createPolicyVersionSchema = z
  .object({
    effectiveFrom: z.string().datetime({ offset: true }),
    effectiveTo: z.string().datetime({ offset: true }).nullable().optional(),
    sourceText: z.string().min(1).max(50000),
    metadata: z
      .object({
        timezone: z
          .string()
          .refine(isValidTimezone, { message: 'Invalid IANA timezone' })
          .optional(),
        dayCountConvention: z.enum(['calendar_days']).optional(),
        standardWindowDays: z.number().int().min(0).max(3650).optional()
      })
      .passthrough()
      .optional(),
    rules: z.array(policyRuleInputSchema).min(1)
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.effectiveTo && new Date(val.effectiveTo) <= new Date(val.effectiveFrom)) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveTo'],
        message: 'effectiveTo must be strictly after effectiveFrom'
      });
    }
  });

export const publishPolicyVersionSchema = z
  .object({
    allowOverlap: z.boolean().optional().default(false)
  })
  .strict()
  .default({ allowOverlap: false });
