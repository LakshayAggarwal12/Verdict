/**
 * Role-aware interactive tour steps and examiner-friendly Product Guide catalog.
 * Every route, permission, field name, and behavior here maps 1:1 to the real VERDICT codebase.
 */

export const GUIDE_CATEGORIES = [
  'Getting Started',
  'Organization Management',
  'Policy Management',
  'Transaction Management',
  'Exception Management',
  'Refund Case Management',
  'AI and Decision Engine',
  'Human Reviews',
  'Audit and Decision Evidence',
  'Evaluation and Testing'
];

export const GUIDE_SECTIONS = [
  {
    id: 'getting-started-overview',
    number: '01',
    category: 'Getting Started',
    featureName: 'Dashboard & Simulation Workspace',
    description:
      'Monitor tenant KPIs, refund decision distributions, pending human reviews, source availability failures, and quick navigation shortcuts.',
    purpose:
      'Provides immediate operational visibility into how requests are flowing across approve, reject, request_info, and escalate outcomes-while operating safely in simulation mode with zero external payment side effects.',
    howItWorks:
      'Aggregates live counts from GET /api/v1/metrics (when permitted), cases, policies, open reviews, and transactions into KPI cards and Recharts visualizations.',
    requiredCapability: null,
    readOnlyNote:
      'Viewer accounts see organization counts derived from visible lists while the dedicated /metrics endpoint is restricted to operational roles.',
    howToTest: [
      'Open Operations Overview from the sidebar (/app/dashboard).',
      'Inspect the five KPI cards (Total Refund Cases, Approved, Rejected, Pending Reviews, Tracked Transaction Volume).',
      'Scroll to the Outcome Distribution and Decision Breakdown charts, then click Refresh to re-query live backend state.',
      'Confirm the header displays "Simulation Mode (Zero Side Effects)".'
    ],
    expectedResult:
      'Live counts and Recharts graphs match your organization records, or display empty-state CTAs if your organization has no records yet.',
    route: '/app/dashboard',
    ctaLabel: 'Open Dashboard'
  },
  {
    id: 'organization-rbac',
    number: '02',
    category: 'Organization Management',
    featureName: 'Tenant Isolation, Team Provisioning & RBAC Matrix',
    description:
      'Inspect organization profile metadata, your current user role, capability permissions across all 5 roles, and (for admins) create new team accounts.',
    purpose:
      'Ensures every query, policy, transaction, and case stays strictly isolated inside one organization while enforcing backend-verified permissions.',
    howItWorks:
      'Displays organization slug/ID from GET /api/v1/auth/me, renders the authoritative ROLE_CAPABILITIES matrix, and lets admins submit POST /api/v1/auth/register while signed in to provision new users without overwriting their own session.',
    requiredCapability: 'manage_users',
    readOnlyNote:
      'Only users with the "admin" role can add team members. Non-admins can still inspect the Organization Profile, Session Role, and RBAC Capabilities Matrix.',
    howToTest: [
      'Open Organization & Team (/app/organization).',
      'Verify your Organization Name, Slug, ID, and Assigned Role.',
      'Inspect the Organization RBAC Capabilities Matrix at the bottom to confirm which actions belong to admin, policy_manager, reviewer, analyst, and viewer.',
      'If signed in as admin, fill in Full Name, Role, Work Email, and Temporary Password (min 8 chars) and click "Create Organization User".'
    ],
    expectedResult:
      'The new user appears under "Users Created This Session" and can sign in using the organization slug; non-admin roles see an informational notice explaining admin-only provisioning.',
    route: '/app/organization',
    ctaLabel: 'Open Organization'
  },
  {
    id: 'policy-library-publishing',
    number: '03',
    category: 'Policy Management',
    featureName: 'Versioned Refund Policies & Immutable Publishing',
    description:
      'Create policy documents, author versioned Rule DSL rules with effective dates and timezone settings, and publish immutable policy snapshots.',
    purpose:
      'Guarantees that every refund decision references an exact, tamper-evident set of deterministic rules valid at the time of the customer request.',
    howItWorks:
      'Policies hold multiple numbered versions. Draft versions accept validated Rule DSL JSON (only allow-listed facts and operators-never arbitrary code). Publishing locks the version permanently in PostgreSQL via immutability triggers and optionally validates effective-date overlap.',
    requiredCapability: 'create_policy_draft',
    readOnlyNote:
      'Creating and publishing policies requires "admin" or "policy_manager". Reviewer, analyst, and viewer roles can still open any policy to inspect published rules and DSL constraints.',
    howToTest: [
      'Navigate to Policies (/app/policies).',
      'Open an existing policy (such as REFUND_POLICY) or, if admin/policy_manager, click "New Policy" and enter Policy Code, Title, and Description.',
      'Click "New Draft Version", review or customize Timezone, Standard Window Days, Source Text, and Rules JSON (pre-populated with P-100 through P-105), and submit.',
      'Select the draft version and click "Publish Version" (note: re-publishing an already published version is blocked with 409 Conflict).'
    ],
    expectedResult:
      'The published version shows a green "published" badge with an "Immutable Snapshot" lock indicator, and its deterministic rules are listed in priority order.',
    route: '/app/policies',
    ctaLabel: 'Open Policies'
  },
  {
    id: 'transaction-import-lookup',
    number: '04',
    category: 'Transaction Management',
    featureName: 'Authoritative Transaction Ledger & Idempotent Import',
    description:
      'Search, filter, and inspect authoritative purchase/payment/refund/chargeback records, or bulk-import transaction arrays with deduplication.',
    purpose:
      'Provides the trusted purchase timestamps, statuses (completed, pending, failed, cancelled, reversed), and customer ownership links used to check refund window eligibility.',
    howItWorks:
      'POST /api/v1/records/transactions/import upserts customer references and deduplicates records using organization + sourceSystem + sourceRecordRef, storing a SHA-256 content_hash for integrity verification.',
    requiredCapability: 'import_records',
    readOnlyNote:
      'All roles can search and inspect transaction payloads; bulk importing requires "admin" or "policy_manager".',
    howToTest: [
      'Open Transactions (/app/transactions).',
      'Search by external reference (for example ORD-501) or filter by Transaction Type / Status.',
      'Click "Inspect" on any row to view its raw_payload JSON and SHA-256 content_hash.',
      'If admin/policy_manager, click "Import JSON", submit the sample array twice to observe insertedCount on the first run and duplicateCount on the second run.'
    ],
    expectedResult:
      'Records appear in the ledger with SHA-256 hashes, and re-importing the same payload safely reports duplicates instead of creating double entries.',
    route: '/app/transactions',
    ctaLabel: 'Open Transactions'
  },
  {
    id: 'exception-register',
    number: '05',
    category: 'Exception Management',
    featureName: 'Official Exception Register & Conflict Detection',
    description:
      'Manage verified manager/system exceptions (approved, pending, rejected, revoked) with extension days and validity windows.',
    purpose:
      'Ensures claimed manager approvals or special extensions only approve an out-of-window refund when backed by an official register entry covering that customer and purchase.',
    howItWorks:
      'During evaluation, evidenceNormalizer.js filters exceptions matching the case customer/transaction. Multiple incompatible statuses or extension days for the same exceptionCode automatically trigger an authoritative conflict escalation.',
    requiredCapability: 'import_records',
    readOnlyNote:
      'All roles can inspect exception entries and filter by status; importing new exception records requires "admin" or "policy_manager".',
    howToTest: [
      'Open Exceptions (/app/exceptions).',
      'Inspect seeded entries (such as EXC-502 approved +7 days for C-103 / ORD-502, vs. conflicting EXC-504-A and EXC-504-B on ORD-504).',
      'Filter by Status (approved, pending, rejected, revoked) and click "Inspect" to view authorizedByRef, valid_from/valid_until, and content_hash.',
      'If admin/policy_manager, test "Import Exceptions" with a valid JSON array.'
    ],
    expectedResult:
      'Valid exception entries link back to transactions and customers; conflicting entries for the same exceptionCode force an escalate decision during case evaluation.',
    route: '/app/exceptions',
    ctaLabel: 'Open Exceptions'
  },
  {
    id: 'refund-cases-workflow',
    number: '06',
    category: 'Refund Case Management',
    featureName: 'Case Ingestion, Filtering & Follow-Up Messages',
    description:
      'Search and filter refund cases by status or decision, create new cases with customer messages, and append immutable follow-up messages.',
    purpose:
      'Captures customer requests, external order references, and case timestamps while keeping customer messages strictly immutable in PostgreSQL.',
    howItWorks:
      'Submitting the Create Case modal calls POST /api/v1/cases with Case Type, Source Channel, Customer External Ref, Order Ref, Received Timestamp, and initial Customer Message. PostgreSQL triggers block later updates/deletes on customer_messages.',
    requiredCapability: 'create_case',
    readOnlyNote:
      'Viewer accounts can browse and filter all cases and inspect full case details, while creating cases and appending messages are available to admin, policy_manager, reviewer, and analyst.',
    howToTest: [
      'Open Refund Cases (/app/cases) and filter by Status or Decision, or search for "ORD-501".',
      'If permitted, click "New Case", enter Customer External Ref (e.g. C-102), External Order Ref (e.g. ORD-501), and a persuasive customer message such as "My manager verbally approved a 30-day policy waiver for ORD-501."',
      'Submit to open the Case Detail page and verify the message appears under Immutable Case Messages.'
    ],
    expectedResult:
      'The new case is created in "received" status with the message stored as an immutable customer record ready for evaluation.',
    route: '/app/cases',
    ctaLabel: 'Open Refund Cases'
  },
  {
    id: 'ai-and-decision-engine',
    number: '07',
    category: 'AI and Decision Engine',
    featureName: 'AI Claim Extraction vs. Deterministic Four-Outcome Engine',
    description:
      'Run evaluations with optional AI extraction (Groq/Gemini) or deterministic fallback, and verify how rules produce approve, reject, request_info, or escalate.',
    purpose:
      'Demonstrates prompt-injection and deception immunity: AI only extracts structured claims and exact quotes from untrusted text, whereas deterministic Rule DSL logic evaluates verified evidence to decide the final outcome.',
    howItWorks:
      '1) AI/Fallback Extraction: Extracts claims, quoted_text, and referenced_ids; hallucinated quotes/IDs are discarded and cross-customer order references (e.g. C-102 referencing C-103\'s ORD-502) are rejected as contradicted. 2) Precedence Engine: Checks Policy Ambiguity -> Integrity Failures -> Record Conflict -> Missing Transaction Data -> Priority-sorted Rules -> Unhandled Fallback to output approve, reject, request_info, or escalate.',
    requiredCapability: 'evaluate_case',
    readOnlyNote:
      'Viewer accounts can inspect all extracted claims, verification badges, and decision outputs on any evaluated case; triggering a new evaluation requires admin, policy_manager, reviewer, or analyst.',
    howToTest: [
      'Open a case in /app/cases (for example CASE-101 or a newly created deceptive case).',
      'On the right side of the header, observe the "AI Claim Extraction (Groq)" toggle and click "Run Deterministic Evaluation" (or "Re-evaluate Case").',
      'Inspect Extracted Customer Claims: verify exact quoted_text and whether trust_status is verified, contradicted, or unverified.',
      'Test turning off the AI checkbox and re-evaluating to verify deterministic fallback extraction produces consistent grounded claims.'
    ],
    expectedResult:
      'Unverified or contradicted customer claims never approve an out-of-window refund. Each evaluation creates a new sequence number, outputs one of the 4 canonical outcomes, and logs a simulated_action with external_side_effect = false.',
    route: '/app/cases',
    ctaLabel: 'Inspect Cases & Evaluate'
  },
  {
    id: 'human-reviews-queue',
    number: '08',
    category: 'Human Reviews',
    featureName: 'Escalation Queue, Assignment, Notes & Resolution',
    description:
      'Review cases automatically escalated due to conflicting records or policy ambiguity, assign reviewers, add notes, and record human resolutions.',
    purpose:
      'Ensures high-risk conflicts never receive unsafe automated approvals or rejections while maintaining separation between human adjudication and the original automated audit record.',
    howItWorks:
      'Whenever evaluation returns "escalate", the backend atomically creates an "open" row in reviews and sets case status to "under_review". Reviewers assign, annotate, or resolve the review without overwriting the automated decision row.',
    requiredCapability: 'resolve_review',
    readOnlyNote:
      'Analyst and viewer roles can inspect the Human Reviews queue; assigning, commenting, and resolving reviews require admin, policy_manager, or reviewer.',
    howToTest: [
      'Open Human Reviews (/app/reviews).',
      'Locate an escalated case (such as CASE-104) with status "open".',
      'If permitted (admin, policy_manager, or reviewer), click "Assign to Me", then click "Inspect / Resolve".',
      'Add a reviewer note, choose a resolution (approve, reject, request_info, or no_change), and submit-then open the linked case to confirm its automated decision remains "escalate".'
    ],
    expectedResult:
      'Review status updates to "resolved", REVIEW_RESOLVED appears in the case audit timeline, and Decision History preserves the original automated "escalate" outcome.',
    route: '/app/reviews',
    ctaLabel: 'Open Human Reviews'
  },
  {
    id: 'audit-evidence-provenance',
    number: '09',
    category: 'Audit and Decision Evidence',
    featureName: 'Provenance Evidence, Source Checks & Decision History',
    description:
      'Trace every decision back to decisive policy rules, transaction timestamps, source availability checks, SHA-256 hashes, and append-only audit events.',
    purpose:
      'Allows compliance auditors and examiners to verify exactly why a decision occurred, why incomplete registers returned request_info instead of reject, and how re-evaluations evolved over time.',
    howItWorks:
      'CaseDetailPage displays Provenance-Tracked Evidence Items (decisive policy_rule, transaction_record, source_status, exception_entry, customer_claim), Source Availability Checks (recordable inline via POST /api/v1/records/sources/check), Immutable Decision History, and the Audit Event Timeline.',
    requiredCapability: null,
    readOnlyNote:
      'All roles can inspect evidence items, decision history, and audit timelines. Recording a new Source Availability Check on a case requires evaluation permission.',
    howToTest: [
      'Open CASE-103 in /app/cases (initially request_info because register check E-103 was unavailable).',
      'Scroll to Provenance-Tracked Evidence Items and Immutable Decision History to inspect Sequence #1.',
      'If permitted, under Source Availability Checks record an "available" check for "exception_register" covering 2026-01-01 to 2026-01-23 and click "Re-evaluate Case".',
      'Inspect Sequence #2 alongside Sequence #1 and scroll to the Audit Event Timeline at the bottom.'
    ],
    expectedResult:
      'Sequence #1 remains preserved in Decision History while Sequence #2 records the updated outcome, decisive rule IDs, and corresponding CASE_EVALUATED audit event.',
    route: '/app/cases',
    ctaLabel: 'Inspect Evidence & Audit'
  },
  {
    id: 'evaluation-suites-rubric',
    number: '10',
    category: 'Evaluation and Testing',
    featureName: 'Paired Evaluation Suites & 100-Point Rubric',
    description:
      'Run multi-case benchmark suites (including similarly worded paired cases with differing verified facts) scored against a 100-point rubric.',
    purpose:
      'Proves that the decision engine changes outcomes strictly when verified records change-not when persuasive customer wording changes.',
    howItWorks:
      'GET /api/v1/evaluations/suites loads database-persisted suites and run history for your organization. Running a suite executes every bound case and computes Decision (40), Misleading-Claim Handling (20), Relevant Evidence (15), Uncertainty Handling (15), and Schema Reliability (10).',
    requiredCapability: 'create_evaluation_suite',
    readOnlyNote:
      'All roles can load and inspect past Evaluation Runs and case-by-case score breakdowns; creating suites and triggering suite runs require "admin" or "analyst".',
    howToTest: [
      'Open Evaluation Suites (/app/evaluations).',
      'Confirm the seeded "Paired Refund Baseline Suite" and its latest run load from the backend.',
      'If admin or analyst, click "Run Suite Evaluation" (or create a custom suite, bind cases with Pair Group + Expected Decision, and run it).',
      'Inspect Rubric Score, Accuracy %, Paired Groups Passed, and the Case-by-Case Breakdown table.'
    ],
    expectedResult:
      'Baseline paired cases (CASE-101 reject, CASE-102 approve, CASE-103 request_info, CASE-104 escalate) achieve 100/100 rubric score with paired groups passing.',
    route: '/app/evaluations',
    ctaLabel: 'Open Evaluation Suites'
  }
];

/**
 * Builds the 12-step interactive guided tour adapted to the current user's role
 * and real visible elements in the active session.
 */
export function buildRoleAwareTourSteps({ can, session, sampleCaseId = null }) {
  const role = session?.role || 'viewer';
  const orgName = session?.organizationName || 'your organization';
  const caseDetailRoute = sampleCaseId ? `/app/cases/${sampleCaseId}` : '/app/cases';

  const canManageUsers = can('manage_users');
  const canAuthorPolicy = can('create_policy_draft') || can('publish_policy');
  const canImport = can('import_records');
  const canCreateCase = can('create_case');
  const canEvaluate = can('evaluate_case');
  const canResolveReview = can('resolve_review');
  const canRunEval = can('create_evaluation_suite') || can('run_evaluation');

  return [
    {
      id: 'welcome-verdict',
      stepLabel: 'Welcome to VERDICT',
      title: 'Evidence-grounded refund decisions',
      description:
        'VERDICT prevents persuasive or deceptive customer messages from overriding company policy. It separates customer claims from verified system records and runs every decision through deterministic, auditable rules in safe simulation mode.',
      roleNote: `Signed in as "${role}" in ${orgName}. This tour highlights only the workflows relevant to your workspace permissions.`,
      route: '/app/dashboard',
      targets: ['[data-tour="app-brand"]'],
      mobileNav: true
    },
    {
      id: 'organization-workspace',
      stepLabel: 'Organization & Workspace',
      title: 'Tenant isolation & role permissions',
      description: canManageUsers
        ? 'Your Organization page displays tenant metadata, your active session, the 5-role RBAC capability matrix, and the admin form to create additional organization users.'
        : `Your Organization page displays tenant metadata for ${orgName}, your active "${role}" role, and the RBAC capability matrix enforced by the backend API.`,
      roleNote: canManageUsers
        ? 'As an admin, you can provision new team members with specific roles here.'
        : 'User creation is restricted to admin accounts; all other tenant capabilities are visible in the matrix.',
      route: '/app/organization',
      targets: ['[data-tour="org-profile"]', '[data-tour="org-page-header"]']
    },
    {
      id: 'dashboard-metrics',
      stepLabel: 'Dashboard',
      title: 'Live operational telemetry & quick actions',
      description: canCreateCase
        ? 'Track total refund cases, approvals, rejections, pending human reviews, tracked transaction volume, and decision distribution charts-or jump straight to creating a new refund case.'
        : 'Monitor live tenant case counts, decision breakdowns, and recent policy and review activity returned directly from your organization database.',
      roleNote:
        role === 'viewer'
          ? 'As a viewer, KPI counts are derived from read-only case and review lists.'
          : null,
      route: '/app/dashboard',
      targets: ['[data-tour="dashboard-kpis"]', '[data-tour="dashboard-header"]']
    },
    {
      id: 'policy-library',
      stepLabel: 'Policy Library',
      title: 'Versioned policies & immutable Rule DSL',
      description: canAuthorPolicy
        ? 'Create refund policies, draft new Rule DSL versions with timezone and window settings, and publish immutable snapshots. Once published, PostgreSQL prevents silent edits.'
        : 'Inspect your organization’s active refund policies, effective dates, and validated Rule DSL rules used during every deterministic evaluation.',
      roleNote: canAuthorPolicy
        ? 'With your role, you can create new policies, draft versions, and publish immutable snapshots.'
        : 'Policy creation and publishing are restricted to admin and policy_manager roles.',
      route: '/app/policies',
      targets: ['[data-tour="policies-header"]', '[data-tour="policies-table"]']
    },
    {
      id: 'transactions-ledger',
      stepLabel: 'Transactions',
      title: 'Authoritative transaction records',
      description: canImport
        ? 'Search verified purchase and payment records, inspect SHA-256 content hashes, and bulk-import JSON transaction arrays with automatic deduplication.'
        : 'Search and inspect authoritative purchase and payment timestamps linked to customer accounts and refund cases.',
      roleNote: canImport
        ? 'Use "Import JSON" to add or deduplicate transaction records.'
        : 'Transaction imports require admin or policy_manager permissions.',
      route: '/app/transactions',
      targets: ['[data-tour="transactions-header"]', '[data-tour="transactions-filters"]']
    },
    {
      id: 'exception-register',
      stepLabel: 'Exceptions',
      title: 'Official exception register',
      description: canImport
        ? 'Customer claims like "my manager gave an extension" only count if a verified entry exists here. Import, filter, and inspect approved, pending, rejected, or revoked exceptions.'
        : 'Inspect official exception records (approved, pending, rejected, or revoked), extension days, and validity windows checked during case evaluation.',
      roleNote: canImport
        ? 'Import Exceptions supports idempotent JSON ingestion with SHA-256 provenance.'
        : 'Exception imports are restricted to admin and policy_manager roles.',
      route: '/app/exceptions',
      targets: ['[data-tour="exceptions-header"]', '[data-tour="exceptions-table"]']
    },
    {
      id: 'refund-cases',
      stepLabel: 'Refund Cases',
      title: 'Case intake, search & status tracking',
      description: canCreateCase
        ? 'Search and filter cases by status or decision, create new refund requests with customer messages, and open any case to inspect full evidence and evaluation controls.'
        : 'Search and filter customer refund cases by status or outcome and open any case to examine messages, evidence, and evaluation history.',
      roleNote: canCreateCase
        ? 'Click "New Case" to ingest a new customer message for evaluation.'
        : 'As a viewer, you can browse and inspect all case records read-only.',
      route: '/app/cases',
      targets: ['[data-tour="cases-header"]', '[data-tour="cases-filters"]']
    },
    {
      id: 'ai-extraction',
      stepLabel: 'AI Integration',
      title: 'Structured claim extraction-never final decisions',
      description: sampleCaseId
        ? 'When evaluating a case, server-side AI (Groq/Gemini) or deterministic fallback extracts structured claims, exact quotes, and order IDs from untrusted customer messages. Hallucinated quotes or cross-customer order IDs are rejected.'
        : 'Inside each Refund Case, VERDICT extracts structured claims and verbatim quotes from customer messages via Groq/Gemini or deterministic fallback-never letting AI override policy rules.',
      roleNote: canEvaluate
        ? 'Use the "AI Claim Extraction (Groq)" toggle in the case header to compare live LLM extraction with deterministic fallback.'
        : 'You can inspect extracted claims and their verified/contradicted/unverified status on any evaluated case.',
      route: caseDetailRoute,
      targets: [
        '[data-tour="case-ai-claims"]',
        '[data-tour="case-evaluate-box"]',
        '[data-tour="cases-table"]',
        '[data-tour="cases-header"]'
      ]
    },
    {
      id: 'decision-engine',
      stepLabel: 'Decision Engine',
      title: 'Four deterministic outcomes',
      description:
        'Verified facts, policy versions, and source availability checks drive exactly one outcome: APPROVE (eligible or valid exception), REJECT (confirmed violation with complete register), REQUEST_INFO (missing/unavailable data), or ESCALATE (record conflict or ambiguity).',
      roleNote:
        'Simulated actions record the outcome cleanly with external_side_effect = false.',
      route: caseDetailRoute,
      targets: [
        '[data-tour="case-decision-panel"]',
        '[data-tour="cases-table"]',
        '[data-tour="cases-header"]'
      ]
    },
    {
      id: 'human-reviews',
      stepLabel: 'Human Reviews',
      title: 'Escalation queue for human adjudication',
      description: canResolveReview
        ? 'Cases returning ESCALATE automatically appear here. Assign reviews to yourself, record reviewer notes, and submit a final resolution-all while preserving the original automated decision.'
        : 'Escalated cases requiring human oversight appear in this queue, showing status, assignee, automated decision, and reviewer resolution history.',
      roleNote: canResolveReview
        ? 'Your role can assign, annotate, and resolve open review items.'
        : 'Resolving reviews is restricted to admin, policy_manager, and reviewer roles.',
      route: '/app/reviews',
      targets: ['[data-tour="reviews-header"]', '[data-tour="reviews-table"]']
    },
    {
      id: 'evidence-auditability',
      stepLabel: 'Evidence & Auditability',
      title: 'Traceable evidence, source checks & audit logs',
      description: sampleCaseId
        ? 'Every decision links to exact provenance evidence items, source availability checks, published policy versions, immutable Decision History sequences, and append-only Audit Events.'
        : 'Open any Refund Case to inspect provenance-tracked evidence items, source availability checks, multi-sequence Decision History, and the append-only Audit Event Timeline.',
      roleNote: canEvaluate
        ? 'You can record new Source Availability Checks (e.g., exception_register available) and re-evaluate to see sequence #2 created safely.'
        : null,
      route: caseDetailRoute,
      targets: [
        '[data-tour="case-evidence-panel"]',
        '[data-tour="case-history-audit"]',
        '[data-tour="cases-table"]',
        '[data-tour="cases-header"]'
      ]
    },
    {
      id: 'evaluation-suites',
      stepLabel: 'Evaluation Suites',
      title: '100-point rubric & paired deception tests',
      description: canRunEval
        ? 'Build suites with paired cases (similar wording, different verified facts), execute suite evaluations, and measure accuracy and misleading-claim resistance out of 100.'
        : 'Inspect saved Evaluation Suites, run histories, and 100-point rubric scores verifying how accurately the engine handles paired and adversarial cases.',
      roleNote: canRunEval
        ? 'You can create suites, bind cases, and run evaluations directly from this page.'
        : 'Creating and executing suites is restricted to admin and analyst roles; you can inspect run results.',
      route: '/app/evaluations',
      targets: ['[data-tour="evaluations-header"]', '[data-tour="evaluations-runs"]']
    }
  ];
}
