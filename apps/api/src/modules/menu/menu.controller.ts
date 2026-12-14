import type { NextFunction, Request, Response } from 'express';
import {
  menuItemsQuerySchema,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type UpdateCategoryInput,
  type UpdateMenuItemInput,
} from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { MenuService } from './menu.service.ts';

export class MenuController {
  private readonly service: MenuService;

  constructor(service = new MenuService()) {
    this.service = service;
  }

  listPublicCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug =
        typeof req.query.restaurantSlug === 'string' && req.query.restaurantSlug.trim()
          ? req.query.restaurantSlug.trim()
          : 'royal-bistro';
      const categories = await this.service.getPublicCategories(slug);
      sendSuccess(res, categories, 200);
    } catch (error) {
      next(error);
    }
  };

  listPublicItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = menuItemsQuerySchema.parse(req.query);
      const result = await this.service.getPublicItems(query);
      sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      next(error);
    }
  };

  getPublicItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug =
        typeof req.query.restaurantSlug === 'string' && req.query.restaurantSlug.trim()
          ? req.query.restaurantSlug.trim()
          : 'royal-bistro';
      const item = await this.service.getPublicItemById(String(req.params.id), slug);
      sendSuccess(res, item, 200);
    } catch (error) {
      next(error);
    }
  };

  listAdminCategories = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const categories = await this.service.listAdminCategories(req.tenant!.restaurantId);
      sendSuccess(res, categories, 200);
    } catch (error) {
      next(error);
    }
  };

  createCategory = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.service.createCategory(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.body as CreateCategoryInput
      );
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateCategory = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.service.updateCategory(
        req.tenant!.restaurantId,
        req.authUser!.id,
        String(req.params.id),
        req.body as UpdateCategoryInput
      );
      sendSuccess(res, updated, 200);
    } catch (error) {
      next(error);
    }
  };

  deleteCategory = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.deleteCategory(
        req.tenant!.restaurantId,
        req.authUser!.id,
        String(req.params.id)
      );
      sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  };

  listAdminItems = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const items = await this.service.listAdminItems(req.tenant!.restaurantId);
      sendSuccess(res, items, 200);
    } catch (error) {
      next(error);
    }
  };

  createItem = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.service.createMenuItem(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.body as CreateMenuItemInput
      );
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateItem = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.service.updateMenuItem(
        req.tenant!.restaurantId,
        req.authUser!.id,
        String(req.params.id),
        req.body as UpdateMenuItemInput
      );
      sendSuccess(res, updated, 200);
    } catch (error) {
      next(error);
    }
  };

  archiveItem = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const archived = await this.service.archiveMenuItem(
        req.tenant!.restaurantId,
        req.authUser!.id,
        String(req.params.id)
      );
      sendSuccess(res, archived, 200);
    } catch (error) {
      next(error);
    }
  };

  getUploadSignature = (req: AuthRequest, res: Response, next: NextFunction): void => {
    try {
      const signatureData = this.service.createCloudinaryUploadSignature(req.tenant!.restaurantId);
      sendSuccess(res, signatureData, 200);
    } catch (error) {
      next(error);
    }
  };

  uploadLocalFile = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { filename, data } = req.body as { filename?: string; data?: string };
      const result = await this.service.uploadLocalFile(
        req.tenant!.restaurantId,
        filename ?? 'dish.jpg',
        data ?? ''
      );
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  getMediaAsset = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const asset = await this.service.getMediaAsset(String(req.params.id ?? ''));
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).send(asset.buffer);
    } catch (error) {
      next(error);
    }
  };

  proxyExternalImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const proxied = await this.service.proxyExternalImage(rawUrl);
      res.setHeader('Content-Type', proxied.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).send(proxied.buffer);
    } catch (error) {
      next(error);
    }
  };
}
