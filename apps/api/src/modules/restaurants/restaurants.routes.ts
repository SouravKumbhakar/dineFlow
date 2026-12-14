import { Router } from 'express';
import {
  createRestaurantSchema,
  updateRestaurantSchema,
} from '../../../../../packages/shared/src/index.ts';
import {
  requireAuth,
  requireRole,
  requireSuperAdmin,
  resolveTenant,
} from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { RestaurantsController } from './restaurants.controller.ts';

const router = Router();
const controller = new RestaurantsController();

router.get('/', requireAuth, requireSuperAdmin, controller.listAll);
router.post(
  '/',
  requireAuth,
  requireSuperAdmin,
  validateBody(createRestaurantSchema),
  controller.create
);
router.get(
  '/current',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.getCurrent
);
router.patch(
  '/current',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN'),
  validateBody(updateRestaurantSchema),
  controller.updateCurrent
);
router.get('/:slug', controller.getBySlug);

export const restaurantsRouter = router;
