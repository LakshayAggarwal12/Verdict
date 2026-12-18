import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} does not exist.`,
      details: [],
      requestId: req.id
    }
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body contains malformed JSON.',
        details: [],
        requestId: req.id
      }
    });
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId: req.id }, err.message);
    } else {
      logger.warn({ code: err.code, statusCode: err.statusCode, requestId: req.id }, err.message);
    }
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details || [],
        requestId: req.id
      }
    });
  }

  // PostgreSQL integrity constraint error mapping
  if (err?.code === '23505') {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: 'A conflicting record with the same unique identifier already exists.',
        details: err.constraint ? [{ constraint: err.constraint }] : [],
        requestId: req.id
      }
    });
  }

  if (err?.code === '23503' || err?.code === '23514' || err?.code === '22P02') {
    return res.status(422).json({
      error: {
        code: 'DATA_INTEGRITY_ERROR',
        message: 'The request violates relational or domain integrity constraints.',
        details: [],
        requestId: req.id
      }
    });
  }

  logger.error({ err, requestId: req.id }, 'Unhandled server error');

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
      details: [],
      requestId: req.id
    }
  });
}
