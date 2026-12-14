import { AnalyticsRepository } from './analytics.repository.ts';
import type { AdminAnalyticsResponseDto } from './analytics.types.ts';

export class AnalyticsService {
  private readonly repository: AnalyticsRepository;

  constructor(repository = new AnalyticsRepository()) {
    this.repository = repository;
  }

  async getDashboardAnalytics(
    restaurantId: string,
    days = 14
  ): Promise<AdminAnalyticsResponseDto> {
    return this.repository.getTenantAnalytics(restaurantId, days);
  }
}
