import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { AppError, sendSuccess } from '../../utils/api-response.ts';
import { OperationsService } from './operations.service.ts';
import type {
  AssignOrderStaffInput,
  OperationsOrdersQueryInput,
  ReportMenuItemUnavailableInput,
  UpdateOrderStatusInput,
} from './operations.types.ts';

const uuidSchema = z.string().uuid();

export class OperationsController {
  private readonly service: OperationsService;

  constructor(service = new OperationsService()) {
    this.service = service;
  }

  listOrders = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const orders = await this.service.listOrders(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.tenant!.role,
        req.query as unknown as OperationsOrdersQueryInput
      );
      sendSuccess(res, orders);
    } catch (error) {
      next(error);
    }
  };

  updateOrderStatus = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid order ID');
      }

      const updated = await this.service.updateOrderStatus(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.tenant!.role,
        parsedId.data,
        req.body as UpdateOrderStatusInput
      );
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  assignOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid order ID');
      }

      const updated = await this.service.assignOrder(
        req.tenant!.restaurantId,
        req.authUser!.id,
        parsedId.data,
        req.body as AssignOrderStaffInput
      );
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  listStaff = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const staff = await this.service.listStaff(req.tenant!.restaurantId);
      sendSuccess(res, staff);
    } catch (error) {
      next(error);
    }
  };

  listActiveSessions = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const sessions = await this.service.listActiveSessions(req.tenant!.restaurantId);
      sendSuccess(res, sessions);
    } catch (error) {
      next(error);
    }
  };

  closeSession = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid table session ID');
      }

      const closed = await this.service.closeSession(
        req.tenant!.restaurantId,
        req.authUser!.id,
        parsedId.data
      );
      sendSuccess(res, closed);
    } catch (error) {
      next(error);
    }
  };

  reportUnavailableItem = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.reportMenuItemUnavailable(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.body as ReportMenuItemUnavailableInput
      );
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };
}
