import { reviewsService } from '../services/reviews.service.js';
import { hashIp } from '../utils/crypto.js';

export const reviewsController = {
  async list(req, res, next) {
    try {
      const result = await reviewsService.listReviews(req.auth.organizationId, req.validatedQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async assign(req, res, next) {
    try {
      const updated = await reviewsService.assignReview({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        reviewId: req.validatedParams.reviewId,
        assignedTo: req.validatedBody.assignedTo,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  },

  async resolve(req, res, next) {
    try {
      const updated = await reviewsService.resolveReview({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        reviewId: req.validatedParams.reviewId,
        ...req.validatedBody,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  },

  async addNote(req, res, next) {
    try {
      const note = await reviewsService.addNote({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        reviewId: req.validatedParams.reviewId,
        note: req.validatedBody.note,
        requestMeta: { requestId: req.id, ipHash: hashIp(req.ip) }
      });
      res.status(201).json({ data: note });
    } catch (err) {
      next(err);
    }
  }
};
