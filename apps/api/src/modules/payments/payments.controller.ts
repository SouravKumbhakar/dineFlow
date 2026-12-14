import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { AppError, sendSuccess } from '../../utils/api-response.ts';
import { PaymentsService } from './payments.service.ts';
import type {
  CreateRazorpayPaymentInput,
  FailRazorpayPaymentInput,
  RazorpayWebhookPayload,
  RefundPaymentInput,
  VerifyRazorpayPaymentInput,
} from './payments.types.ts';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const uuidSchema = z.string().uuid();

export class PaymentsController {
  private readonly service: PaymentsService;

  constructor(service = new PaymentsService()) {
    this.service = service;
  }

  createOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = req.body as CreateRazorpayPaymentInput;
      const result = await this.service.createCheckoutOrder(payload, {
        sessionToken: req.header('X-Table-Session-Token') ?? payload.sessionToken,
        memberships: req.memberships,
        isSuperAdmin: req.authUser?.isPlatformSuperAdmin,
      });
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  verifyPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = req.body as VerifyRazorpayPaymentInput;
      const result = await this.service.verifyCheckoutPayment(payload, {
        sessionToken: req.header('X-Table-Session-Token') ?? payload.sessionToken,
        memberships: req.memberships,
        isSuperAdmin: req.authUser?.isPlatformSuperAdmin,
        actorUserId: req.authUser?.id,
      });
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  failPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = req.body as FailRazorpayPaymentInput;
      const result = await this.service.recordCheckoutFailure(payload, {
        sessionToken: req.header('X-Table-Session-Token') ?? payload.sessionToken,
        memberships: req.memberships,
        isSuperAdmin: req.authUser?.isPlatformSuperAdmin,
        actorUserId: req.authUser?.id,
      });
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  webhook = async (req: RawBodyRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawBody =
        req.rawBody ??
        (Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}), 'utf8'));

      const result = await this.service.handleWebhook({
        rawBody,
        signature: req.header('X-Razorpay-Signature'),
        eventIdHeader: req.header('X-Razorpay-Event-Id'),
        payload: (req.body ?? {}) as RazorpayWebhookPayload,
      });
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  refundPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.paymentId);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid payment ID format');
      }

      const updated = await this.service.issueRefund(
        req.tenant!.restaurantId,
        req.authUser!.id,
        parsedId.data,
        req.body as RefundPaymentInput
      );
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  listOrderPayments = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.orderId);
      if (!parsedId.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid order ID format');
      }

      const items = await this.service.listOrderPayments(parsedId.data, {
        sessionToken: req.header('X-Table-Session-Token'),
        memberships: req.memberships,
        isSuperAdmin: req.authUser?.isPlatformSuperAdmin,
      });
      sendSuccess(res, items);
    } catch (error) {
      next(error);
    }
  };

  listAdminPayments = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const items = await this.service.listAdminPayments(req.tenant!.restaurantId);
      sendSuccess(res, items);
    } catch (error) {
      next(error);
    }
  };
}
