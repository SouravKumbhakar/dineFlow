import { Router } from 'express';
import { updateProfileSchema } from '../../../../../packages/shared/src/index.ts';
import { requireAuth } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { AuthController } from './auth.controller.ts';

const router = Router();
const controller = new AuthController();

router.get('/me', requireAuth, controller.getMe);
router.post('/session', requireAuth, controller.syncSession);
router.patch('/me', requireAuth, validateBody(updateProfileSchema), controller.updateMe);

export const authRouter = router;
