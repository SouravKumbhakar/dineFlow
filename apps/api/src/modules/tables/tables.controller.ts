import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type {
  ConfirmTableBookingInput,
  CreateDiningTableInput,
  UpdateDiningTableInput,
} from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { TablesService } from './tables.service.ts';

const uuidSchema = z.string().uuid('Invalid table ID');

export class TablesController {
  private readonly service: TablesService;

  constructor(service = new TablesService()) {
    this.service = service;
  }

  resolveQrTable = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug = String(req.params.slug ?? '');
      const tableToken = String(req.params.tableToken ?? '');
      const result = await this.service.resolveQrTable(slug, tableToken);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  confirmQrTableBooking = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const slug = String(req.params.slug ?? '');
      const tableToken = String(req.params.tableToken ?? '');
      const body = req.body as ConfirmTableBookingInput;
      const result = await this.service.confirmQrTableBooking(slug, tableToken, body);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  listAdminTables = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listAdminTables(req.tenant!.restaurantId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  createAdminTable = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as CreateDiningTableInput;
      const result = await this.service.createAdminTable(
        req.tenant!.restaurantId,
        req.authUser!.id,
        body
      );
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  updateAdminTable = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tableId = uuidSchema.parse(req.params.id);
      const body = req.body as UpdateDiningTableInput;
      const result = await this.service.updateAdminTable(
        req.tenant!.restaurantId,
        req.authUser!.id,
        tableId,
        body
      );
      sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  };

  rotateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tableId = uuidSchema.parse(req.params.id);
      const result = await this.service.rotateTableQrToken(
        req.tenant!.restaurantId,
        req.authUser!.id,
        tableId
      );
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };
}
