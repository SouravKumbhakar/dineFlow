import { count, desc, eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { auditLogs } from '../../../../../src/db/schema.ts';
import type { AuditLogDto, CreateAuditLogInput } from './audit.types.ts';

export class AuditRepository {
  async create(input: CreateAuditLogInput): Promise<void> {
    try {
      await db.insert(auditLogs).values({
        restaurantId: input.restaurantId ?? null,
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      });
    } catch (error) {
      console.error('Failed to insert audit log:', error);
      throw new Error('Failed to write audit log.', { cause: error });
    }
  }

  async findByRestaurant(
    restaurantId: string,
    page: number,
    limit: number
  ): Promise<{ items: AuditLogDto[]; total: number }> {
    try {
      const offset = (page - 1) * limit;
      const [items, totalRows] = await Promise.all([
        db
          .select({
            id: auditLogs.id,
            restaurantId: auditLogs.restaurantId,
            actorUserId: auditLogs.actorUserId,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            metadata: auditLogs.metadata,
            ipAddress: auditLogs.ipAddress,
            createdAt: auditLogs.createdAt,
          })
          .from(auditLogs)
          .where(eq(auditLogs.restaurantId, restaurantId))
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ total: count() })
          .from(auditLogs)
          .where(eq(auditLogs.restaurantId, restaurantId)),
      ]);

      return {
        items,
        total: Number(totalRows[0]?.total ?? 0),
      };
    } catch (error) {
      console.error('Failed to query audit logs:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
