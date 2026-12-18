import pg from 'pg';
import { env } from './env.js';
import { logger } from './logger.js';

const { Pool } = pg;

function resolveSslConfig(databaseUrl, sslMode) {
  if (sslMode === 'false') {
    return false;
  }
  if (sslMode === 'true') {
    return { rejectUnauthorized: false };
  }
  if (!databaseUrl) {
    return false;
  }
  const requiresSsl =
    databaseUrl.includes('sslmode=require') ||
    databaseUrl.includes('neon.tech') ||
    env.isProduction;

  if (!requiresSsl) {
    return false;
  }
  if (databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')) {
    return false;
  }
  return { rejectUnauthorized: false };
}

let poolInstance = null;

export function getPool() {
  if (!poolInstance) {
    if (!env.databaseUrl) {
      throw new Error('DATABASE_URL is not configured');
    }
    poolInstance = new Pool({
      connectionString: env.databaseUrl,
      max: env.databasePoolMax,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: resolveSslConfig(env.databaseUrl, env.databaseSsl)
    });

    poolInstance.on('error', (err) => {
      logger.error({ err }, 'Unexpected PostgreSQL idle client error');
    });
  }
  return poolInstance;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      logger.error({ err: rollbackErr }, 'Failed to rollback transaction');
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth() {
  const result = await getPool().query('SELECT 1 AS ok');
  return result.rows[0]?.ok === 1;
}

export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
