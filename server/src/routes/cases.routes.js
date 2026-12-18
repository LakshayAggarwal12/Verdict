import { Router } from 'express';
import { casesController } from '../controllers/cases.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';
import { evaluationRateLimiter } from '../middleware/rateLimiter.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  appendMessageSchema,
  caseIdParamSchema,
  createCaseSchema,
  evaluateCaseSchema,
  listCasesQuerySchema
} from '../validators/cases.validator.js';

export const casesRouter = Router();

casesRouter.use(authenticate);

casesRouter.post(
  '/',
  requireCapability('create_case'),
  validate({ body: createCaseSchema }),
  casesController.create
);
casesRouter.get(
  '/',
  requireCapability('view_cases'),
  validate({ query: listCasesQuerySchema }),
  casesController.list
);
casesRouter.get(
  '/:caseId',
  requireCapability('view_cases'),
  validate({ params: caseIdParamSchema }),
  casesController.getDetail
);
casesRouter.post(
  '/:caseId/messages',
  requireCapability('create_case'),
  validate({ params: caseIdParamSchema, body: appendMessageSchema }),
  casesController.appendMessage
);
casesRouter.post(
  '/:caseId/evaluate',
  evaluationRateLimiter,
  requireCapability('evaluate_case'),
  validate({ params: caseIdParamSchema, body: evaluateCaseSchema }),
  casesController.evaluate
);
casesRouter.get(
  '/:caseId/decision',
  requireCapability('view_cases'),
  validate({ params: caseIdParamSchema }),
  casesController.getDecision
);
casesRouter.get(
  '/:caseId/timeline',
  requireCapability('view_audit'),
  validate({ params: caseIdParamSchema }),
  casesController.getTimeline
);
