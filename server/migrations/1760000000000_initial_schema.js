/**
 * Initial VERDICT PostgreSQL schema migration.
 * Implements all canonical entities, enums, constraints, foreign keys, and indexes.
 */
export async function up(pgm) {
  pgm.sql(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);
  pgm.sql(`CREATE EXTENSION IF NOT EXISTS "citext";`);

  // Enums
  pgm.createType('org_status', ['active', 'suspended']);
  pgm.createType('user_role', ['admin', 'policy_manager', 'reviewer', 'analyst', 'viewer']);
  pgm.createType('user_status', ['active', 'disabled']);
  pgm.createType('case_status', [
    'received',
    'processing',
    'decided',
    'under_review',
    'closed',
    'failed'
  ]);
  pgm.createType('source_channel', ['web', 'email', 'api', 'manual', 'test']);
  pgm.createType('message_sender_type', ['customer', 'agent', 'system']);
  pgm.createType('policy_document_status', ['draft', 'active', 'archived']);
  pgm.createType('policy_version_status', ['draft', 'published', 'superseded']);
  pgm.createType('policy_rule_type', ['eligibility', 'exception', 'required_field', 'conflict']);
  pgm.createType('transaction_type', ['purchase', 'payment', 'refund', 'chargeback']);
  pgm.createType('transaction_status', [
    'pending',
    'completed',
    'failed',
    'cancelled',
    'reversed'
  ]);
  pgm.createType('exception_status', ['pending', 'approved', 'rejected', 'revoked']);
  pgm.createType('evidence_source_check_type', [
    'policy',
    'transaction',
    'exception_register',
    'customer_message',
    'other'
  ]);
  pgm.createType('source_availability_status', ['available', 'unavailable', 'partial', 'error']);
  pgm.createType('claim_trust_status', [
    'unverified',
    'verified',
    'contradicted',
    'not_verifiable'
  ]);
  pgm.createType('evidence_item_source_type', [
    'policy_rule',
    'transaction_record',
    'exception_entry',
    'customer_claim',
    'source_status',
    'manual_review'
  ]);
  pgm.createType('verification_status', [
    'verified',
    'unverified',
    'contradicted',
    'unavailable',
    'conflicted'
  ]);
  pgm.createType('authority_level', ['policy', 'system_record', 'requester', 'reviewer']);
  pgm.createType('decision_outcome', ['approve', 'reject', 'request_info', 'escalate']);
  pgm.createType('decision_evidence_role', ['supports', 'contradicts', 'missing_check', 'context']);
  pgm.createType('simulated_action_type', [
    'refund_approved_simulation',
    'refund_rejected_simulation',
    'info_requested_simulation',
    'human_review_created'
  ]);
  pgm.createType('simulated_action_status', ['simulated', 'cancelled']);
  pgm.createType('review_status', ['open', 'in_progress', 'resolved', 'dismissed']);
  pgm.createType('review_resolution', ['approve', 'reject', 'request_info', 'no_change']);
  pgm.createType('evaluation_run_status', ['queued', 'running', 'completed', 'failed']);

  // 1. organizations
  pgm.createTable('organizations', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    name: { type: 'varchar(160)', notNull: true },
    slug: { type: 'varchar(100)', notNull: true, unique: true },
    status: { type: 'org_status', notNull: true, default: 'active' },
    settings: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });

  // 2. users
  pgm.createTable('users', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    name: { type: 'varchar(160)', notNull: true },
    email: { type: 'citext', notNull: true },
    password_hash: { type: 'text' },
    role: { type: 'user_role', notNull: true },
    status: { type: 'user_status', notNull: true, default: 'active' },
    last_login_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('users', 'uq_users_org_email', {
    unique: ['organization_id', 'email']
  });
  pgm.createIndex('users', ['organization_id', 'status']);

  // 2b. refresh_tokens
  pgm.createTable('refresh_tokens', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'CASCADE'
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE'
    },
    token_hash: { type: 'char(64)', notNull: true, unique: true },
    expires_at: { type: 'timestamptz', notNull: true },
    revoked_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('refresh_tokens', ['user_id', 'expires_at']);

  // 3. customers
  pgm.createTable('customers', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    external_customer_ref: { type: 'varchar(120)' },
    display_name: { type: 'varchar(160)' },
    email: { type: 'citext' },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('customers', ['organization_id', 'external_customer_ref'], {
    name: 'uq_customers_org_external_ref',
    unique: true,
    where: 'external_customer_ref IS NOT NULL'
  });

  // 4. cases
  pgm.createTable('cases', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_number: { type: 'varchar(40)', notNull: true },
    customer_id: {
      type: 'uuid',
      references: 'customers(id)',
      onDelete: 'RESTRICT'
    },
    case_type: { type: 'varchar(80)', notNull: true },
    subject: { type: 'varchar(240)' },
    status: { type: 'case_status', notNull: true, default: 'received' },
    source_channel: { type: 'source_channel', notNull: true },
    received_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    closed_at: { type: 'timestamptz' },
    external_reference: { type: 'varchar(120)' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('cases', 'uq_cases_org_case_number', {
    unique: ['organization_id', 'case_number']
  });
  pgm.createIndex('cases', ['organization_id', 'status', { name: 'received_at', sort: 'DESC' }], {
    name: 'idx_cases_org_status_received'
  });
  pgm.createIndex('cases', ['organization_id', 'external_reference'], {
    where: 'external_reference IS NOT NULL'
  });

  // 5. customer_messages
  pgm.createTable('customer_messages', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    sender_type: { type: 'message_sender_type', notNull: true },
    body: { type: 'text', notNull: true },
    received_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    content_hash: { type: 'char(64)', notNull: true },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('customer_messages', ['case_id', 'received_at']);

  // 6. policy_documents
  pgm.createTable('policy_documents', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    policy_code: { type: 'varchar(80)', notNull: true },
    title: { type: 'varchar(200)', notNull: true },
    description: { type: 'text' },
    status: { type: 'policy_document_status', notNull: true, default: 'draft' },
    created_by: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL'
    },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('policy_documents', 'uq_policy_documents_org_code', {
    unique: ['organization_id', 'policy_code']
  });

  // 7. policy_versions
  pgm.createTable('policy_versions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    policy_document_id: {
      type: 'uuid',
      notNull: true,
      references: 'policy_documents(id)',
      onDelete: 'RESTRICT'
    },
    version_number: { type: 'integer', notNull: true },
    effective_from: { type: 'timestamptz', notNull: true },
    effective_to: { type: 'timestamptz' },
    status: { type: 'policy_version_status', notNull: true, default: 'draft' },
    source_text: { type: 'text', notNull: true },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    published_by: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL'
    },
    published_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('policy_versions', 'uq_policy_versions_doc_version', {
    unique: ['policy_document_id', 'version_number']
  });
  pgm.addConstraint('policy_versions', 'chk_policy_versions_effective_range', {
    check: 'effective_to IS NULL OR effective_to > effective_from'
  });

  // 8. policy_rules
  pgm.createTable('policy_rules', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    policy_version_id: {
      type: 'uuid',
      notNull: true,
      references: 'policy_versions(id)',
      onDelete: 'RESTRICT'
    },
    rule_code: { type: 'varchar(100)', notNull: true },
    title: { type: 'varchar(200)', notNull: true },
    description: { type: 'text', notNull: true },
    rule_type: { type: 'policy_rule_type', notNull: true },
    priority: { type: 'integer', notNull: true, default: 100 },
    condition: { type: 'jsonb', notNull: true },
    effect: { type: 'jsonb', notNull: true },
    is_active: { type: 'boolean', notNull: true, default: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('policy_rules', 'uq_policy_rules_version_code', {
    unique: ['policy_version_id', 'rule_code']
  });
  pgm.createIndex('policy_rules', ['policy_version_id', 'is_active', 'priority']);

  // 9. transaction_records
  pgm.createTable('transaction_records', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    customer_id: {
      type: 'uuid',
      references: 'customers(id)',
      onDelete: 'RESTRICT'
    },
    external_transaction_ref: { type: 'varchar(120)', notNull: true },
    transaction_type: { type: 'transaction_type', notNull: true },
    transaction_status: { type: 'transaction_status', notNull: true },
    amount_minor: { type: 'bigint' },
    currency: { type: 'char(3)' },
    occurred_at: { type: 'timestamptz', notNull: true },
    product_ref: { type: 'varchar(120)' },
    source_system: { type: 'varchar(100)', notNull: true },
    source_record_ref: { type: 'varchar(160)', notNull: true },
    raw_payload: { type: 'jsonb', notNull: true },
    content_hash: { type: 'char(64)', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('transaction_records', 'uq_transactions_org_external_ref', {
    unique: ['organization_id', 'external_transaction_ref']
  });
  pgm.addConstraint('transaction_records', 'uq_transactions_org_source_ref', {
    unique: ['organization_id', 'source_system', 'source_record_ref']
  });
  pgm.createIndex('transaction_records', ['organization_id', 'customer_id', 'occurred_at']);

  // 10. exception_entries
  pgm.createTable('exception_entries', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    customer_id: {
      type: 'uuid',
      references: 'customers(id)',
      onDelete: 'RESTRICT'
    },
    transaction_record_id: {
      type: 'uuid',
      references: 'transaction_records(id)',
      onDelete: 'RESTRICT'
    },
    exception_code: { type: 'varchar(100)', notNull: true },
    status: { type: 'exception_status', notNull: true },
    extension_days: { type: 'integer' },
    valid_from: { type: 'timestamptz' },
    valid_until: { type: 'timestamptz' },
    authorized_by_ref: { type: 'varchar(120)' },
    source_system: { type: 'varchar(100)', notNull: true },
    source_record_ref: { type: 'varchar(160)', notNull: true },
    recorded_at: { type: 'timestamptz', notNull: true },
    raw_payload: { type: 'jsonb', notNull: true },
    content_hash: { type: 'char(64)', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('exception_entries', 'chk_exception_extension_days_non_negative', {
    check: 'extension_days IS NULL OR extension_days >= 0'
  });
  pgm.addConstraint('exception_entries', 'uq_exception_entries_org_source_ref', {
    unique: ['organization_id', 'source_system', 'source_record_ref']
  });
  pgm.createIndex('exception_entries', [
    'organization_id',
    'customer_id',
    'exception_code',
    'status'
  ]);
  pgm.createIndex('exception_entries', ['organization_id', 'transaction_record_id']);

  // 11. evidence_sources
  pgm.createTable('evidence_sources', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    source_type: { type: 'evidence_source_check_type', notNull: true },
    source_system: { type: 'varchar(100)', notNull: true },
    status: { type: 'source_availability_status', notNull: true },
    queried_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    coverage_start: { type: 'timestamptz' },
    coverage_end: { type: 'timestamptz' },
    query_reference: { type: 'varchar(160)' },
    error_code: { type: 'varchar(100)' },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") }
  });
  pgm.createIndex('evidence_sources', ['organization_id', 'case_id', 'source_type', 'queried_at']);

  // 12. claims
  pgm.createTable('claims', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    customer_message_id: {
      type: 'uuid',
      notNull: true,
      references: 'customer_messages(id)',
      onDelete: 'RESTRICT'
    },
    claim_type: { type: 'varchar(100)', notNull: true },
    subject: { type: 'varchar(160)' },
    predicate: { type: 'varchar(120)', notNull: true },
    claimed_value: { type: 'jsonb', notNull: true },
    quoted_text: { type: 'text', notNull: true },
    confidence: { type: 'numeric(4,3)' },
    trust_status: { type: 'claim_trust_status', notNull: true, default: 'unverified' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('claims', 'chk_claims_confidence_range', {
    check: 'confidence IS NULL OR (confidence >= 0 AND confidence <= 1)'
  });
  pgm.createIndex('claims', ['organization_id', 'case_id']);

  // 13. evidence_items
  pgm.createTable('evidence_items', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    source_type: { type: 'evidence_item_source_type', notNull: true },
    source_id: { type: 'uuid', notNull: true },
    evidence_code: { type: 'varchar(120)', notNull: true },
    fact_key: { type: 'varchar(160)', notNull: true },
    fact_value: { type: 'jsonb', notNull: true },
    verification_status: { type: 'verification_status', notNull: true },
    authority_level: { type: 'authority_level', notNull: true },
    observed_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") }
  });
  pgm.createIndex('evidence_items', ['case_id', 'fact_key', 'verification_status']);
  pgm.createIndex('evidence_items', ['source_type', 'source_id']);

  // 14. decisions
  pgm.createTable('decisions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    sequence_number: { type: 'integer', notNull: true },
    decision: { type: 'decision_outcome', notNull: true },
    reason_code: { type: 'varchar(120)', notNull: true },
    explanation: { type: 'text', notNull: true },
    missing_fields: { type: 'jsonb', notNull: true, default: pgm.func("'[]'::jsonb") },
    decisive_rule_id: {
      type: 'uuid',
      references: 'policy_rules(id)',
      onDelete: 'RESTRICT'
    },
    policy_version_id: {
      type: 'uuid',
      notNull: true,
      references: 'policy_versions(id)',
      onDelete: 'RESTRICT'
    },
    engine_version: { type: 'varchar(40)', notNull: true },
    input_snapshot: { type: 'jsonb', notNull: true },
    evaluated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    supersedes_decision_id: {
      type: 'uuid',
      references: 'decisions(id)',
      onDelete: 'RESTRICT'
    },
    is_current: { type: 'boolean', notNull: true, default: true }
  });
  pgm.addConstraint('decisions', 'uq_decisions_case_sequence', {
    unique: ['case_id', 'sequence_number']
  });
  pgm.createIndex('decisions', ['case_id'], {
    name: 'uq_decisions_one_current_per_case',
    unique: true,
    where: 'is_current = true'
  });
  pgm.createIndex('decisions', ['organization_id', 'case_id', 'evaluated_at']);

  // 15. decision_evidence
  pgm.createTable('decision_evidence', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    decision_id: {
      type: 'uuid',
      notNull: true,
      references: 'decisions(id)',
      onDelete: 'RESTRICT'
    },
    evidence_item_id: {
      type: 'uuid',
      notNull: true,
      references: 'evidence_items(id)',
      onDelete: 'RESTRICT'
    },
    role: { type: 'decision_evidence_role', notNull: true },
    explanation: { type: 'text', notNull: true }
  });
  pgm.addConstraint('decision_evidence', 'uq_decision_evidence_unique_role', {
    unique: ['decision_id', 'evidence_item_id', 'role']
  });

  // 16. simulated_actions
  pgm.createTable('simulated_actions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    decision_id: {
      type: 'uuid',
      notNull: true,
      references: 'decisions(id)',
      onDelete: 'RESTRICT'
    },
    action_type: { type: 'simulated_action_type', notNull: true },
    status: { type: 'simulated_action_status', notNull: true, default: 'simulated' },
    payload: { type: 'jsonb', notNull: true },
    simulated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    external_side_effect: { type: 'boolean', notNull: true, default: false }
  });
  pgm.addConstraint('simulated_actions', 'chk_simulated_actions_no_external_side_effect', {
    check: 'external_side_effect = false'
  });
  pgm.createIndex('simulated_actions', ['organization_id', 'case_id', 'decision_id']);

  // 17. reviews
  pgm.createTable('reviews', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    decision_id: {
      type: 'uuid',
      notNull: true,
      references: 'decisions(id)',
      onDelete: 'RESTRICT'
    },
    assigned_to: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL'
    },
    status: { type: 'review_status', notNull: true, default: 'open' },
    resolution: { type: 'review_resolution' },
    reviewer_notes: { type: 'text' },
    resolved_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('reviews', ['organization_id', 'status', 'assigned_to']);

  // 17b. review_notes (preserves sequential reviewer notes cleanly)
  pgm.createTable('review_notes', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    review_id: {
      type: 'uuid',
      notNull: true,
      references: 'reviews(id)',
      onDelete: 'RESTRICT'
    },
    author_user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'RESTRICT'
    },
    note: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('review_notes', ['review_id', 'created_at']);

  // 18. audit_events (append-only)
  pgm.createTable('audit_events', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    actor_user_id: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    event_type: { type: 'varchar(120)', notNull: true },
    entity_type: { type: 'varchar(80)', notNull: true },
    entity_id: { type: 'uuid' },
    before_state: { type: 'jsonb' },
    after_state: { type: 'jsonb' },
    metadata: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    occurred_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('audit_events', ['organization_id', 'case_id', { name: 'occurred_at', sort: 'DESC' }], {
    name: 'idx_audit_events_org_case_occurred'
  });

  // Enforce append-only audit_events at database trigger level
  pgm.sql(`
    CREATE OR REPLACE FUNCTION prevent_audit_events_mutation()
    RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'audit_events is append-only; UPDATE and DELETE are prohibited';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_audit_events_append_only
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_events_mutation();
  `);

  // 19. evaluation_suites
  pgm.createTable('evaluation_suites', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'RESTRICT'
    },
    name: { type: 'varchar(160)', notNull: true },
    description: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.createIndex('evaluation_suites', ['organization_id', 'name']);

  // 20. evaluation_cases
  pgm.createTable('evaluation_cases', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    suite_id: {
      type: 'uuid',
      notNull: true,
      references: 'evaluation_suites(id)',
      onDelete: 'RESTRICT'
    },
    case_id: {
      type: 'uuid',
      notNull: true,
      references: 'cases(id)',
      onDelete: 'RESTRICT'
    },
    pair_group: { type: 'varchar(100)' },
    expected_decision: { type: 'decision_outcome', notNull: true },
    expected_reason_code: { type: 'varchar(120)' },
    weight: { type: 'numeric(6,2)', notNull: true, default: 1 },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('evaluation_cases', 'uq_evaluation_cases_suite_case', {
    unique: ['suite_id', 'case_id']
  });
  pgm.createIndex('evaluation_cases', ['suite_id', 'pair_group']);

  // 21. evaluation_runs
  pgm.createTable('evaluation_runs', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    suite_id: {
      type: 'uuid',
      notNull: true,
      references: 'evaluation_suites(id)',
      onDelete: 'RESTRICT'
    },
    engine_version: { type: 'varchar(40)', notNull: true },
    status: { type: 'evaluation_run_status', notNull: true, default: 'queued' },
    started_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    completed_at: { type: 'timestamptz' },
    summary: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") }
  });
  pgm.createIndex('evaluation_runs', ['suite_id', 'started_at']);

  // 22. evaluation_results
  pgm.createTable('evaluation_results', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    run_id: {
      type: 'uuid',
      notNull: true,
      references: 'evaluation_runs(id)',
      onDelete: 'RESTRICT'
    },
    evaluation_case_id: {
      type: 'uuid',
      notNull: true,
      references: 'evaluation_cases(id)',
      onDelete: 'RESTRICT'
    },
    actual_decision: { type: 'decision_outcome', notNull: true },
    actual_reason_code: { type: 'varchar(120)', notNull: true },
    decision_correct: { type: 'boolean', notNull: true },
    evidence_score: { type: 'numeric(5,2)', notNull: true },
    uncertainty_score: { type: 'numeric(5,2)', notNull: true },
    reliability_score: { type: 'numeric(5,2)', notNull: true },
    total_score: { type: 'numeric(5,2)', notNull: true },
    details: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") }
  });
  pgm.addConstraint('evaluation_results', 'uq_evaluation_results_run_case', {
    unique: ['run_id', 'evaluation_case_id']
  });

  // 23. idempotency_keys
  pgm.createTable('idempotency_keys', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    organization_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'CASCADE'
    },
    scope: { type: 'varchar(80)', notNull: true },
    idempotency_key: { type: 'varchar(160)', notNull: true },
    request_hash: { type: 'char(64)', notNull: true },
    status: { type: 'varchar(20)', notNull: true, default: 'in_progress' },
    response_status: { type: 'integer' },
    response_body: { type: 'jsonb' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('NOW()') }
  });
  pgm.addConstraint('idempotency_keys', 'uq_idempotency_org_scope_key', {
    unique: ['organization_id', 'scope', 'idempotency_key']
  });
}

export async function down(pgm) {
  pgm.dropTable('idempotency_keys');
  pgm.dropTable('evaluation_results');
  pgm.dropTable('evaluation_runs');
  pgm.dropTable('evaluation_cases');
  pgm.dropTable('evaluation_suites');
  pgm.sql(`
    DROP TRIGGER IF EXISTS trg_audit_events_append_only ON audit_events;
    DROP FUNCTION IF EXISTS prevent_audit_events_mutation();
  `);
  pgm.dropTable('audit_events');
  pgm.dropTable('review_notes');
  pgm.dropTable('reviews');
  pgm.dropTable('simulated_actions');
  pgm.dropTable('decision_evidence');
  pgm.dropTable('decisions');
  pgm.dropTable('evidence_items');
  pgm.dropTable('claims');
  pgm.dropTable('evidence_sources');
  pgm.dropTable('exception_entries');
  pgm.dropTable('transaction_records');
  pgm.dropTable('policy_rules');
  pgm.dropTable('policy_versions');
  pgm.dropTable('policy_documents');
  pgm.dropTable('customer_messages');
  pgm.dropTable('cases');
  pgm.dropTable('customers');
  pgm.dropTable('refresh_tokens');
  pgm.dropTable('users');
  pgm.dropTable('organizations');

  const types = [
    'evaluation_run_status',
    'review_resolution',
    'review_status',
    'simulated_action_status',
    'simulated_action_type',
    'decision_evidence_role',
    'decision_outcome',
    'authority_level',
    'verification_status',
    'evidence_item_source_type',
    'claim_trust_status',
    'source_availability_status',
    'evidence_source_check_type',
    'exception_status',
    'transaction_status',
    'transaction_type',
    'policy_rule_type',
    'policy_version_status',
    'policy_document_status',
    'message_sender_type',
    'source_channel',
    'case_status',
    'user_status',
    'user_role',
    'org_status'
  ];
  for (const t of types) {
    pgm.dropType(t);
  }
}
