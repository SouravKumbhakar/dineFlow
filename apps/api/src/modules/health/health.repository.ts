import { pool } from '../../../../../src/db/index.ts';
import { env } from '../../config/env.ts';

export class HealthRepository {
  async checkDatabaseConnectivity(): Promise<'connected' | 'unavailable'> {
    if (!env.SQL_HOST || !env.SQL_DB_NAME) {
      return 'unavailable';
    }

    try {
      await pool.query('SELECT 1');
      return 'connected';
    } catch (error) {
      console.error('Readiness DB check failed:', error);
      return 'unavailable';
    }
  }
}
