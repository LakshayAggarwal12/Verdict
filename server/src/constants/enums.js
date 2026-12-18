export const ENGINE_VERSION = '1.0.0';

export const ORG_STATUSES = ['active', 'suspended'];
export const USER_ROLES = ['admin', 'policy_manager', 'reviewer', 'analyst', 'viewer'];
export const USER_STATUSES = ['active', 'disabled'];

export const CASE_STATUSES = [
  'received',
  'processing',
  'decided',
  'under_review',
  'closed',
  'failed'
];

export const SOURCE_CHANNELS = ['web', 'email', 'api', 'manual', 'test'];
export const MESSAGE_SENDER_TYPES = ['customer', 'agent', 'system'];

export const POLICY_DOCUMENT_STATUSES = ['draft', 'active', 'archived'];
export const POLICY_VERSION_STATUSES = ['draft', 'published', 'superseded'];
export const POLICY_RULE_TYPES = ['eligibility', 'exception', 'required_field', 'conflict'];

export const TRANSACTION_TYPES = ['purchase', 'payment', 'refund', 'chargeback'];
export const TRANSACTION_STATUSES = ['pending', 'completed', 'failed', 'cancelled', 'reversed'];

export const EXCEPTION_STATUSES = ['pending', 'approved', 'rejected', 'revoked'];

export const EVIDENCE_SOURCE_CHECK_TYPES = [
  'policy',
  'transaction',
  'exception_register',
  'customer_message',
  'other'
];
export const SOURCE_AVAILABILITY_STATUSES = ['available', 'unavailable', 'partial', 'error'];

export const CLAIM_TRUST_STATUSES = ['unverified', 'verified', 'contradicted', 'not_verifiable'];

export const EVIDENCE_ITEM_SOURCE_TYPES = [
  'policy_rule',
  'transaction_record',
  'exception_entry',
  'customer_claim',
  'source_status',
  'manual_review'
];
export const VERIFICATION_STATUSES = [
  'verified',
  'unverified',
  'contradicted',
  'unavailable',
  'conflicted'
];
export const AUTHORITY_LEVELS = ['policy', 'system_record', 'requester', 'reviewer'];

export const DECISIONS = ['approve', 'reject', 'request_info', 'escalate'];

export const DECISION_EVIDENCE_ROLES = ['supports', 'contradicts', 'missing_check', 'context'];

export const SIMULATED_ACTION_TYPES = [
  'refund_approved_simulation',
  'refund_rejected_simulation',
  'info_requested_simulation',
  'human_review_created'
];
export const SIMULATED_ACTION_STATUSES = ['simulated', 'cancelled'];

export const REVIEW_STATUSES = ['open', 'in_progress', 'resolved', 'dismissed'];
export const REVIEW_RESOLUTIONS = ['approve', 'reject', 'request_info', 'no_change'];

export const EVALUATION_RUN_STATUSES = ['queued', 'running', 'completed', 'failed'];

export const REASON_CODES = {
  WITHIN_STANDARD_WINDOW: 'WITHIN_STANDARD_WINDOW',
  VERIFIED_EXCEPTION_COVERS_REQUEST: 'VERIFIED_EXCEPTION_COVERS_REQUEST',
  REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION: 'REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION',
  POLICY_PROHIBITS_REQUEST: 'POLICY_PROHIBITS_REQUEST',
  REQUIRED_TRANSACTION_DATA_MISSING: 'REQUIRED_TRANSACTION_DATA_MISSING',
  EXCEPTION_REGISTER_UNAVAILABLE: 'EXCEPTION_REGISTER_UNAVAILABLE',
  CUSTOMER_REFERENCE_NEEDED: 'CUSTOMER_REFERENCE_NEEDED',
  AUTHORITATIVE_RECORD_CONFLICT: 'AUTHORITATIVE_RECORD_CONFLICT',
  POLICY_VERSION_AMBIGUOUS: 'POLICY_VERSION_AMBIGUOUS',
  SOURCE_INTEGRITY_FAILURE: 'SOURCE_INTEGRITY_FAILURE',
  UNHANDLED_POLICY_STATE: 'UNHANDLED_POLICY_STATE'
};

export const DECISION_TO_SIMULATED_ACTION = {
  approve: 'refund_approved_simulation',
  reject: 'refund_rejected_simulation',
  request_info: 'info_requested_simulation',
  escalate: 'human_review_created'
};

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
