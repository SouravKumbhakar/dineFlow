import type { NextFunction, Response } from 'express';
import { paginationQuerySchema } from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { AuditService } from './audit.service.ts';

export class AuditController {
  private readonly service: AuditService;

  constructor(service = new AuditService()) {
    this.service = service;
  }

  list = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page, limit } = paginationQuerySchema.parse(req.query);
      const result = await this.service.listForTenant(req.tenant!.restaurantId, page, limit);
      sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      next(error);
    }
  };
}
