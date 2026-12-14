import { Router } from 'express';
import {
  createRazorpayPaymentSchema,
  failRazorpayPaymentSchema,
  refundPaymentSchema,
  verifyRazorpayPaymentSchema,
} from '../../../../../packages/shared/src/index.ts';
import { optionalAuth, requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { PaymentsController } from './payments.controller.ts';

const router = Router();
const controller = new PaymentsController();

router.post('/webhook', controller.webhook);

router.post(
  '/create',
  optionalAuth,
  validateBody(createRazorpayPaymentSchema),
  controller.createOrder
);

router.post(
  '/verify',
  optionalAuth,
  validateBody(verifyRazorpayPaymentSchema),
  controller.verifyPayment
);

router.post(
  '/fail',
  optionalAuth,
  validateBody(failRazorpayPaymentSchema),
  controller.failPayment
);

router.get('/order/:orderId', optionalAuth, controller.listOrderPayments);

router.get(
  '/admin',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listAdminPayments
);

router.post(
  '/:paymentId/refund',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(refundPaymentSchema),
  controller.refundPayment
);

export const paymentsRouter = router;
