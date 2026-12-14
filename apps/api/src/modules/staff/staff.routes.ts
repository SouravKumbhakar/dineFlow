import { Router } from 'express';
import {
  assignStaffSchema,
  updateStaffMembershipSchema,
} from '../../../../../packages/shared/src/index.ts';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { StaffController } from './staff.controller.ts';

const router = Router();
const controller = new StaffController();

router.get(
  '/',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.list
);
router.post(
  '/',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN'),
  validateBody(assignStaffSchema),
  controller.assign
);
router.patch(
  '/:membershipId',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN'),
  validateBody(updateStaffMembershipSchema),
  controller.update
);

export const staffRouter = router;
