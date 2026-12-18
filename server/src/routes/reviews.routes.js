import { Router } from 'express';
import { reviewsController } from '../controllers/reviews.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  addReviewNoteSchema,
  assignReviewSchema,
  listReviewsQuerySchema,
  resolveReviewSchema,
  reviewIdParamSchema
} from '../validators/reviewsAndEvaluations.validator.js';

export const reviewsRouter = Router();

reviewsRouter.use(authenticate);

reviewsRouter.get(
  '/',
  requireCapability('view_cases'),
  validate({ query: listReviewsQuerySchema }),
  reviewsController.list
);
reviewsRouter.post(
  '/:reviewId/assign',
  requireCapability('resolve_review'),
  validate({ params: reviewIdParamSchema, body: assignReviewSchema }),
  reviewsController.assign
);
reviewsRouter.post(
  '/:reviewId/resolve',
  requireCapability('resolve_review'),
  validate({ params: reviewIdParamSchema, body: resolveReviewSchema }),
  reviewsController.resolve
);
reviewsRouter.post(
  '/:reviewId/note',
  requireCapability('resolve_review'),
  validate({ params: reviewIdParamSchema, body: addReviewNoteSchema }),
  reviewsController.addNote
);
