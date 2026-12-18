import { recordsService } from '../services/records.service.js';
import { hashIp } from '../utils/crypto.js';

export const recordsController = {
  async importTransactions(req, res, next) {
    try {
      const result = await recordsService.importTransactions({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        records: req.validatedBody.records,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async listTransactions(req, res, next) {
    try {
      const result = await recordsService.listTransactions(
        req.auth.organizationId,
        req.validatedQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async importExceptions(req, res, next) {
    try {
      const result = await recordsService.importExceptions({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        records: req.validatedBody.records,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async listExceptions(req, res, next) {
    try {
      const result = await recordsService.listExceptions(
        req.auth.organizationId,
        req.validatedQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async recordSourceCheck(req, res, next) {
    try {
      const check = await recordsService.recordSourceCheck({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        payload: req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: check });
    } catch (err) {
      next(err);
    }
  }
};
