import { policiesService } from '../services/policies.service.js';
import { hashIp } from '../utils/crypto.js';

export const policiesController = {
  async create(req, res, next) {
    try {
      const policy = await policiesService.createPolicy({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        payload: req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: policy });
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const result = await policiesService.listPolicies(req.auth.organizationId, req.validatedQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async getDetail(req, res, next) {
    try {
      const detail = await policiesService.getPolicyDetail(
        req.auth.organizationId,
        req.validatedParams.policyId
      );
      res.status(200).json({ data: detail });
    } catch (err) {
      next(err);
    }
  },

  async createVersion(req, res, next) {
    try {
      const created = await policiesService.createVersion({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        policyId: req.validatedParams.policyId,
        payload: req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  },

  async publishVersion(req, res, next) {
    try {
      const allowOverlap = Boolean(req.validatedBody?.allowOverlap);
      const published = await policiesService.publishVersion({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        policyId: req.validatedParams.policyId,
        versionId: req.validatedParams.versionId,
        allowOverlap,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(200).json({ data: published });
    } catch (err) {
      next(err);
    }
  },

  async listRules(req, res, next) {
    try {
      const result = await policiesService.listRules(
        req.auth.organizationId,
        req.validatedParams.policyId,
        req.validatedParams.versionId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
};
