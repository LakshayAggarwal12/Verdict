import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createRateLimitHandler(message) {
  return (req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message,
        details: [{ retryAfterSeconds: Math.ceil(env.rateLimitWindowMs / 1000) }],
        requestId: req.id
      }
    });
  };
}

export const generalRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: createRateLimitHandler('Too many API requests. Please retry later.')
});

export const authRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: createRateLimitHandler('Too many authentication attempts. Please retry later.')
});

export const evaluationRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.evalRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: createRateLimitHandler('Too many evaluation requests. Please retry later.')
});
