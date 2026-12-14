import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { CreateOrderInput } from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { AppError, sendSuccess } from '../../utils/api-response.ts';
import { OrdersService } from './orders.service.ts';

const uuidParamSchema = z.string().uuid();

export class OrdersController {
  private readonly service: OrdersService;

  constructor(service = new OrdersService()) {
    this.service = service;
  }

  createOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const idempotencyKey = req.header('Idempotency-Key') ?? '';
      if (!idempotencyKey.trim()) {
        throw new AppError(
          400,
          'IDEMPOTENCY_KEY_REQUIRED',
          'Idempotency-Key header is required when placing an order'
        );
      }

      const result = await this.service.createOrder(
        idempotencyKey,
        req.body as CreateOrderInput,
        req.authUser?.id ?? null
      );

      sendSuccess(res, result, result.idempotentReplay ? 200 : 201);
    } catch (error) {
      next(error);
    }
  };

  getOrderById = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedId = uuidParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid order ID format');
      }

      const sessionToken = req.header('X-Table-Session-Token')?.trim();
      const order = await this.service.getOrderForViewer(parsedId.data, {
        sessionToken,
        authUser: req.authUser,
        memberships: req.memberships,
      });

      sendSuccess(res, order);
    } catch (error) {
      next(error);
    }
  };

  getOrdersBySession = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const sessionToken = String(req.params.sessionToken ?? '');
      const result = await this.service.getOrdersBySessionToken(sessionToken);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };
}
