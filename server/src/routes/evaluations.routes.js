import { Router } from 'express';
import { evaluationsController } from '../controllers/evaluations.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';
import { evaluationRateLimiter } from '../middleware/rateLimiter.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  addSuiteCasesSchema,
  createSuiteSchema,
  runIdParamSchema,
  suiteIdParamSchema
} from '../validators/reviewsAndEvaluations.validator.js';

export const evaluationsRouter = Router();

evaluationsRouter.use(authenticate);

evaluationsRouter.get(
  '/suites',
  requireCapability('view_cases'),
  evaluationsController.listSuites
);
evaluationsRouter.post(
  '/suites',
  requireCapability('create_evaluation_suite'),
  validate({ body: createSuiteSchema }),
  evaluationsController.createSuite
);
evaluationsRouter.post(
  '/suites/:suiteId/cases',
  requireCapability('create_evaluation_suite'),
  validate({ params: suiteIdParamSchema, body: addSuiteCasesSchema }),
  evaluationsController.addCases
);
evaluationsRouter.post(
  '/suites/:suiteId/run',
  evaluationRateLimiter,
  requireCapability('run_evaluation'),
  validate({ params: suiteIdParamSchema }),
  evaluationsController.runSuite
);
evaluationsRouter.get(
  '/runs/:runId',
  requireCapability('view_cases'),
  validate({ params: runIdParamSchema }),
  evaluationsController.getRun
);
evaluationsRouter.get(
  '/runs/:runId/results',
  requireCapability('view_cases'),
  validate({ params: runIdParamSchema }),
  evaluationsController.getRunResults
);
