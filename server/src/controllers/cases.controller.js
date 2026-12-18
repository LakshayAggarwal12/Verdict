import { casesService } from '../services/cases.service.js';
import { evaluationService } from '../services/evaluation.service.js';
import { hashIp } from '../utils/crypto.js';

export const casesController = {
  async create(req, res, next) {
    try {
      const idempotencyKey = req.headers['idempotency-key'] || null;
      const result = await casesService.createCase({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        payload: req.validatedBody,
        idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : null,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(result.statusCode).json({ data: result.body });
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const result = await casesService.listCases(req.auth.organizationId, req.validatedQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async getDetail(req, res, next) {
    try {
      const result = await casesService.getCaseDetail(
        req.auth.organizationId,
        req.validatedParams.caseId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async appendMessage(req, res, next) {
    try {
      const msg = await casesService.appendMessage({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        caseId: req.validatedParams.caseId,
        payload: req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: msg });
    } catch (err) {
      next(err);
    }
  },

  async evaluate(req, res, next) {
    try {
      const idempotencyKey = req.headers['idempotency-key'] || null;
      const result = await evaluationService.evaluateCase({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        caseId: req.validatedParams.caseId,
        options: req.validatedBody,
        idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : null,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(result.statusCode).json({ data: result.body });
    } catch (err) {
      next(err);
    }
  },

  async getDecision(req, res, next) {
    try {
      const decision = await casesService.getCurrentDecision(
        req.auth.organizationId,
        req.validatedParams.caseId
      );
      res.status(200).json({ data: decision });
    } catch (err) {
      next(err);
    }
  },

  async getTimeline(req, res, next) {
    try {
      const timeline = await casesService.getTimeline(
        req.auth.organizationId,
        req.validatedParams.caseId
      );
      res.status(200).json({ data: timeline });
    } catch (err) {
      next(err);
    }
  }
};
