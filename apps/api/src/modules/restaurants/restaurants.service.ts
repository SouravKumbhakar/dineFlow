import type {
  CreateRestaurantInput,
  PaginationMeta,
  UpdateRestaurantInput,
} from '../../../../../packages/shared/src/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { RestaurantsRepository } from './restaurants.repository.ts';

export class RestaurantsService {
  private readonly repository: RestaurantsRepository;
  private readonly auditService: AuditService;

  constructor(repository = new RestaurantsRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async getPublicRestaurantBySlug(slug: string) {
    const restaurant = await this.repository.findPublicBySlug(slug);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', `Restaurant '${slug}' not found`);
    }
    return restaurant;
  }

  async getCurrentTenantRestaurant(restaurantId: string) {
    const restaurant = await this.repository.findById(restaurantId);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found');
    }
    return restaurant;
  }

  async listAllRestaurants(
    page: number,
    limit: number
  ): Promise<{ items: Awaited<ReturnType<RestaurantsRepository['findAll']>>['items']; meta: PaginationMeta }> {
    const { items, total } = await this.repository.findAll(page, limit);
    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createRestaurant(input: CreateRestaurantInput, actorUserId: string) {
    const existing = await this.repository.findPublicBySlug(input.slug);
    if (existing) {
      throw new AppError(409, 'SLUG_CONFLICT', `Restaurant slug '${input.slug}' already exists`);
    }

    const created = await this.repository.createWithOwner(input, actorUserId);
    await this.auditService.recordSafe({
      restaurantId: created.id,
      actorUserId,
      action: 'RESTAURANT_CREATED',
      entityType: 'RESTAURANT',
      entityId: created.id,
      metadata: { slug: created.slug, ownerEmail: input.ownerEmail },
    });

    return created;
  }

  async updateTenantRestaurant(
    restaurantId: string,
    actorUserId: string,
    input: UpdateRestaurantInput
  ) {
    const updated = await this.repository.updateById(restaurantId, input);
    if (!updated) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'RESTAURANT_UPDATED',
      entityType: 'RESTAURANT',
      entityId: restaurantId,
      metadata: { updatedFields: Object.keys(input) },
    });

    return updated;
  }
}
