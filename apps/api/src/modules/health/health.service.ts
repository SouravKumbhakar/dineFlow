import { env } from '../../config/env.ts';
import { HealthRepository } from './health.repository.ts';
import type { HealthResponse } from './health.types.ts';

export class HealthService {
  private readonly repository: HealthRepository;

  constructor(repository = new HealthRepository()) {
    this.repository = repository;
  }

  getLiveness(): HealthResponse {
    return {
      service: 'DineFlow API',
      status: 'ok',
      version: '0.1.0',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      database: 'not_checked',
    };
  }

  async getReadiness(): Promise<HealthResponse> {
    const dbStatus = await this.repository.checkDatabaseConnectivity();
    return {
      service: 'DineFlow API',
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      version: '0.1.0',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      database: dbStatus,
    };
  }
}
