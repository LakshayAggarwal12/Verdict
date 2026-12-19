import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { AuthorizationError } from './utils/errors.js';
import { attachRequestId, httpLogger } from './middleware/requestContext.middleware.js';
import { generalRateLimiter } from './middleware/rateLimiter.middleware.js';
import { requireCsrfProtection } from './middleware/csrf.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.middleware.js';
import { authRouter } from './routes/auth.routes.js';
import { casesRouter } from './routes/cases.routes.js';
import { policiesRouter } from './routes/policies.routes.js';
import { recordsRouter } from './routes/records.routes.js';
import { reviewsRouter } from './routes/reviews.routes.js';
import { evaluationsRouter } from './routes/evaluations.routes.js';
import { operationalRouter } from './routes/operational.routes.js';
import { operationalController } from './controllers/operational.controller.js';
import { openApiSpec } from './docs/openapi.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(attachRequestId);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new AuthorizationError('Not allowed by CORS.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id', 'X-CSRF-Token']
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(httpLogger);
  app.use(generalRateLimiter);
  app.use('/api/v1', requireCsrfProtection);

  // Root operational endpoints (e.g. Render health check on /health)
  app.get('/health', operationalController.health);
  app.get('/ready', operationalController.ready);

  // API v1
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api/v1', operationalRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/cases', casesRouter);
  app.use('/api/v1/policies', policiesRouter);
  app.use('/api/v1/records', recordsRouter);
  app.use('/api/v1/reviews', reviewsRouter);
  app.use('/api/v1/evaluations', evaluationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
