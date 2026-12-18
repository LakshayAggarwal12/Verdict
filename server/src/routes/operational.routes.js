import { Router } from 'express';
import { operationalController } from '../controllers/operational.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';

export const operationalRouter = Router();

operationalRouter.get('/health', operationalController.health);
operationalRouter.get('/ready', operationalController.ready);
operationalRouter.get(
  '/metrics',
  authenticate,
  requireCapability('view_metrics'),
  operationalController.metrics
);
