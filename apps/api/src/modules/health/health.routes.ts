import { Router } from 'express';
import { HealthController } from './health.controller.ts';

const router = Router();
const controller = new HealthController();

router.get('/', controller.liveness);
router.get('/ready', controller.readiness);

export const healthRouter = router;
