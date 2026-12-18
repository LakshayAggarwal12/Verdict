import { withTransaction } from '../config/database.js';
import { policiesRepository } from '../repositories/policies.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { formatPaginatedResponse, parsePagination } from '../utils/pagination.js';

export const policiesService = {
  async createPolicy({ organizationId, userId, payload, requestMeta = {} }) {
    const existing = await policiesRepository.findDocumentByCode(organizationId, payload.policyCode);
    if (existing) {
      throw new ConflictError(`Policy code "${payload.policyCode}" already exists.`);
    }

    return withTransaction(async (client) => {
      const doc = await policiesRepository.createDocument(
        {
          organizationId,
          policyCode: payload.policyCode,
          title: payload.title,
          description: payload.description || null,
          status: 'draft',
          createdBy: userId
        },
        client
      );

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          eventType: 'POLICY_DOCUMENT_CREATED',
          entityType: 'policy_document',
          entityId: doc.id,
          afterState: { policyCode: doc.policy_code, status: doc.status },
          metadata: requestMeta
        },
        client
      );

      return doc;
    });
  },

  async listPolicies(organizationId, query) {
    const pagination = parsePagination(query);
    const { rows, total } = await policiesRepository.listDocuments(organizationId, {
      status: query.status,
      limit: pagination.limit,
      offset: pagination.offset
    });
    return formatPaginatedResponse(rows, total, pagination);
  },

  async getPolicyDetail(organizationId, policyId) {
    const doc = await policiesRepository.findDocumentById(policyId, organizationId);
    if (!doc) {
      throw new NotFoundError('Policy document not found.');
    }
    const versions = await policiesRepository.listVersionsByDocument(policyId, organizationId);
    return { policy: doc, versions };
  },

  async createVersion({ organizationId, userId, policyId, payload, requestMeta = {} }) {
    const doc = await policiesRepository.findDocumentById(policyId, organizationId);
    if (!doc) {
      throw new NotFoundError('Policy document not found.');
    }

    return withTransaction(async (client) => {
      const versionNumber = await policiesRepository.getNextVersionNumber(policyId, client);
      const version = await policiesRepository.createVersion(
        {
          policyDocumentId: policyId,
          versionNumber,
          effectiveFrom: new Date(payload.effectiveFrom),
          effectiveTo: payload.effectiveTo ? new Date(payload.effectiveTo) : null,
          sourceText: payload.sourceText,
          metadata: payload.metadata || {}
        },
        client
      );

      const createdRules = [];
      for (const rule of payload.rules) {
        const savedRule = await policiesRepository.createRule(
          {
            policyVersionId: version.id,
            ruleCode: rule.ruleCode,
            title: rule.title,
            description: rule.description,
            ruleType: rule.ruleType,
            priority: rule.priority,
            condition: rule.condition,
            effect: rule.effect,
            isActive: rule.isActive
          },
          client
        );
        createdRules.push(savedRule);
      }

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          eventType: 'POLICY_VERSION_CREATED',
          entityType: 'policy_version',
          entityId: version.id,
          afterState: {
            policyId,
            versionNumber: version.version_number,
            ruleCount: createdRules.length
          },
          metadata: requestMeta
        },
        client
      );

      return { version, rules: createdRules };
    });
  },

  async publishVersion({
    organizationId,
    userId,
    policyId,
    versionId,
    allowOverlap = false,
    requestMeta = {}
  }) {
    const version = await policiesRepository.findVersionById(versionId, organizationId);
    if (!version || version.policy_document_id !== policyId) {
      throw new NotFoundError('Policy version not found.');
    }
    if (version.status === 'published') {
      throw new ConflictError('Policy version is already published and immutable.');
    }
    if (version.status !== 'draft') {
      throw new ConflictError(`Cannot publish policy version in status "${version.status}".`);
    }

    return withTransaction(async (client) => {
      if (!allowOverlap) {
        const overlapping = await policiesRepository.findOverlappingPublishedVersions(
          policyId,
          version.effective_from,
          version.effective_to,
          version.id,
          client
        );
        if (overlapping.length > 0) {
          throw new ConflictError(
            'Published policy version effective period overlaps with an existing published version.',
            overlapping.map((o) => ({
              versionId: o.id,
              versionNumber: o.version_number,
              effectiveFrom: o.effective_from,
              effectiveTo: o.effective_to
            }))
          );
        }
      }

      const published = await policiesRepository.publishVersion(versionId, userId, client);
      await policiesRepository.updateDocumentStatus(policyId, organizationId, 'active', client);

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          eventType: 'POLICY_VERSION_PUBLISHED',
          entityType: 'policy_version',
          entityId: published.id,
          beforeState: { status: 'draft' },
          afterState: { status: 'published', publishedAt: published.published_at },
          metadata: requestMeta
        },
        client
      );

      return published;
    });
  },

  async listRules(organizationId, policyId, versionId) {
    const version = await policiesRepository.findVersionById(versionId, organizationId);
    if (!version || version.policy_document_id !== policyId) {
      throw new NotFoundError('Policy version not found.');
    }
    const rules = await policiesRepository.listRulesByVersion(versionId, organizationId);
    return { version, rules };
  }
};
