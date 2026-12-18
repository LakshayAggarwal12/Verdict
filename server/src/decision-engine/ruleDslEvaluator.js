import { ALLOWED_RULE_FACTS, ALLOWED_RULE_OPERATORS } from '../constants/enums.js';

function getFactValue(facts, factPath) {
  if (!ALLOWED_RULE_FACTS.includes(factPath)) {
    throw new Error(`Disallowed fact key: ${factPath}`);
  }
  const parts = factPath.split('.');
  let current = facts;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function evaluateLeaf(facts, { fact, operator, value }) {
  if (!ALLOWED_RULE_OPERATORS.includes(operator)) {
    throw new Error(`Disallowed operator: ${operator}`);
  }

  const actual = getFactValue(facts, fact);

  switch (operator) {
    case 'exists':
      return actual !== null && actual !== undefined && actual !== '';
    case 'is_missing':
      return actual === null || actual === undefined || actual === '';
    case 'equals':
      return actual === value;
    case 'not_equals':
      return actual !== value;
    case 'less_than':
      return typeof actual === 'number' && typeof value === 'number' && actual < value;
    case 'less_than_or_equal':
      return typeof actual === 'number' && typeof value === 'number' && actual <= value;
    case 'greater_than':
      return typeof actual === 'number' && typeof value === 'number' && actual > value;
    case 'greater_than_or_equal':
      return typeof actual === 'number' && typeof value === 'number' && actual >= value;
    case 'in':
      return Array.isArray(value) && value.includes(actual);
    case 'not_in':
      return Array.isArray(value) && !value.includes(actual);
    default:
      return false;
  }
}

/**
 * Pure, deterministic AST evaluator for structured policy rule conditions.
 * Never evaluates dynamic code strings.
 */
export function evaluateCondition(facts, condition) {
  if (!condition || typeof condition !== 'object') {
    return false;
  }
  if (Array.isArray(condition.all)) {
    return condition.all.every((sub) => evaluateCondition(facts, sub));
  }
  if (Array.isArray(condition.any)) {
    return condition.any.some((sub) => evaluateCondition(facts, sub));
  }
  if (condition.not) {
    return !evaluateCondition(facts, condition.not);
  }
  return evaluateLeaf(facts, condition);
}
