import { Router } from 'express';
import {
  createCategorySchema,
  createMenuItemSchema,
  updateCategorySchema,
  updateMenuItemSchema,
} from '../../../../../packages/shared/src/index.ts';
import { requireAuth, requireRole, resolveTenant } from '../../middleware/auth.ts';
import { validateBody } from '../../middleware/validate.ts';
import { MenuController } from './menu.controller.ts';

const router = Router();
const controller = new MenuController();

// Public Menu Endpoints
router.get('/categories', controller.listPublicCategories);
router.get('/items', controller.listPublicItems);
router.get('/items/:id', controller.getPublicItem);
router.get('/media/:id', controller.getMediaAsset);
router.get('/image-proxy', controller.proxyExternalImage);

// Admin / Manager Menu Management Endpoints
router.get(
  '/admin/categories',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listAdminCategories
);
router.post(
  '/categories',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(createCategorySchema),
  controller.createCategory
);
router.patch(
  '/categories/:id',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(updateCategorySchema),
  controller.updateCategory
);
router.delete(
  '/categories/:id',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN'),
  controller.deleteCategory
);

router.get(
  '/admin/items',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.listAdminItems
);
router.post(
  '/items',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(createMenuItemSchema),
  controller.createItem
);
router.patch(
  '/items/:id',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  validateBody(updateMenuItemSchema),
  controller.updateItem
);
router.delete(
  '/items/:id',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN'),
  controller.archiveItem
);

router.post(
  '/upload-signature',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.getUploadSignature
);

router.post(
  '/upload-local',
  requireAuth,
  resolveTenant,
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  controller.uploadLocalFile
);

export const menuRouter = router;
