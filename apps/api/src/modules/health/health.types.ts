import type { HealthResponse } from '@dineflow/shared';

export type { HealthResponse };

export interface ReadinessCheckResult {
  database: 'not_checked' | 'connected' | 'unavailable';
}
