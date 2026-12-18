import { getPool } from '../config/database.js';

export function getDb(client) {
  return client || getPool();
}
