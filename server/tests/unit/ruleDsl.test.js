import { policyRuleInputSchema } from '../../src/validators/ruleDsl.validator.js';
import { evaluateCondition } from '../../src/decision-engine/ruleDslEvaluator.js';

describe('Rule DSL validator and evaluator', () => {
  test('accepts valid structured rule DSL', () => {
    const parsed = policyRuleInputSchema.safeParse({
      ruleCode: 'REFUND_WINDOW_14',
      title: '14-day standard window',
      description: 'Approve within 14 days',
      ruleType: 'eligibility',
      priority: 10,
      condition: {
        all: [
          { fact: 'transaction.status', operator: 'equals', value: 'completed' },
          { fact: 'case.days_since_purchase', operator: 'less_than_or_equal', value: 14 }
        ]
      },
      effect: {
        decision: 'approve',
        reasonCode: 'WITHIN_STANDARD_WINDOW'
      }
    });
    expect(parsed.success).toBe(true);
  });

  test('rejects disallowed fact keys and operators', () => {
    const badFact = policyRuleInputSchema.safeParse({
      ruleCode: 'BAD_1',
      title: 'Bad fact',
      description: 'Should fail',
      ruleType: 'eligibility',
      condition: { fact: 'process.env.SECRET', operator: 'equals', value: '1' },
      effect: { decision: 'approve', reasonCode: 'X' }
    });
    expect(badFact.success).toBe(false);

    const badOp = policyRuleInputSchema.safeParse({
      ruleCode: 'BAD_2',
      title: 'Bad op',
      description: 'Should fail',
      ruleType: 'eligibility',
      condition: { fact: 'case.days_since_purchase', operator: 'eval', value: '1' },
      effect: { decision: 'approve', reasonCode: 'X' }
    });
    expect(badOp.success).toBe(false);
  });

  test('evaluates all/any/not/in/exists/is_missing operators deterministically', () => {
    const facts = {
      case: { days_since_purchase: 21, purchase_at: '2026-01-01T10:00:00Z' },
      transaction: { status: 'completed' },
      exception: { status: 'approved', extension_days: 7 }
    };

    expect(
      evaluateCondition(facts, {
        all: [
          { fact: 'transaction.status', operator: 'in', value: ['completed'] },
          {
            any: [
              { fact: 'case.days_since_purchase', operator: 'less_than_or_equal', value: 14 },
              {
                all: [
                  { fact: 'exception.status', operator: 'equals', value: 'approved' },
                  { fact: 'exception.extension_days', operator: 'greater_than_or_equal', value: 7 }
                ]
              }
            ]
          },
          { not: { fact: 'case.purchase_at', operator: 'is_missing' } }
        ]
      })
    ).toBe(true);
  });
});
