import { Router } from 'express';
import {
  assignOrderStaffSchema,
  operationsOrdersQuerySchema,
  reportMenuItemUnavailableSchema,
  updateOrderStatusSchema,
} from '../../../../../packages/shared/src/index.ts';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { validateBody, validateQuery } from '../../middleware/validate.ts';
import { OperationsController } from './operations.controller.ts';

const router = Router();
const controller = new OperationsController();

router.use(requireAuth, resolveTenant);

router.get(
  '/orders',
  requireRole('OWNER', 'ADMIN', 'MANAGER', 'KITCHEN', 'WAITER', 'DELIVERY'),
  validateQuery(operationsOrdersQuerySchema),
  controller.listOrders
);

router.patch(
  '/orders/:id/status',
  requireRole('OWNER', 'ADMIN', 'MANAGER', 'KITCHEN', 'WAITER', 'DELIVERY'),
  validateBody(updateOrderStatusSchema),
  controller.updateOrderStatus
);

router.post(
  '/orders/:id/assign',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(assignOrderStaffSchema),
  controller.assignOrder
);

router.get(
  '/staff',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listStaff
);

router.get(
  '/sessions',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listActiveSessions
);

router.post(
  '/sessions/:id/close',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.closeSession
);

router.post(
  '/menu-items/unavailable',
  requireRole('OWNER', 'ADMIN', 'MANAGER', 'KITCHEN', 'WAITER'),
  validateBody(reportMenuItemUnavailableSchema),
  controller.reportUnavailableItem
);

export const operationsRouter = router;
