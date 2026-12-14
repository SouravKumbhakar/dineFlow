import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  diningTables,
  orderItems,
  orders,
  restaurants,
  tableSessions,
} from '../../../../../src/db/schema.ts';
import type {
  AdminDiningTableDto,
  InternalDiningTableRecord,
  InternalTableSessionRecord,
  OrderDto,
  PublicRestaurantSummaryDto,
  TableSessionPublicDto,
} from './tables.types.ts';

function toSessionDto(row: InternalTableSessionRecord): TableSessionPublicDto {
  return {
    id: row.id,
    sessionToken: row.sessionToken,
    status: row.status,
    guestCount: row.guestCount,
    startedAt: row.startedAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
  };
}

export class TablesRepository {
  async findActiveRestaurantBySlug(slug: string): Promise<PublicRestaurantSummaryDto | null> {
    try {
      const [row] = await db
        .select({
          id: restaurants.id,
          slug: restaurants.slug,
          name: restaurants.name,
          tagline: restaurants.tagline,
          currency: restaurants.currency,
          taxRateBps: restaurants.taxRateBps,
          serviceChargeBps: restaurants.serviceChargeBps,
        })
        .from(restaurants)
        .where(and(eq(restaurants.slug, slug.trim().toLowerCase()), eq(restaurants.isActive, true)))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to find restaurant by slug:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findActiveTableByQrToken(
    restaurantId: string,
    qrToken: string
  ): Promise<InternalDiningTableRecord | null> {
    try {
      const [row] = await db
        .select({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        })
        .from(diningTables)
        .where(
          and(
            eq(diningTables.restaurantId, restaurantId),
            eq(diningTables.qrToken, qrToken),
            eq(diningTables.isActive, true),
            isNull(diningTables.tokenRevokedAt)
          )
        )
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to look up dining table QR token:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findOrCreateActiveSession(
    restaurantId: string,
    tableId: string,
    guestCount = 2
  ): Promise<TableSessionPublicDto> {
    try {
      const [existing] = await db
        .select({
          id: tableSessions.id,
          restaurantId: tableSessions.restaurantId,
          tableId: tableSessions.tableId,
          sessionToken: tableSessions.sessionToken,
          status: tableSessions.status,
          guestCount: tableSessions.guestCount,
          startedAt: tableSessions.startedAt,
          closedAt: tableSessions.closedAt,
        })
        .from(tableSessions)
        .where(
          and(
            eq(tableSessions.restaurantId, restaurantId),
            eq(tableSessions.tableId, tableId),
            eq(tableSessions.status, 'ACTIVE')
          )
        )
        .orderBy(desc(tableSessions.startedAt))
        .limit(1);

      if (existing) {
        return toSessionDto(existing);
      }

      const sessionToken = randomBytes(24).toString('base64url');
      const [created] = await db
        .insert(tableSessions)
        .values({
          restaurantId,
          tableId,
          sessionToken,
          status: 'ACTIVE',
          guestCount,
        })
        .returning({
          id: tableSessions.id,
          restaurantId: tableSessions.restaurantId,
          tableId: tableSessions.tableId,
          sessionToken: tableSessions.sessionToken,
          status: tableSessions.status,
          guestCount: tableSessions.guestCount,
          startedAt: tableSessions.startedAt,
          closedAt: tableSessions.closedAt,
        });

      return toSessionDto(created);
    } catch (error) {
      console.error('Failed to find or create table session:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async confirmTableBookingSession(
    restaurantId: string,
    tableId: string,
    guestCount: number
  ): Promise<TableSessionPublicDto> {
    try {
      const [existing] = await db
        .select({
          id: tableSessions.id,
          restaurantId: tableSessions.restaurantId,
          tableId: tableSessions.tableId,
          sessionToken: tableSessions.sessionToken,
          status: tableSessions.status,
          guestCount: tableSessions.guestCount,
          startedAt: tableSessions.startedAt,
          closedAt: tableSessions.closedAt,
        })
        .from(tableSessions)
        .where(
          and(
            eq(tableSessions.restaurantId, restaurantId),
            eq(tableSessions.tableId, tableId),
            eq(tableSessions.status, 'ACTIVE')
          )
        )
        .orderBy(desc(tableSessions.startedAt))
        .limit(1);

      if (existing) {
        const [updated] = await db
          .update(tableSessions)
          .set({
            guestCount,
            updatedAt: new Date(),
          })
          .where(eq(tableSessions.id, existing.id))
          .returning({
            id: tableSessions.id,
            restaurantId: tableSessions.restaurantId,
            tableId: tableSessions.tableId,
            sessionToken: tableSessions.sessionToken,
            status: tableSessions.status,
            guestCount: tableSessions.guestCount,
            startedAt: tableSessions.startedAt,
            closedAt: tableSessions.closedAt,
          });
        return toSessionDto(updated ?? existing);
      }

      const sessionToken = randomBytes(24).toString('base64url');
      const [created] = await db
        .insert(tableSessions)
        .values({
          restaurantId,
          tableId,
          sessionToken,
          status: 'ACTIVE',
          guestCount,
        })
        .returning({
          id: tableSessions.id,
          restaurantId: tableSessions.restaurantId,
          tableId: tableSessions.tableId,
          sessionToken: tableSessions.sessionToken,
          status: tableSessions.status,
          guestCount: tableSessions.guestCount,
          startedAt: tableSessions.startedAt,
          closedAt: tableSessions.closedAt,
        });

      return toSessionDto(created);
    } catch (error) {
      console.error('Failed to confirm table booking session:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listOrdersForSession(
    restaurant: PublicRestaurantSummaryDto,
    table: { tableNumber: string; label: string | null },
    sessionId: string
  ): Promise<OrderDto[]> {
    try {
      const orderRows = await db
        .select()
        .from(orders)
        .where(
          and(eq(orders.restaurantId, restaurant.id), eq(orders.tableSessionId, sessionId))
        )
        .orderBy(desc(orders.createdAt));

      if (orderRows.length === 0) {
        return [];
      }

      const orderIds = orderRows.map((o) => o.id);
      const itemRows = await db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.restaurantId, restaurant.id), inArray(orderItems.orderId, orderIds)))
        .orderBy(asc(orderItems.createdAt));

      const itemsByOrderId = new Map<string, OrderDto['items']>();
      for (const row of itemRows) {
        const list = itemsByOrderId.get(row.orderId) ?? [];
        list.push({
          id: row.id,
          menuItemId: row.menuItemId,
          itemNameSnapshot: row.itemNameSnapshot,
          unitPricePaise: row.unitPricePaise,
          quantity: row.quantity,
          lineTotalPaise: row.lineTotalPaise,
          customizationsSnapshot: row.customizationsSnapshot ?? [],
          specialInstructions: row.specialInstructions,
        });
        itemsByOrderId.set(row.orderId, list);
      }

      return orderRows.map((o) => ({
        id: o.id,
        restaurantId: o.restaurantId,
        restaurantSlug: restaurant.slug,
        restaurantName: restaurant.name,
        orderNumber: o.orderNumber,
        tableNumber: table.tableNumber,
        tableLabel: table.label,
        tableSessionId: o.tableSessionId,
        orderType: o.orderType,
        status: o.status,
        paymentStatus: o.paymentStatus,
        subtotalPaise: o.subtotalPaise,
        taxPaise: o.taxPaise,
        serviceChargePaise: o.serviceChargePaise,
        tipPaise: o.tipPaise,
        totalPaise: o.totalPaise,
        specialInstructions: o.specialInstructions,
        confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
        preparingAt: o.preparingAt ? o.preparingAt.toISOString() : null,
        readyAt: o.readyAt ? o.readyAt.toISOString() : null,
        servedAt: o.servedAt ? o.servedAt.toISOString() : null,
        completedAt: o.completedAt ? o.completedAt.toISOString() : null,
        cancelledAt: o.cancelledAt ? o.cancelledAt.toISOString() : null,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        items: itemsByOrderId.get(o.id) ?? [],
      }));
    } catch (error) {
      console.error('Failed to list session orders:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findSessionRoomByToken(sessionToken: string): Promise<{
    sessionId: string;
    restaurantId: string;
  } | null> {
    try {
      const [row] = await db
        .select({
          sessionId: tableSessions.id,
          restaurantId: tableSessions.restaurantId,
        })
        .from(tableSessions)
        .where(eq(tableSessions.sessionToken, sessionToken))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to lookup session room:', error);
      return null;
    }
  }

  async listAdminTables(restaurantId: string): Promise<AdminDiningTableDto[]> {
    try {
      const rows = await db
        .select({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        })
        .from(diningTables)
        .where(eq(diningTables.restaurantId, restaurantId))
        .orderBy(asc(diningTables.tableNumber));

      return rows.map((row) => ({
        ...row,
        tokenRevokedAt: row.tokenRevokedAt ? row.tokenRevokedAt.toISOString() : null,
      }));
    } catch (error) {
      console.error('Failed to list admin dining tables:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async rotateTableQrToken(restaurantId: string, tableId: string): Promise<AdminDiningTableDto | null> {
    try {
      const nextToken = randomBytes(24).toString('base64url');
      const [updated] = await db
        .update(diningTables)
        .set({
          qrToken: nextToken,
          tokenRevokedAt: null,
          updatedAt: new Date(),
        })
        .where(and(eq(diningTables.id, tableId), eq(diningTables.restaurantId, restaurantId)))
        .returning({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        });

      if (!updated) return null;
      return {
        ...updated,
        tokenRevokedAt: updated.tokenRevokedAt ? updated.tokenRevokedAt.toISOString() : null,
      };
    } catch (error) {
      console.error('Failed to rotate table QR token:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findByTableNumber(
    restaurantId: string,
    tableNumber: string
  ): Promise<AdminDiningTableDto | null> {
    try {
      const [row] = await db
        .select({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        })
        .from(diningTables)
        .where(
          and(
            eq(diningTables.restaurantId, restaurantId),
            eq(diningTables.tableNumber, tableNumber.trim())
          )
        )
        .limit(1);

      if (!row) return null;
      return {
        ...row,
        tokenRevokedAt: row.tokenRevokedAt ? row.tokenRevokedAt.toISOString() : null,
      };
    } catch (error) {
      console.error('Failed to look up dining table number:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async createAdminTable(
    restaurantId: string,
    input: {
      tableNumber: string;
      label?: string | null;
      capacity: number;
      isActive: boolean;
    }
  ): Promise<AdminDiningTableDto> {
    try {
      const qrToken = randomBytes(24).toString('base64url');
      const [created] = await db
        .insert(diningTables)
        .values({
          restaurantId,
          tableNumber: input.tableNumber.trim(),
          label: input.label ? input.label.trim() : null,
          capacity: input.capacity,
          qrToken,
          isActive: input.isActive,
        })
        .returning({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        });

      return {
        ...created,
        tokenRevokedAt: created.tokenRevokedAt ? created.tokenRevokedAt.toISOString() : null,
      };
    } catch (error) {
      console.error('Failed to create dining table:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateAdminTable(
    restaurantId: string,
    tableId: string,
    input: {
      label?: string | null;
      capacity?: number;
      isActive?: boolean;
    }
  ): Promise<AdminDiningTableDto | null> {
    try {
      const [updated] = await db
        .update(diningTables)
        .set({
          ...(input.label !== undefined ? { label: input.label ? input.label.trim() : null } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(diningTables.id, tableId), eq(diningTables.restaurantId, restaurantId)))
        .returning({
          id: diningTables.id,
          restaurantId: diningTables.restaurantId,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
          qrToken: diningTables.qrToken,
          tokenRevokedAt: diningTables.tokenRevokedAt,
          isActive: diningTables.isActive,
        });

      if (!updated) return null;
      return {
        ...updated,
        tokenRevokedAt: updated.tokenRevokedAt ? updated.tokenRevokedAt.toISOString() : null,
      };
    } catch (error) {
      console.error('Failed to update dining table:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
