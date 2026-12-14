import { Router } from 'express';
import {
  confirmTableBookingSchema,
  createDiningTableSchema,
  updateDiningTableSchema,
} from '../../../../../packages/shared/src/index.ts';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { TablesController } from './tables.controller.ts';

const router = Router();
const controller = new TablesController();

router.get(
  '/admin',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listAdminTables
);

router.post(
  '/admin',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(createDiningTableSchema),
  controller.createAdminTable
);

router.patch(
  '/:id',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(updateDiningTableSchema),
  controller.updateAdminTable
);

router.post(
  '/:id/rotate-token',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.rotateToken
);

router.get('/qr/:slug/:tableToken', controller.resolveQrTable);
router.post(
  '/qr/:slug/:tableToken/confirm',
  validateBody(confirmTableBookingSchema),
  controller.confirmQrTableBooking
);

export const tablesRouter = router;
