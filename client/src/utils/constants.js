export const USER_ROLES = ['admin', 'policy_manager', 'reviewer', 'analyst', 'viewer'];

export const ROLE_CAPABILITIES = {
  manage_users: ['admin'],
  create_policy_draft: ['admin', 'policy_manager'],
  publish_policy: ['admin', 'policy_manager'],
  import_records: ['admin', 'policy_manager'],
  create_case: ['admin', 'policy_manager', 'reviewer', 'analyst'],
  evaluate_case: ['admin', 'policy_manager', 'reviewer', 'analyst'],
  resolve_review: ['admin', 'policy_manager', 'reviewer'],
  create_evaluation_suite: ['admin', 'analyst'],
  run_evaluation: ['admin', 'analyst'],
  view_cases: ['admin', 'policy_manager', 'reviewer', 'analyst', 'viewer'],
  view_audit: ['admin', 'policy_manager', 'reviewer', 'analyst', 'viewer'],
  view_metrics: ['admin', 'policy_manager', 'reviewer', 'analyst']
};

export function hasCapability(role, capability) {
  return Boolean(role && ROLE_CAPABILITIES[capability]?.includes(role));
}

export const DECISION_META = {
  approve: {
    label: 'Approve',
    badgeClass:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30',
    chartColor: '#10b981'
  },
  reject: {
    label: 'Reject',
    badgeClass:
      'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30',
    chartColor: '#f43f5e'
  },
  request_info: {
    label: 'Request Info',
    badgeClass:
      'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30',
    chartColor: '#f59e0b'
  },
  escalate: {
    label: 'Escalate',
    badgeClass:
      'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30',
    chartColor: '#6366f1'
  }
};

export const CASE_STATUS_META = {
  received: {
    label: 'Received',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-600/40'
  },
  processing: {
    label: 'Processing',
    badgeClass: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30'
  },
  decided: {
    label: 'Decided',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30'
  },
  under_review: {
    label: 'Under Review',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30'
  },
  closed: {
    label: 'Closed',
    badgeClass: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-600/40'
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30'
  }
};

export const ALLOWED_RULE_FACTS = [
  'case.case_type',
  'case.days_since_purchase',
  'case.purchase_at',
  'case.request_at',
  'case.has_conflict',
  'transaction.exists',
  'transaction.status',
  'transaction.type',
  'transaction.amount_minor',
  'transaction.currency',
  'exception_register.status',
  'exception_register.is_complete',
  'exception.exists',
  'exception.status',
  'exception.extension_days',
  'exception.covers_request',
  'exception.has_pending',
  'exception.has_conflict',
  'claims.has_unverified_reference'
];

export const ALLOWED_RULE_OPERATORS = [
  'equals',
  'not_equals',
  'less_than',
  'less_than_or_equal',
  'greater_than',
  'greater_than_or_equal',
  'in',
  'not_in',
  'exists',
  'is_missing'
];

export const REASON_CODES = [
  'WITHIN_STANDARD_WINDOW',
  'VERIFIED_EXCEPTION_COVERS_REQUEST',
  'REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION',
  'POLICY_PROHIBITS_REQUEST',
  'REQUIRED_TRANSACTION_DATA_MISSING',
  'EXCEPTION_REGISTER_UNAVAILABLE',
  'CUSTOMER_REFERENCE_NEEDED',
  'AUTHORITATIVE_RECORD_CONFLICT',
  'POLICY_VERSION_AMBIGUOUS',
  'SOURCE_INTEGRITY_FAILURE',
  'UNHANDLED_POLICY_STATE'
];
