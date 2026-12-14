import { Router } from 'express';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { AuditController } from './audit.controller.ts';

const router = Router();
const controller = new AuditController();

router.get('/', requireAuth, resolveTenant, requireRole('OWNER', 'ADMIN'), controller.list);

export const auditRouter = router;
