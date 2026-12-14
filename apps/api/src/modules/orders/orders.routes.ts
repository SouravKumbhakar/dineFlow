import { Router } from 'express';
import { createOrderSchema } from '../../../../../packages/shared/src/index.ts';
import { optionalAuth } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { OrdersController } from './orders.controller.ts';

const router = Router();
const controller = new OrdersController();

router.post('/', optionalAuth, validateBody(createOrderSchema), controller.createOrder);
router.get('/session/:sessionToken', controller.getOrdersBySession);
router.get('/:id', optionalAuth, controller.getOrderById);

export const ordersRouter = router;
