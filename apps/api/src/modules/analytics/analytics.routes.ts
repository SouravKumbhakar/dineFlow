import { Router } from 'express';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { AnalyticsController } from './analytics.controller.ts';

const router = Router();
const controller = new AnalyticsController();

router.get(
  '/',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.getDashboardAnalytics
);

export const analyticsRouter = router;
