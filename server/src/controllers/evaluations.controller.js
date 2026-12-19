import { evaluationsService } from '../services/evaluations.service.js';
import { hashIp } from '../utils/crypto.js';

export const evaluationsController = {
  async createSuite(req, res, next) {
    try {
      const suite = await evaluationsService.createSuite({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        payload: req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: suite });
    } catch (err) {
      next(err);
    }
  },

  async addCases(req, res, next) {
    try {
      const added = await evaluationsService.addCasesToSuite({
        organizationId: req.auth.organizationId,
        suiteId: req.validatedParams.suiteId,
        cases: req.validatedBody.cases
      });
      res.status(201).json({ data: added });
    } catch (err) {
      next(err);
    }
  },

  async runSuite(req, res, next) {
    try {
      const result = await evaluationsService.runSuite({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        suiteId: req.validatedParams.suiteId,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async listSuites(req, res, next) {
    try {
      const result = await evaluationsService.listSuites(req.auth.organizationId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async getRun(req, res, next) {
    try {
      const result = await evaluationsService.getRun(
        req.auth.organizationId,
        req.validatedParams.runId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async getRunResults(req, res, next) {
    try {
      const result = await evaluationsService.getRunResults(
        req.auth.organizationId,
        req.validatedParams.runId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
};
