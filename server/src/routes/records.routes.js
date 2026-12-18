import { Router } from 'express';
import { recordsController } from '../controllers/records.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireCapability } from '../middleware/authorize.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  importExceptionsSchema,
  importTransactionsSchema,
  listExceptionsQuerySchema,
  listTransactionsQuerySchema,
  recordSourceCheckSchema
} from '../validators/records.validator.js';

export const recordsRouter = Router();

recordsRouter.use(authenticate);

recordsRouter.post(
  '/transactions/import',
  requireCapability('import_records'),
  validate({ body: importTransactionsSchema }),
  recordsController.importTransactions
);
recordsRouter.get(
  '/transactions',
  requireCapability('view_cases'),
  validate({ query: listTransactionsQuerySchema }),
  recordsController.listTransactions
);
recordsRouter.post(
  '/exceptions/import',
  requireCapability('import_records'),
  validate({ body: importExceptionsSchema }),
  recordsController.importExceptions
);
recordsRouter.get(
  '/exceptions',
  requireCapability('view_cases'),
  validate({ query: listExceptionsQuerySchema }),
  recordsController.listExceptions
);
recordsRouter.post(
  '/sources/check',
  requireCapability('evaluate_case'),
  validate({ body: recordSourceCheckSchema }),
  recordsController.recordSourceCheck
);
