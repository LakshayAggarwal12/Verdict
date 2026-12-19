import { Router } from 'express';
import { policiesController } from '../controllers/policies.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createPolicySchema,
  createPolicyVersionSchema,
  listPoliciesQuerySchema,
  policyIdParamSchema,
  policyVersionParamSchema,
  publishPolicyVersionSchema
} from '../validators/policies.validator.js';

export const policiesRouter = Router();

policiesRouter.use(authenticate);

policiesRouter.post(
  '/',
  requireCapability('create_policy_draft'),
  validate({ body: createPolicySchema }),
  policiesController.create
);
policiesRouter.get(
  '/',
  requireCapability('view_cases'),
  validate({ query: listPoliciesQuerySchema }),
  policiesController.list
);
policiesRouter.get(
  '/:policyId',
  requireCapability('view_cases'),
  validate({ params: policyIdParamSchema }),
  policiesController.getDetail
);
policiesRouter.post(
  '/:policyId/versions',
  requireCapability('create_policy_draft'),
  validate({ params: policyIdParamSchema, body: createPolicyVersionSchema }),
  policiesController.createVersion
);
policiesRouter.post(
  '/:policyId/versions/:versionId/publish',
  requireCapability('publish_policy'),
  validate({ params: policyVersionParamSchema, body: publishPolicyVersionSchema }),
  policiesController.publishVersion
);
policiesRouter.get(
  '/:policyId/versions/:versionId/rules',
  requireCapability('view_cases'),
  validate({ params: policyVersionParamSchema }),
  policiesController.listRules
);
