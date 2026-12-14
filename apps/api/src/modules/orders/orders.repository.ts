import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  diningTables,
  menuCategories,
  menuItems,
  orderItems,
  orders,
  restaurants,
  tableSessions,
} from '../../../../../src/db/schema.ts';
import { AppError } from '../../utils/api-response.ts';
import type {
  OrderDto,
  OrderWithSessionLookup,
  OrderableMenuItemRecord,
  PersistOrderInput,
  PublicRestaurantSummaryDto,
  TableSessionOrdersDto,
  TableSessionPublicDto,
} from './orders.types.ts';

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `RB-${y}${m}${d}-${suffix}`;
}

export class OrdersRepository {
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
      console.error('Failed to look up restaurant by slug:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findActiveTableByQrToken(
    restaurantId: string,
    qrToken: string
  ): Promise<{ id: string; tableNumber: string; label: string | null; capacity: number } | null> {
    try {
      const [row] = await db
        .select({
          id: diningTables.id,
          tableNumber: diningTables.tableNumber,
          label: diningTables.label,
          capacity: diningTables.capacity,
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
      console.error('Failed to validate dining table QR token:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findSessionForTableOrder(
    restaurantId: string,
    tableId: string,
    providedSessionToken?: string,
    guestCount?: number
  ): Promise<TableSessionPublicDto> {
    try {
      if (providedSessionToken) {
        const [matched] = await db
          .select()
          .from(tableSessions)
          .where(
            and(
              eq(tableSessions.restaurantId, restaurantId),
              eq(tableSessions.tableId, tableId),
              eq(tableSessions.sessionToken, providedSessionToken)
            )
          )
          .limit(1);

        if (!matched) {
          throw new AppError(404, 'INVALID_SESSION_TOKEN', 'Table session not found');
        }
        if (matched.status !== 'ACTIVE') {
          throw new AppError(
            409,
            'TABLE_SESSION_CLOSED',
            'This table session has already been closed. Please scan the table QR code again.'
          );
        }

        return {
          id: matched.id,
          sessionToken: matched.sessionToken,
          status: matched.status,
          guestCount: matched.guestCount,
          startedAt: matched.startedAt.toISOString(),
          closedAt: matched.closedAt ? matched.closedAt.toISOString() : null,
        };
      }

      const [active] = await db
        .select()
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

      if (active) {
        return {
          id: active.id,
          sessionToken: active.sessionToken,
          status: active.status,
          guestCount: active.guestCount,
          startedAt: active.startedAt.toISOString(),
          closedAt: active.closedAt ? active.closedAt.toISOString() : null,
        };
      }

      const sessionToken = randomBytes(24).toString('base64url');
      const [created] = await db
        .insert(tableSessions)
        .values({
          restaurantId,
          tableId,
          sessionToken,
          status: 'ACTIVE',
          guestCount: guestCount ?? 2,
        })
        .returning();

      return {
        id: created.id,
        sessionToken: created.sessionToken,
        status: created.status,
        guestCount: created.guestCount,
        startedAt: created.startedAt.toISOString(),
        closedAt: created.closedAt ? created.closedAt.toISOString() : null,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('Failed to resolve table session for order:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findOrderByIdempotencyKey(
    restaurantId: string,
    idempotencyKey: string
  ): Promise<OrderWithSessionLookup | null> {
    try {
      const [row] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(eq(orders.restaurantId, restaurantId), eq(orders.idempotencyKey, idempotencyKey))
        )
        .limit(1);

      if (!row) return null;
      return this.findOrderById(row.id);
    } catch (error) {
      console.error('Failed to look up idempotency key:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findMenuItemsForTenant(
    restaurantId: string,
    menuItemIds: string[]
  ): Promise<OrderableMenuItemRecord[]> {
    try {
      if (menuItemIds.length === 0) return [];

      const rows = await db
        .select({
          id: menuItems.id,
          restaurantId: menuItems.restaurantId,
          name: menuItems.name,
          pricePaise: menuItems.pricePaise,
          isAvailable: menuItems.isAvailable,
          isArchived: menuItems.isArchived,
          categoryIsActive: menuCategories.isActive,
          customizations: menuItems.customizations,
        })
        .from(menuItems)
        .innerJoin(menuCategories, eq(menuItems.categoryId, menuCategories.id))
        .where(and(eq(menuItems.restaurantId, restaurantId), inArray(menuItems.id, menuItemIds)));

      return rows.map((row) => ({
        ...row,
        customizations: row.customizations ?? [],
      }));
    } catch (error) {
      console.error('Failed to fetch menu items for order:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async persistOrderAtomically(
    input: PersistOrderInput
  ): Promise<{ order: OrderDto; idempotentReplay: boolean }> {
    try {
      const orderId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, input.restaurantId),
              eq(orders.idempotencyKey, input.idempotencyKey)
            )
          )
          .limit(1);

        if (existing) {
          return { id: existing.id, replay: true };
        }

        const [insertedOrder] = await tx
          .insert(orders)
          .values({
            restaurantId: input.restaurantId,
            orderNumber: generateOrderNumber(),
            tableId: input.tableId,
            tableSessionId: input.tableSessionId,
            customerUserId: input.customerUserId,
            orderType: 'DINE_IN',
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            idempotencyKey: input.idempotencyKey,
            subtotalPaise: input.subtotalPaise,
            taxPaise: input.taxPaise,
            serviceChargePaise: input.serviceChargePaise,
            tipPaise: input.tipPaise,
            totalPaise: input.totalPaise,
            specialInstructions: input.specialInstructions,
          })
          .returning({ id: orders.id });

        await tx.insert(orderItems).values(
          input.items.map((item) => ({
            restaurantId: input.restaurantId,
            orderId: insertedOrder.id,
            menuItemId: item.menuItemId,
            itemNameSnapshot: item.itemNameSnapshot,
            unitPricePaise: item.unitPricePaise,
            quantity: item.quantity,
            lineTotalPaise: item.lineTotalPaise,
            customizationsSnapshot: item.customizationsSnapshot,
            specialInstructions: item.specialInstructions,
          }))
        );

        return { id: insertedOrder.id, replay: false };
      });

      const hydrated = await this.findOrderById(orderId.id);
      if (!hydrated) {
        throw new Error('Created order could not be loaded');
      }

      return {
        order: hydrated.order,
        idempotentReplay: orderId.replay,
      };
    } catch (error) {
      // Handle race-condition unique violation on idempotency key gracefully
      const pgCode =
        error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (pgCode === '23505') {
        const existing = await this.findOrderByIdempotencyKey(
          input.restaurantId,
          input.idempotencyKey
        );
        if (existing) {
          return {
            order: existing.order,
            idempotentReplay: true,
          };
        }
      }
      console.error('Failed to persist order transactionally:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findOrderById(orderId: string): Promise<OrderWithSessionLookup | null> {
    try {
      const [row] = await db
        .select({
          order: orders,
          restaurantSlug: restaurants.slug,
          restaurantName: restaurants.name,
          tableNumber: diningTables.tableNumber,
          tableLabel: diningTables.label,
          tableSessionToken: tableSessions.sessionToken,
        })
        .from(orders)
        .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .leftJoin(tableSessions, eq(orders.tableSessionId, tableSessions.id))
        .where(eq(orders.id, orderId))
        .limit(1);

      if (!row) return null;

      const items = await db
        .select()
        .from(orderItems)
        .where(
          and(
            eq(orderItems.orderId, row.order.id),
            eq(orderItems.restaurantId, row.order.restaurantId)
          )
        )
        .orderBy(asc(orderItems.createdAt));

      return {
        tableSessionToken: row.tableSessionToken ?? null,
        order: {
          id: row.order.id,
          restaurantId: row.order.restaurantId,
          restaurantSlug: row.restaurantSlug,
          restaurantName: row.restaurantName,
          orderNumber: row.order.orderNumber,
          tableNumber: row.tableNumber ?? null,
          tableLabel: row.tableLabel ?? null,
          tableSessionId: row.order.tableSessionId,
          orderType: row.order.orderType,
          status: row.order.status,
          paymentStatus: row.order.paymentStatus,
          subtotalPaise: row.order.subtotalPaise,
          taxPaise: row.order.taxPaise,
          serviceChargePaise: row.order.serviceChargePaise,
          tipPaise: row.order.tipPaise,
          totalPaise: row.order.totalPaise,
          specialInstructions: row.order.specialInstructions,
          confirmedAt: row.order.confirmedAt ? row.order.confirmedAt.toISOString() : null,
          preparingAt: row.order.preparingAt ? row.order.preparingAt.toISOString() : null,
          readyAt: row.order.readyAt ? row.order.readyAt.toISOString() : null,
          servedAt: row.order.servedAt ? row.order.servedAt.toISOString() : null,
          completedAt: row.order.completedAt ? row.order.completedAt.toISOString() : null,
          cancelledAt: row.order.cancelledAt ? row.order.cancelledAt.toISOString() : null,
          createdAt: row.order.createdAt.toISOString(),
          updatedAt: row.order.updatedAt.toISOString(),
          items: items.map((i) => ({
            id: i.id,
            menuItemId: i.menuItemId,
            itemNameSnapshot: i.itemNameSnapshot,
            unitPricePaise: i.unitPricePaise,
            quantity: i.quantity,
            lineTotalPaise: i.lineTotalPaise,
            customizationsSnapshot: i.customizationsSnapshot ?? [],
            specialInstructions: i.specialInstructions,
          })),
        },
      };
    } catch (error) {
      console.error('Failed to find order by ID:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findSessionWithOrdersByToken(sessionToken: string): Promise<TableSessionOrdersDto | null> {
    try {
      const [sessionRow] = await db
        .select({
          session: tableSessions,
          restaurant: {
            id: restaurants.id,
            slug: restaurants.slug,
            name: restaurants.name,
            tagline: restaurants.tagline,
            currency: restaurants.currency,
            taxRateBps: restaurants.taxRateBps,
            serviceChargeBps: restaurants.serviceChargeBps,
          },
          table: {
            tableNumber: diningTables.tableNumber,
            label: diningTables.label,
            capacity: diningTables.capacity,
          },
        })
        .from(tableSessions)
        .innerJoin(restaurants, eq(tableSessions.restaurantId, restaurants.id))
        .innerJoin(diningTables, eq(tableSessions.tableId, diningTables.id))
        .where(eq(tableSessions.sessionToken, sessionToken))
        .limit(1);

      if (!sessionRow) return null;

      const orderRows = await db
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.restaurantId, sessionRow.restaurant.id),
            eq(orders.tableSessionId, sessionRow.session.id)
          )
        )
        .orderBy(desc(orders.createdAt));

      const orderIds = orderRows.map((o) => o.id);
      const itemRows =
        orderIds.length > 0
          ? await db
              .select()
              .from(orderItems)
              .where(
                and(
                  eq(orderItems.restaurantId, sessionRow.restaurant.id),
                  inArray(orderItems.orderId, orderIds)
                )
              )
              .orderBy(asc(orderItems.createdAt))
          : [];

      const itemsByOrderId = new Map<string, OrderDto['items']>();
      for (const item of itemRows) {
        const list = itemsByOrderId.get(item.orderId) ?? [];
        list.push({
          id: item.id,
          menuItemId: item.menuItemId,
          itemNameSnapshot: item.itemNameSnapshot,
          unitPricePaise: item.unitPricePaise,
          quantity: item.quantity,
          lineTotalPaise: item.lineTotalPaise,
          customizationsSnapshot: item.customizationsSnapshot ?? [],
          specialInstructions: item.specialInstructions,
        });
        itemsByOrderId.set(item.orderId, list);
      }

      return {
        restaurant: sessionRow.restaurant,
        table: sessionRow.table,
        session: {
          id: sessionRow.session.id,
          sessionToken: sessionRow.session.sessionToken,
          status: sessionRow.session.status,
          guestCount: sessionRow.session.guestCount,
          startedAt: sessionRow.session.startedAt.toISOString(),
          closedAt: sessionRow.session.closedAt ? sessionRow.session.closedAt.toISOString() : null,
        },
        orders: orderRows.map((o) => ({
          id: o.id,
          restaurantId: o.restaurantId,
          restaurantSlug: sessionRow.restaurant.slug,
          restaurantName: sessionRow.restaurant.name,
          orderNumber: o.orderNumber,
          tableNumber: sessionRow.table.tableNumber,
          tableLabel: sessionRow.table.label,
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
        })),
      };
    } catch (error) {
      console.error('Failed to load session orders:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
