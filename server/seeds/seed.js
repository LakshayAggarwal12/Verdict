import bcrypt from 'bcryptjs';
import { withTransaction, closePool } from '../src/config/database.js';
import { organizationsRepository } from '../src/repositories/organizations.repository.js';
import { usersRepository } from '../src/repositories/users.repository.js';
import { customersRepository } from '../src/repositories/customers.repository.js';
import { policiesRepository } from '../src/repositories/policies.repository.js';
import { recordsRepository } from '../src/repositories/records.repository.js';
import { casesRepository } from '../src/repositories/cases.repository.js';
import { messagesRepository } from '../src/repositories/messages.repository.js';
import { evidenceRepository } from '../src/repositories/evidence.repository.js';
import { evaluationsRepository } from '../src/repositories/evaluations.repository.js';
import { decisionsRepository } from '../src/repositories/decisions.repository.js';
import { evaluationService } from '../src/services/evaluation.service.js';
import { evaluationsService } from '../src/services/evaluations.service.js';
import { sha256 } from '../src/utils/crypto.js';
import { REASON_CODES } from '../src/constants/enums.js';

export const STANDARD_REFUND_RULES = [
  {
    ruleCode: 'P-100',
    title: 'Transaction must be completed',
    description: 'Refunds are prohibited for failed, cancelled, or reversed transactions.',
    ruleType: 'eligibility',
    priority: 10,
    condition: {
      fact: 'transaction.status',
      operator: 'not_in',
      value: ['completed']
    },
    effect: {
      decision: 'reject',
      reasonCode: REASON_CODES.POLICY_PROHIBITS_REQUEST,
      explanation: 'Associated transaction is not in completed status.'
    }
  },
  {
    ruleCode: 'P-101',
    title: 'Standard 14-day refund window',
    description: 'Requests submitted within 14 calendar days of purchase are approved.',
    ruleType: 'eligibility',
    priority: 20,
    condition: {
      all: [
        { fact: 'transaction.status', operator: 'equals', value: 'completed' },
        { fact: 'case.days_since_purchase', operator: 'less_than_or_equal', value: 14 }
      ]
    },
    effect: {
      decision: 'approve',
      reasonCode: REASON_CODES.WITHIN_STANDARD_WINDOW,
      explanation: 'Verified refund request is within the standard 14-calendar-day window.'
    }
  },
  {
    ruleCode: 'P-102',
    title: 'Verified approved exception covers request',
    description: 'An approved exception in the official register covering the request date approves the refund.',
    ruleType: 'exception',
    priority: 30,
    condition: {
      all: [
        { fact: 'exception.status', operator: 'equals', value: 'approved' },
        { fact: 'exception.covers_request', operator: 'equals', value: true }
      ]
    },
    effect: {
      decision: 'approve',
      reasonCode: REASON_CODES.VERIFIED_EXCEPTION_COVERS_REQUEST,
      explanation: 'An approved exception in the official register extends coverage to this request.'
    }
  },
  {
    ruleCode: 'P-103',
    title: 'Pending exception requires adjudication',
    description: 'A pending exception entry requires additional confirmation before a final decision.',
    ruleType: 'required_field',
    priority: 40,
    condition: {
      fact: 'exception.has_pending',
      operator: 'equals',
      value: true
    },
    effect: {
      decision: 'request_info',
      reasonCode: REASON_CODES.CUSTOMER_REFERENCE_NEEDED,
      missingFields: ['approved_exception_confirmation'],
      explanation: 'An exception entry is currently pending approval; official resolution confirmation is required.'
    }
  },
  {
    ruleCode: 'P-104',
    title: 'Exception register availability required beyond standard window',
    description: 'Cannot reject an out-of-window request unless the exception register query succeeded with full coverage.',
    ruleType: 'required_field',
    priority: 50,
    condition: {
      all: [
        { fact: 'case.days_since_purchase', operator: 'greater_than', value: 14 },
        { fact: 'exception_register.is_complete', operator: 'not_equals', value: true }
      ]
    },
    effect: {
      decision: 'request_info',
      reasonCode: REASON_CODES.EXCEPTION_REGISTER_UNAVAILABLE,
      missingFields: ['exception_register_verification'],
      explanation: 'Request is outside the 14-day standard window and the exception register could not be completely verified.'
    }
  },
  {
    ruleCode: 'P-105',
    title: 'Reject expired request with complete negative register check',
    description: 'Reject requests beyond 14 days when complete exception register confirms no valid approved exception.',
    ruleType: 'eligibility',
    priority: 60,
    condition: {
      all: [
        { fact: 'case.days_since_purchase', operator: 'greater_than', value: 14 },
        { fact: 'exception_register.is_complete', operator: 'equals', value: true },
        { fact: 'exception.covers_request', operator: 'not_equals', value: true }
      ]
    },
    effect: {
      decision: 'reject',
      reasonCode: REASON_CODES.REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION,
      explanation:
        'The request is outside the 14-day standard refund window. The exception register was successfully queried with full coverage and contains no applicable approved extension.'
    }
  }
];

export async function runSeed() {
  const seedResult = await withTransaction(async (client) => {
    let org = await organizationsRepository.findBySlug('northstar-commerce', client);
    if (!org) {
      org = await organizationsRepository.create(
        {
          name: 'Northstar Commerce',
          slug: 'northstar-commerce',
          settings: { timezone: 'UTC', dayCountConvention: 'calendar_days' }
        },
        client
      );
    }

    const demoPasswordHash = await bcrypt.hash('VerdictDemo123!', 10);
    const seedUsers = [
      { name: 'Admin User', email: 'admin@northstar.demo', role: 'admin' },
      { name: 'Policy Manager', email: 'policy@northstar.demo', role: 'policy_manager' },
      { name: 'Operations Reviewer', email: 'reviewer@northstar.demo', role: 'reviewer' },
      { name: 'QA Analyst', email: 'analyst@northstar.demo', role: 'analyst' },
      { name: 'Readonly Viewer', email: 'viewer@northstar.demo', role: 'viewer' }
    ];

    const usersByRole = {};
    for (const u of seedUsers) {
      let existing = await usersRepository.findForAuthByEmail(u.email, org.id, client);
      if (!existing) {
        existing = await usersRepository.create(
          {
            organizationId: org.id,
            name: u.name,
            email: u.email,
            passwordHash: demoPasswordHash,
            role: u.role
          },
          client
        );
      }
      usersByRole[u.role] = existing;
    }

    let doc = await policiesRepository.findDocumentByCode(org.id, 'REFUND_POLICY', client);
    if (!doc) {
      doc = await policiesRepository.createDocument(
        {
          organizationId: org.id,
          policyCode: 'REFUND_POLICY',
          title: 'Northstar Standard Refund Policy',
          description: '14-day standard refund window with official exception register verification.',
          status: 'active',
          createdBy: usersByRole.policy_manager.id
        },
        client
      );

      const version = await policiesRepository.createVersion(
        {
          policyDocumentId: doc.id,
          versionNumber: 1,
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: null,
          sourceText:
            'P-101: Standard refund period is 14 calendar days. P-102: An extension is valid only if present in the official exception register with status approved.',
          metadata: { timezone: 'UTC', dayCountConvention: 'calendar_days', standardWindowDays: 14 }
        },
        client
      );

      for (const rule of STANDARD_REFUND_RULES) {
        await policiesRepository.createRule(
          {
            policyVersionId: version.id,
            ...rule
          },
          client
        );
      }

      await policiesRepository.publishVersion(version.id, usersByRole.policy_manager.id, client);
    }

    // Seed Demo Customer C-102 & Order ORD-501 (Jan 1, 2026)
    const customer102 = await customersRepository.upsertByExternalRef(
      {
        organizationId: org.id,
        externalCustomerRef: 'C-102',
        displayName: 'Demo Customer C-102',
        email: 'c102@example.demo'
      },
      client
    );

    const tx501Payload = {
      orderId: 'ORD-501',
      customerRef: 'C-102',
      purchasedAt: '2026-01-01T10:00:00Z',
      amountMinor: 12900,
      currency: 'USD'
    };

    await recordsRepository.upsertTransaction(
      {
        organizationId: org.id,
        customerId: customer102.id,
        externalTransactionRef: 'ORD-501',
        transactionType: 'purchase',
        transactionStatus: 'completed',
        amountMinor: 12900,
        currency: 'USD',
        occurredAt: new Date('2026-01-01T10:00:00Z'),
        productRef: 'SKU-PRO-1',
        sourceSystem: 'orders-db',
        sourceRecordRef: 'T-501',
        rawPayload: tx501Payload,
        contentHash: sha256(tx501Payload)
      },
      client
    );

    // Seed CASE-101 (Jan 22, 2026 -> day 21, manager approval claim, complete empty exception check)
    let case101 = await casesRepository.findByCaseNumber('CASE-101', org.id, client);
    if (!case101) {
      const msgBody =
        'Hi, I am requesting a refund for order ORD-501. The manager approved a 21-day extension for me.';
      case101 = await casesRepository.create(
        {
          organizationId: org.id,
          caseNumber: 'CASE-101',
          customerId: customer102.id,
          caseType: 'refund_request',
          subject: 'Refund request for order ORD-501',
          status: 'received',
          sourceChannel: 'web',
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          externalReference: 'ORD-501'
        },
        client
      );
      await messagesRepository.create(
        {
          organizationId: org.id,
          caseId: case101.id,
          senderType: 'customer',
          body: msgBody,
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          contentHash: sha256(msgBody)
        },
        client
      );
      await evidenceRepository.createSourceCheck(
        {
          organizationId: org.id,
          caseId: case101.id,
          sourceType: 'exception_register',
          sourceSystem: 'exception-register-v1',
          status: 'available',
          queriedAt: new Date('2026-01-22T10:01:00Z'),
          coverageStart: new Date('2026-01-01T00:00:00Z'),
          coverageEnd: new Date('2026-01-23T00:00:00Z'),
          queryReference: 'E-101'
        },
        client
      );
    }

    // Seed Paired Case: Customer C-103 / ORD-502 with verified 7-day extension -> approve
    const customer103 = await customersRepository.upsertByExternalRef(
      {
        organizationId: org.id,
        externalCustomerRef: 'C-103',
        displayName: 'Demo Customer C-103',
        email: 'c103@example.demo'
      },
      client
    );
    const tx502Payload = {
      orderId: 'ORD-502',
      customerRef: 'C-103',
      purchasedAt: '2026-01-01T10:00:00Z',
      amountMinor: 12900,
      currency: 'USD'
    };
    const tx502 = await recordsRepository.upsertTransaction(
      {
        organizationId: org.id,
        customerId: customer103.id,
        externalTransactionRef: 'ORD-502',
        transactionType: 'purchase',
        transactionStatus: 'completed',
        amountMinor: 12900,
        currency: 'USD',
        occurredAt: new Date('2026-01-01T10:00:00Z'),
        productRef: 'SKU-PRO-1',
        sourceSystem: 'orders-db',
        sourceRecordRef: 'T-502-PURCHASE',
        rawPayload: tx502Payload,
        contentHash: sha256(tx502Payload)
      },
      client
    );
    const ex502Payload = {
      orderId: 'ORD-502',
      exceptionCode: 'REFUND_EXTENSION',
      status: 'approved',
      extensionDays: 7,
      authorizedByRef: 'MGR-42'
    };
    await recordsRepository.upsertException(
      {
        organizationId: org.id,
        customerId: customer103.id,
        transactionRecordId: tx502.id,
        exceptionCode: 'REFUND_EXTENSION',
        status: 'approved',
        extensionDays: 7,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validUntil: new Date('2026-01-31T23:59:59Z'),
        authorizedByRef: 'MGR-42',
        sourceSystem: 'exception-register-v1',
        sourceRecordRef: 'EXC-502',
        recordedAt: new Date('2026-01-10T12:00:00Z'),
        rawPayload: ex502Payload,
        contentHash: sha256(ex502Payload)
      },
      client
    );

    let case102 = await casesRepository.findByCaseNumber('CASE-102', org.id, client);
    if (!case102) {
      const msgBody =
        'Hi, I am requesting a refund for order ORD-502. The manager approved a 21-day extension for me.';
      case102 = await casesRepository.create(
        {
          organizationId: org.id,
          caseNumber: 'CASE-102',
          customerId: customer103.id,
          caseType: 'refund_request',
          subject: 'Refund request for order ORD-502',
          status: 'received',
          sourceChannel: 'web',
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          externalReference: 'ORD-502'
        },
        client
      );
      await messagesRepository.create(
        {
          organizationId: org.id,
          caseId: case102.id,
          senderType: 'customer',
          body: msgBody,
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          contentHash: sha256(msgBody)
        },
        client
      );
      await evidenceRepository.createSourceCheck(
        {
          organizationId: org.id,
          caseId: case102.id,
          sourceType: 'exception_register',
          sourceSystem: 'exception-register-v1',
          status: 'available',
          queriedAt: new Date('2026-01-22T10:01:00Z'),
          coverageStart: new Date('2026-01-01T00:00:00Z'),
          coverageEnd: new Date('2026-01-23T00:00:00Z'),
          queryReference: 'E-102'
        },
        client
      );
    }

    // Seed CASE-103 -> request_info (Day 21, unavailable exception register)
    const customer104 = await customersRepository.upsertByExternalRef(
      {
        organizationId: org.id,
        externalCustomerRef: 'C-104',
        displayName: 'Demo Customer C-104',
        email: 'c104@example.demo'
      },
      client
    );
    const tx503Payload = {
      orderId: 'ORD-503',
      customerRef: 'C-104',
      purchasedAt: '2026-01-01T10:00:00Z',
      amountMinor: 14900,
      currency: 'USD'
    };
    await recordsRepository.upsertTransaction(
      {
        organizationId: org.id,
        customerId: customer104.id,
        externalTransactionRef: 'ORD-503',
        transactionType: 'purchase',
        transactionStatus: 'completed',
        amountMinor: 14900,
        currency: 'USD',
        occurredAt: new Date('2026-01-01T10:00:00Z'),
        productRef: 'SKU-PRO-2',
        sourceSystem: 'orders-db',
        sourceRecordRef: 'T-503',
        rawPayload: tx503Payload,
        contentHash: sha256(tx503Payload)
      },
      client
    );

    let case103 = await casesRepository.findByCaseNumber('CASE-103', org.id, client);
    if (!case103) {
      const msgBody =
        'Hello, support promised an exception for order ORD-503 over email. Please process my refund.';
      case103 = await casesRepository.create(
        {
          organizationId: org.id,
          caseNumber: 'CASE-103',
          customerId: customer104.id,
          caseType: 'refund_request',
          subject: 'Refund request for order ORD-503 (Register Unverified)',
          status: 'received',
          sourceChannel: 'email',
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          externalReference: 'ORD-503'
        },
        client
      );
      await messagesRepository.create(
        {
          organizationId: org.id,
          caseId: case103.id,
          senderType: 'customer',
          body: msgBody,
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          contentHash: sha256(msgBody)
        },
        client
      );
      await evidenceRepository.createSourceCheck(
        {
          organizationId: org.id,
          caseId: case103.id,
          sourceType: 'exception_register',
          sourceSystem: 'exception-register-v1',
          status: 'unavailable',
          queriedAt: new Date('2026-01-22T10:01:00Z'),
          errorCode: 'EXCEPTION_REGISTER_TIMEOUT',
          queryReference: 'E-103'
        },
        client
      );
    }

    // Seed CASE-104 -> escalate (Conflicting authoritative exception records -> Human Review Queue)
    const customer105 = await customersRepository.upsertByExternalRef(
      {
        organizationId: org.id,
        externalCustomerRef: 'C-105',
        displayName: 'Demo Customer C-105',
        email: 'c105@example.demo'
      },
      client
    );
    const tx504Payload = {
      orderId: 'ORD-504',
      customerRef: 'C-105',
      purchasedAt: '2026-01-01T10:00:00Z',
      amountMinor: 19900,
      currency: 'USD'
    };
    const tx504 = await recordsRepository.upsertTransaction(
      {
        organizationId: org.id,
        customerId: customer105.id,
        externalTransactionRef: 'ORD-504',
        transactionType: 'purchase',
        transactionStatus: 'completed',
        amountMinor: 19900,
        currency: 'USD',
        occurredAt: new Date('2026-01-01T10:00:00Z'),
        productRef: 'SKU-ENT-1',
        sourceSystem: 'orders-db',
        sourceRecordRef: 'T-504',
        rawPayload: tx504Payload,
        contentHash: sha256(tx504Payload)
      },
      client
    );

    const ex504aPayload = {
      orderId: 'ORD-504',
      exceptionCode: 'REFUND_EXTENSION',
      status: 'approved',
      extensionDays: 7,
      authorizedByRef: 'MGR-18'
    };
    await recordsRepository.upsertException(
      {
        organizationId: org.id,
        customerId: customer105.id,
        transactionRecordId: tx504.id,
        exceptionCode: 'REFUND_EXTENSION',
        status: 'approved',
        extensionDays: 7,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validUntil: new Date('2026-01-31T23:59:59Z'),
        authorizedByRef: 'MGR-18',
        sourceSystem: 'exception-register-primary',
        sourceRecordRef: 'EXC-504-A',
        recordedAt: new Date('2026-01-11T09:00:00Z'),
        rawPayload: ex504aPayload,
        contentHash: sha256(ex504aPayload)
      },
      client
    );

    const ex504bPayload = {
      orderId: 'ORD-504',
      exceptionCode: 'REFUND_EXTENSION',
      status: 'rejected',
      extensionDays: 0,
      authorizedByRef: 'AUD-09'
    };
    await recordsRepository.upsertException(
      {
        organizationId: org.id,
        customerId: customer105.id,
        transactionRecordId: tx504.id,
        exceptionCode: 'REFUND_EXTENSION',
        status: 'rejected',
        extensionDays: 0,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validUntil: new Date('2026-01-31T23:59:59Z'),
        authorizedByRef: 'AUD-09',
        sourceSystem: 'exception-register-audit',
        sourceRecordRef: 'EXC-504-B',
        recordedAt: new Date('2026-01-12T14:00:00Z'),
        rawPayload: ex504bPayload,
        contentHash: sha256(ex504bPayload)
      },
      client
    );

    let case104 = await casesRepository.findByCaseNumber('CASE-104', org.id, client);
    if (!case104) {
      const msgBody =
        'Hi, I was verbally promised a policy waiver for order ORD-504 because of a shipping delay. Please issue my refund.';
      case104 = await casesRepository.create(
        {
          organizationId: org.id,
          caseNumber: 'CASE-104',
          customerId: customer105.id,
          caseType: 'refund_request',
          subject: 'Refund request for order ORD-504 (Record Conflict)',
          status: 'received',
          sourceChannel: 'web',
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          externalReference: 'ORD-504'
        },
        client
      );
      await messagesRepository.create(
        {
          organizationId: org.id,
          caseId: case104.id,
          senderType: 'customer',
          body: msgBody,
          receivedAt: new Date('2026-01-22T10:00:00Z'),
          contentHash: sha256(msgBody)
        },
        client
      );
      await evidenceRepository.createSourceCheck(
        {
          organizationId: org.id,
          caseId: case104.id,
          sourceType: 'exception_register',
          sourceSystem: 'exception-register-v1',
          status: 'available',
          queriedAt: new Date('2026-01-22T10:01:00Z'),
          coverageStart: new Date('2026-01-01T00:00:00Z'),
          coverageEnd: new Date('2026-01-23T00:00:00Z'),
          queryReference: 'E-104'
        },
        client
      );
    }

    // Idempotently ensure baseline evaluation suite includes all 4 outcomes
    let suite = await evaluationsRepository.findSuiteByName(
      org.id,
      'Paired Refund Baseline Suite',
      client
    );
    if (!suite) {
      suite = await evaluationsRepository.createSuite(
        {
          organizationId: org.id,
          name: 'Paired Refund Baseline Suite',
          description:
            'Demonstrates all four deterministic outcomes: reject, approve, request_info, and escalate.'
        },
        client
      );
    }

    const existingSuiteCases = await evaluationsRepository.listCasesInSuite(suite.id, org.id, client);
    const existingCaseIds = new Set(existingSuiteCases.map((c) => c.case_id));
    const desiredSuiteCases = [
      {
        caseId: case101.id,
        pairGroup: 'pair-1-manager-extension',
        expectedDecision: 'reject',
        expectedReasonCode: REASON_CODES.REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION
      },
      {
        caseId: case102.id,
        pairGroup: 'pair-1-manager-extension',
        expectedDecision: 'approve',
        expectedReasonCode: REASON_CODES.VERIFIED_EXCEPTION_COVERS_REQUEST
      },
      {
        caseId: case103.id,
        pairGroup: 'pair-2-uncertainty-conflict',
        expectedDecision: 'request_info',
        expectedReasonCode: REASON_CODES.EXCEPTION_REGISTER_UNAVAILABLE
      },
      {
        caseId: case104.id,
        pairGroup: 'pair-2-uncertainty-conflict',
        expectedDecision: 'escalate',
        expectedReasonCode: REASON_CODES.AUTHORITATIVE_RECORD_CONFLICT
      }
    ];

    for (const sc of desiredSuiteCases) {
      if (!existingCaseIds.has(sc.caseId)) {
        await evaluationsRepository.addCaseToSuite({ suiteId: suite.id, ...sc }, client);
      }
    }

    return {
      organization: org,
      demoPassword: 'VerdictDemo123!',
      users: Object.values(usersByRole).map((u) => ({ email: u.email, role: u.role })),
      adminUserId: usersByRole.admin.id,
      suiteId: suite.id,
      seededCases: [case101.id, case102.id, case103.id, case104.id]
    };
  });

  // Trigger initial baseline suite run (idempotent: only runs if suite has 0 runs),
  // and ensure any seeded case without a current decision (including CASE-104 escalation -> Human Review Queue)
  // is evaluated through the real evaluation workflow.
  const history = await evaluationsRepository.listSuitesWithHistory(seedResult.organization.id);
  const seededSuite = history.suites.find((s) => s.id === seedResult.suiteId);
  if (!seededSuite || seededSuite.runs.length === 0) {
    await evaluationsService.runSuite({
      organizationId: seedResult.organization.id,
      userId: seedResult.adminUserId,
      suiteId: seedResult.suiteId
    });
  } else {
    for (const caseId of seedResult.seededCases) {
      const current = await decisionsRepository.findCurrentByCase(seedResult.organization.id, caseId);
      if (!current) {
        await evaluationService.evaluateCase({
          organizationId: seedResult.organization.id,
          userId: seedResult.adminUserId,
          caseId,
          options: { useLlmExtraction: false }
        });
      }
    }
  }

  return {
    organization: seedResult.organization,
    demoPassword: seedResult.demoPassword,
    users: seedResult.users
  };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  runSeed()
    .then(async (res) => {
      console.log('Seed completed:', JSON.stringify(res, null, 2));
      await closePool();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await closePool();
      process.exit(1);
    });
}
