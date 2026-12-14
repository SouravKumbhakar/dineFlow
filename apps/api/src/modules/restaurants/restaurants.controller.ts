import type { NextFunction, Request, Response } from 'express';
import {
  paginationQuerySchema,
  type CreateRestaurantInput,
  type UpdateRestaurantInput,
} from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { RestaurantsService } from './restaurants.service.ts';

export class RestaurantsController {
  private readonly service: RestaurantsService;

  constructor(service = new RestaurantsService()) {
    this.service = service;
  }

  getBySlug = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug = String(req.params.slug);
      const restaurant = await this.service.getPublicRestaurantBySlug(slug);
      sendSuccess(res, restaurant, 200);
    } catch (error) {
      next(error);
    }
  };

  listAll = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page, limit } = paginationQuerySchema.parse(req.query);
      const result = await this.service.listAllRestaurants(page, limit);
      sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as CreateRestaurantInput;
      const created = await this.service.createRestaurant(body, req.authUser!.id);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  getCurrent = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const restaurant = await this.service.getCurrentTenantRestaurant(req.tenant!.restaurantId);
      sendSuccess(res, restaurant, 200);
    } catch (error) {
      next(error);
    }
  };

  updateCurrent = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as UpdateRestaurantInput;
      const updated = await this.service.updateTenantRestaurant(
        req.tenant!.restaurantId,
        req.authUser!.id,
        body
      );
      sendSuccess(res, updated, 200);
    } catch (error) {
      next(error);
    }
  };
}
