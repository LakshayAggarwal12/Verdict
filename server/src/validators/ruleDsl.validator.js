import { z } from 'zod';
import {
  ALLOWED_RULE_FACTS,
  ALLOWED_RULE_OPERATORS,
  DECISIONS,
  POLICY_RULE_TYPES
} from '../constants/enums.js';

const leafConditionSchema = z
  .object({
    fact: z.enum(ALLOWED_RULE_FACTS),
    operator: z.enum(ALLOWED_RULE_OPERATORS),
    value: z.union([
      z.string(),
      z.number(),
      z.boolean(),
      z.null(),
      z.array(z.union([z.string(), z.number(), z.boolean()]))
    ]).optional()
  })
  .strict()
  .superRefine((val, ctx) => {
    const needsNoValue = val.operator === 'exists' || val.operator === 'is_missing';
    if (!needsNoValue && val.value === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: `Operator "${val.operator}" requires a value`
      });
    }
    if ((val.operator === 'in' || val.operator === 'not_in') && !Array.isArray(val.value)) {
      ctx.addIssue({
        code: 'custom',
        message: `Operator "${val.operator}" requires an array value`
      });
    }
  });

export const ruleConditionSchema = z.lazy(() =>
  z.union([
    z.object({ all: z.array(ruleConditionSchema).min(1) }).strict(),
    z.object({ any: z.array(ruleConditionSchema).min(1) }).strict(),
    z.object({ not: ruleConditionSchema }).strict(),
    leafConditionSchema
  ])
);

export const ruleEffectSchema = z
  .object({
    decision: z.enum(DECISIONS),
    reasonCode: z.string().min(1).max(120),
    explanation: z.string().min(1).max(1000).optional(),
    missingFields: z.array(z.string().min(1)).optional()
  })
  .strict();

export const policyRuleInputSchema = z
  .object({
    ruleCode: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(1).max(200),
    description: z.string().min(1).max(2000),
    ruleType: z.enum(POLICY_RULE_TYPES),
    priority: z.number().int().min(1).max(10000).default(100),
    condition: ruleConditionSchema,
    effect: ruleEffectSchema,
    isActive: z.boolean().default(true)
  })
  .strict();
