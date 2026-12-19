export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'VERDICT API',
    version: '1.0.0',
    description:
      'Evidence-grounded deterministic policy decision engine API. Evaluates customer requests against versioned policy rules, transaction records, and authoritative exception registers.'
  },
  servers: [{ url: '/api/v1', description: 'API v1 base path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'verdict_access_token'
      }
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message', 'details', 'requestId'],
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: { type: 'array', items: { type: 'object' } },
              requestId: { type: 'string' }
            }
          }
        }
      },
      DecisionResponse: {
        type: 'object',
        required: ['case_id', 'decision', 'reason_code', 'evidence_ids', 'missing_fields', 'explanation'],
        properties: {
          case_id: { type: 'string' },
          decision: { type: 'string', enum: ['approve', 'reject', 'request_info', 'escalate'] },
          reason_code: { type: 'string' },
          evidence_ids: { type: 'array', items: { type: 'string' } },
          missing_fields: { type: 'array', items: { type: 'string' } },
          explanation: { type: 'string' },
          decision_id: { type: 'string', format: 'uuid' },
          sequence_number: { type: 'integer' },
          policy_version_id: { type: 'string', format: 'uuid' },
          engine_version: { type: 'string' },
          evaluated_at: { type: 'string', format: 'date-time' }
        }
      }
    }
  },
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
  paths: {
    '/auth/register': { post: { summary: 'Register organization/user', security: [] } },
    '/auth/login': { post: { summary: 'Authenticate user', security: [] } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token', security: [] } },
    '/auth/logout': { post: { summary: 'Revoke refresh token and clear cookies' } },
    '/auth/me': { get: { summary: 'Return authenticated user context' } },
    '/cases': {
      post: { summary: 'Create case and initial customer message' },
      get: { summary: 'List paginated tenant cases' }
    },
    '/cases/{caseId}': { get: { summary: 'Get case detail with evidence and decision history' } },
    '/cases/{caseId}/messages': { post: { summary: 'Append immutable message to case' } },
    '/cases/{caseId}/evaluate': { post: { summary: 'Run claim extraction, evidence validation, and deterministic decision' } },
    '/cases/{caseId}/decision': { get: { summary: 'Get current decision for case' } },
    '/cases/{caseId}/timeline': { get: { summary: 'Get chronological audit/evidence timeline' } },
    '/policies': {
      post: { summary: 'Create policy document' },
      get: { summary: 'List policy documents' }
    },
    '/policies/{policyId}': { get: { summary: 'Get policy document and versions' } },
    '/policies/{policyId}/versions': { post: { summary: 'Create draft policy version with validated DSL rules' } },
    '/policies/{policyId}/versions/{versionId}/publish': { post: { summary: 'Publish immutable policy version' } },
    '/policies/{policyId}/versions/{versionId}/rules': { get: { summary: 'List rules for a policy version' } },
    '/records/transactions/import': { post: { summary: 'Idempotently import authoritative transaction records' } },
    '/records/transactions': { get: { summary: 'List transaction records' } },
    '/records/exceptions/import': { post: { summary: 'Idempotently import exception register entries' } },
    '/records/exceptions': { get: { summary: 'List exception entries' } },
    '/records/sources/check': { post: { summary: 'Record authoritative source availability and coverage check' } },
    '/reviews': { get: { summary: 'List escalated human review queue' } },
    '/reviews/{reviewId}/assign': { post: { summary: 'Assign review to reviewer' } },
    '/reviews/{reviewId}/resolve': { post: { summary: 'Resolve or dismiss review without altering automated decision' } },
    '/reviews/{reviewId}/note': { post: { summary: 'Append reviewer note' } },
    '/evaluations/suites': {
      get: { summary: 'List evaluation suites and execution run history' },
      post: { summary: 'Create evaluation suite' }
    },
    '/evaluations/suites/{suiteId}/cases': { post: { summary: 'Add paired/test cases to suite' } },
    '/evaluations/suites/{suiteId}/run': { post: { summary: 'Execute evaluation suite and compute 100-point rubric score' } },
    '/evaluations/runs/{runId}': { get: { summary: 'Get evaluation run summary and results' } },
    '/evaluations/runs/{runId}/results': { get: { summary: 'Get evaluation run results breakdown' } },
    '/health': { get: { summary: 'Service liveness check', security: [] } },
    '/ready': { get: { summary: 'Database readiness check', security: [] } },
    '/metrics': { get: { summary: 'Tenant decision, source failure, and review metrics' } }
  }
};
