import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { checkDatabaseHealth, closePool } from './config/database.js';
import { createApp } from './app.js';

const app = createApp();

const server = app.listen(env.port, '0.0.0.0', async () => {
  logger.info(
    { port: env.port, nodeEnv: env.nodeEnv, llmProvider: env.llmProvider },
    'VERDICT API server listening'
  );
  try {
    await checkDatabaseHealth();
    logger.info('PostgreSQL connection verified');
  } catch (err) {
    logger.warn({ err: err.message }, 'PostgreSQL not yet reachable at startup');
  }
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  server.close(async () => {
    try {
      await closePool();
      logger.info('Database pool closed cleanly');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error closing database pool');
      process.exit(1);
    }
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
