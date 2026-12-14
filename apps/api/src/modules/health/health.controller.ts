import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response.ts';
import { HealthService } from './health.service.ts';

export class HealthController {
  private readonly service: HealthService;

  constructor(service = new HealthService()) {
    this.service = service;
  }

  liveness = (_req: Request, res: Response): void => {
    const data = this.service.getLiveness();
    sendSuccess(res, data, 200);
  };

  readiness = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.getReadiness();
      sendSuccess(res, data, data.status === 'ok' ? 200 : 503);
    } catch (error) {
      next(error);
    }
  };
}
