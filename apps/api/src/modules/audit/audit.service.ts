import type { PaginationMeta } from '../../../../../packages/shared/src/index.ts';
import { AuditRepository } from './audit.repository.ts';
import type { AuditLogDto, CreateAuditLogInput } from './audit.types.ts';

export class AuditService {
  private readonly repository: AuditRepository;

  constructor(repository = new AuditRepository()) {
    this.repository = repository;
  }

  async recordSafe(input: CreateAuditLogInput): Promise<void> {
    try {
      await this.repository.create(input);
    } catch (error) {
      console.error('Audit log skipped due to error:', error);
    }
  }

  async listForTenant(
    restaurantId: string,
    page: number,
    limit: number
  ): Promise<{ items: AuditLogDto[]; meta: PaginationMeta }> {
    const { items, total } = await this.repository.findByRestaurant(restaurantId, page, limit);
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
}
