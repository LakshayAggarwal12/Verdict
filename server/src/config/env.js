import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),

  DATABASE_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional()),
  TEST_DATABASE_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional()),
  DATABASE_SSL: z.enum(['auto', 'true', 'false']).default('auto'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  JWT_ACCESS_SECRET: z.string().min(16).optional(),
  JWT_REFRESH_SECRET: z.string().min(16).optional(),
  JWT_SECRET: z.string().min(16).optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default('7d'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  ALLOW_PUBLIC_REGISTER: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),

  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().optional(),

  LLM_PROVIDER: z.enum(['gemini', 'groq', 'none']).default('none'),
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  EVAL_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60)
});

function isLocalDatabaseUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    return ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function loadEnv(overrides = {}) {
  const raw = { ...process.env, ...overrides };
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  const isProd = data.NODE_ENV === 'production';
  const isTest = data.NODE_ENV === 'test';

  let databaseUrl = data.DATABASE_URL;
  if (isTest) {
    if (data.TEST_DATABASE_URL) {
      databaseUrl = data.TEST_DATABASE_URL;
    } else if (data.DATABASE_URL && !isLocalDatabaseUrl(data.DATABASE_URL)) {
      // Never silently fall back to a remote/cloud DATABASE_URL (e.g. Neon) during tests.
      databaseUrl = undefined;
    }
  }

  const accessSecret =
    data.JWT_ACCESS_SECRET ||
    data.JWT_SECRET ||
    (isProd ? null : 'verdict_dev_access_secret_do_not_use_in_prod_12345');

  const refreshSecret =
    data.JWT_REFRESH_SECRET ||
    data.JWT_SECRET ||
    (isProd ? null : 'verdict_dev_refresh_secret_do_not_use_in_prod_12345');

  if (isProd && (!databaseUrl || !accessSecret || !refreshSecret)) {
    throw new Error(
      'Production environment requires DATABASE_URL, JWT_ACCESS_SECRET, and JWT_REFRESH_SECRET'
    );
  }

  const originsRaw = [data.CLIENT_ORIGIN, data.FRONTEND_URL].filter(Boolean).join(',');
  const allowedOrigins = Array.from(
    new Set(
      originsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  let llmProvider = data.LLM_PROVIDER;
  let llmApiKey = data.LLM_API_KEY || '';
  if (llmProvider === 'gemini') {
    llmApiKey = data.GEMINI_API_KEY || data.LLM_API_KEY || '';
  } else if (llmProvider === 'groq') {
    llmApiKey = data.GROQ_API_KEY || data.LLM_API_KEY || '';
  } else if (llmProvider === 'none') {
    // Keep explicit 'none' unless a key is only set via legacy env
    llmApiKey = '';
  }

  return {
    nodeEnv: data.NODE_ENV,
    isProduction: isProd,
    isTest,
    port: data.PORT,
    logLevel: isTest ? 'silent' : data.LOG_LEVEL,
    appTimezone: data.APP_TIMEZONE,
    databaseUrl,
    databaseSsl: data.DATABASE_SSL,
    databasePoolMax: data.DATABASE_POOL_MAX,
    jwtAccessSecret: accessSecret,
    jwtRefreshSecret: refreshSecret,
    jwtAccessExpiresIn: data.JWT_ACCESS_EXPIRES_IN,
    jwtRefreshExpiresIn: data.JWT_REFRESH_EXPIRES_IN,
    cookieSecure: data.COOKIE_SECURE ?? isProd,
    allowPublicRegister: data.ALLOW_PUBLIC_REGISTER ?? !isProd,
    allowedOrigins,
    llmProvider,
    llmApiKey,
    llmModel:
      data.LLM_MODEL ||
      (llmProvider === 'gemini'
        ? 'gemini-2.0-flash'
        : llmProvider === 'groq'
          ? 'llama-3.3-70b-versatile'
          : ''),
    llmTimeoutMs: data.LLM_TIMEOUT_MS,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: data.RATE_LIMIT_MAX,
    authRateLimitMax: data.AUTH_RATE_LIMIT_MAX,
    evalRateLimitMax: data.EVAL_RATE_LIMIT_MAX
  };
}

export const env = loadEnv();
