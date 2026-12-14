import type { NextFunction, Response } from 'express';
import { adminAnalyticsQuerySchema } from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { AnalyticsService } from './analytics.service.ts';

export class AnalyticsController {
  private readonly service: AnalyticsService;

  constructor(service = new AnalyticsService()) {
    this.service = service;
  }

  getDashboardAnalytics = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { days } = adminAnalyticsQuerySchema.parse(req.query);
      const data = await this.service.getDashboardAnalytics(req.tenant!.restaurantId, days);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };
}
