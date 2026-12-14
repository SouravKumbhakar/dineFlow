import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';
import type { OrderStatus } from '../../../../../packages/shared/src/index.ts';
import { db } from '../../../../../src/db/index.ts';
import {
  diningTables,
  menuItems,
  orderItems,
  orders,
  restaurantMemberships,
  restaurants,
  staffAssignments,
  tableSessions,
  users,
} from '../../../../../src/db/schema.ts';
import type {
  ActiveTableSessionDto,
  OperationalOrderDto,
  OperationalStaffMemberDto,
  OrderAssignmentDto,
} from './operations.types.ts';

function computeElapsedAndDelay(createdAt: Date, status: OrderStatus): {
  elapsedMinutes: number;
  isDelayed: boolean;
} {
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - createdAt.getTime()) / 60_000));
  const terminalOrServed: OrderStatus[] = ['SERVED', 'COMPLETED', 'CANCELLED'];
  const isDelayed = !terminalOrServed.includes(status) && elapsedMinutes >= 20;
  return { elapsedMinutes, isDelayed };
}

export class OperationsRepository {
  private async hydrateOrders(
    restaurantId: string,
    baseRows: Array<{
      order: typeof orders.$inferSelect;
      restaurantSlug: string;
      restaurantName: string;
      tableNumber: string | null;
      tableLabel: string | null;
    }>
  ): Promise<OperationalOrderDto[]> {
    if (baseRows.length === 0) return [];

    const orderIds = baseRows.map((r) => r.order.id);
    const [itemRows, assignmentRows] = await Promise.all([
      db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.restaurantId, restaurantId), inArray(orderItems.orderId, orderIds)))
        .orderBy(asc(orderItems.createdAt)),
      db
        .select({
          assignment: staffAssignments,
          staffName: users.displayName,
          staffEmail: users.email,
        })
        .from(staffAssignments)
        .innerJoin(users, eq(staffAssignments.staffUserId, users.id))
        .where(
          and(
            eq(staffAssignments.restaurantId, restaurantId),
            inArray(staffAssignments.orderId, orderIds)
          )
        )
        .orderBy(desc(staffAssignments.assignedAt)),
    ]);

    const itemsByOrder = new Map<string, OperationalOrderDto['items']>();
    for (const item of itemRows) {
      const list = itemsByOrder.get(item.orderId) ?? [];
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
      itemsByOrder.set(item.orderId, list);
    }

    const assignmentsByOrder = new Map<string, OrderAssignmentDto[]>();
    for (const row of assignmentRows) {
      const list = assignmentsByOrder.get(row.assignment.orderId) ?? [];
      list.push({
        id: row.assignment.id,
        staffUserId: row.assignment.staffUserId,
        staffName: row.staffName,
        staffEmail: row.staffEmail,
        assignmentRole: row.assignment.assignmentRole,
        status: row.assignment.status,
        notes: row.assignment.notes,
        assignedAt: row.assignment.assignedAt.toISOString(),
        completedAt: row.assignment.completedAt ? row.assignment.completedAt.toISOString() : null,
      });
      assignmentsByOrder.set(row.assignment.orderId, list);
    }

    return baseRows.map((row) => {
      const timing = computeElapsedAndDelay(row.order.createdAt, row.order.status);
      return {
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
        items: itemsByOrder.get(row.order.id) ?? [],
        assignments: assignmentsByOrder.get(row.order.id) ?? [],
        ...timing,
      };
    });
  }

  async listTenantOrders(
    restaurantId: string,
    options: { scope: 'active' | 'completed' | 'all'; assignedToUserId?: string }
  ): Promise<OperationalOrderDto[]> {
    try {
      const filters = [eq(orders.restaurantId, restaurantId)];

      if (options.scope === 'active') {
        filters.push(notInArray(orders.status, ['COMPLETED', 'CANCELLED']));
      } else if (options.scope === 'completed') {
        filters.push(inArray(orders.status, ['COMPLETED', 'CANCELLED']));
      }

      if (options.assignedToUserId) {
        const assignedRows = await db
          .select({ orderId: staffAssignments.orderId })
          .from(staffAssignments)
          .where(
            and(
              eq(staffAssignments.restaurantId, restaurantId),
              eq(staffAssignments.staffUserId, options.assignedToUserId),
              inArray(staffAssignments.status, ['ACTIVE', 'COMPLETED'])
            )
          );
        const assignedOrderIds = Array.from(new Set(assignedRows.map((r) => r.orderId)));
        if (assignedOrderIds.length === 0) return [];
        filters.push(inArray(orders.id, assignedOrderIds));
      }

      const rows = await db
        .select({
          order: orders,
          restaurantSlug: restaurants.slug,
          restaurantName: restaurants.name,
          tableNumber: diningTables.tableNumber,
          tableLabel: diningTables.label,
        })
        .from(orders)
        .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(and(...filters))
        .orderBy(desc(orders.createdAt))
        .limit(150);

      return this.hydrateOrders(restaurantId, rows);
    } catch (error) {
      console.error('Failed to list operational orders:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findOrderInTenant(
    orderId: string,
    restaurantId: string
  ): Promise<OperationalOrderDto | null> {
    try {
      const [row] = await db
        .select({
          order: orders,
          restaurantSlug: restaurants.slug,
          restaurantName: restaurants.name,
          tableNumber: diningTables.tableNumber,
          tableLabel: diningTables.label,
        })
        .from(orders)
        .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(and(eq(orders.id, orderId), eq(orders.restaurantId, restaurantId)))
        .limit(1);

      if (!row) return null;
      const hydrated = await this.hydrateOrders(restaurantId, [row]);
      return hydrated[0] ?? null;
    } catch (error) {
      console.error('Failed to find operational order:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateOrderStatusScoped(
    orderId: string,
    restaurantId: string,
    nextStatus: OrderStatus,
    cancellationReason?: string
  ): Promise<OperationalOrderDto | null> {
    try {
      const now = new Date();
      await db.transaction(async (tx) => {
        const timestampPatch: Partial<typeof orders.$inferInsert> = {};
        if (nextStatus === 'CONFIRMED') timestampPatch.confirmedAt = now;
        if (nextStatus === 'PREPARING') timestampPatch.preparingAt = now;
        if (nextStatus === 'READY') timestampPatch.readyAt = now;
        if (nextStatus === 'SERVED') timestampPatch.servedAt = now;
        if (nextStatus === 'COMPLETED') timestampPatch.completedAt = now;
        if (nextStatus === 'CANCELLED') {
          timestampPatch.cancelledAt = now;
          if (cancellationReason) {
            timestampPatch.cancellationReason = cancellationReason;
          }
        }

        await tx
          .update(orders)
          .set({
            status: nextStatus,
            ...timestampPatch,
            updatedAt: now,
          })
          .where(and(eq(orders.id, orderId), eq(orders.restaurantId, restaurantId)));

        if (nextStatus === 'SERVED' || nextStatus === 'COMPLETED' || nextStatus === 'CANCELLED') {
          await tx
            .update(staffAssignments)
            .set({
              status: 'COMPLETED',
              completedAt: now,
              updatedAt: now,
            })
            .where(
              and(
                eq(staffAssignments.orderId, orderId),
                eq(staffAssignments.restaurantId, restaurantId),
                eq(staffAssignments.status, 'ACTIVE')
              )
            );
        }
      });

      return this.findOrderInTenant(orderId, restaurantId);
    } catch (error) {
      console.error('Failed to update order status:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findOperationalMemberInTenant(
    restaurantId: string,
    staffUserId: string
  ): Promise<OperationalStaffMemberDto | null> {
    try {
      const [row] = await db
        .select({
          userId: users.id,
          displayName: users.displayName,
          email: users.email,
          role: restaurantMemberships.role,
        })
        .from(restaurantMemberships)
        .innerJoin(users, eq(restaurantMemberships.userId, users.id))
        .where(
          and(
            eq(restaurantMemberships.restaurantId, restaurantId),
            eq(restaurantMemberships.userId, staffUserId),
            eq(restaurantMemberships.isActive, true),
            eq(users.isActive, true)
          )
        )
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to look up tenant staff member:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async assignOrderStaffAtomically(params: {
    restaurantId: string;
    orderId: string;
    staffUserId: string;
    assignedByUserId: string;
    assignmentRole: 'WAITER' | 'DELIVERY';
    advanceToAssigned: boolean;
    notes?: string;
  }): Promise<OperationalOrderDto | null> {
    try {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(staffAssignments)
          .set({
            status: 'REASSIGNED',
            updatedAt: now,
          })
          .where(
            and(
              eq(staffAssignments.orderId, params.orderId),
              eq(staffAssignments.restaurantId, params.restaurantId),
              eq(staffAssignments.status, 'ACTIVE')
            )
          );

        await tx.insert(staffAssignments).values({
          restaurantId: params.restaurantId,
          orderId: params.orderId,
          staffUserId: params.staffUserId,
          assignedByUserId: params.assignedByUserId,
          assignmentRole: params.assignmentRole,
          status: 'ACTIVE',
          notes: params.notes?.trim() || null,
          assignedAt: now,
        });

        if (params.advanceToAssigned) {
          await tx
            .update(orders)
            .set({
              status: 'ASSIGNED',
              updatedAt: now,
            })
            .where(
              and(eq(orders.id, params.orderId), eq(orders.restaurantId, params.restaurantId))
            );
        }
      });

      return this.findOrderInTenant(params.orderId, params.restaurantId);
    } catch (error) {
      console.error('Failed to assign staff to order:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listOperationalStaff(restaurantId: string): Promise<OperationalStaffMemberDto[]> {
    try {
      return await db
        .select({
          userId: users.id,
          displayName: users.displayName,
          email: users.email,
          role: restaurantMemberships.role,
        })
        .from(restaurantMemberships)
        .innerJoin(users, eq(restaurantMemberships.userId, users.id))
        .where(
          and(
            eq(restaurantMemberships.restaurantId, restaurantId),
            eq(restaurantMemberships.isActive, true),
            eq(users.isActive, true)
          )
        )
        .orderBy(asc(restaurantMemberships.role), asc(users.email));
    } catch (error) {
      console.error('Failed to list operational staff:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listActiveTableSessions(restaurantId: string): Promise<ActiveTableSessionDto[]> {
    try {
      const sessionRows = await db
        .select({
          id: tableSessions.id,
          tableId: tableSessions.tableId,
          tableNumber: diningTables.tableNumber,
          tableLabel: diningTables.label,
          capacity: diningTables.capacity,
          guestCount: tableSessions.guestCount,
          status: tableSessions.status,
          startedAt: tableSessions.startedAt,
        })
        .from(tableSessions)
        .innerJoin(diningTables, eq(tableSessions.tableId, diningTables.id))
        .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, 'ACTIVE')))
        .orderBy(asc(diningTables.tableNumber), desc(tableSessions.startedAt));

      if (sessionRows.length === 0) return [];

      const sessionIds = sessionRows.map((s) => s.id);
      const sessionOrders = await db
        .select({
          tableSessionId: orders.tableSessionId,
          status: orders.status,
          totalPaise: orders.totalPaise,
        })
        .from(orders)
        .where(
          and(eq(orders.restaurantId, restaurantId), inArray(orders.tableSessionId, sessionIds))
        );

      const summaryMap = new Map<
        string,
        { orderCount: number; activeOrderCount: number; totalAmountPaise: number }
      >();
      for (const ord of sessionOrders) {
        if (!ord.tableSessionId) continue;
        const curr = summaryMap.get(ord.tableSessionId) ?? {
          orderCount: 0,
          activeOrderCount: 0,
          totalAmountPaise: 0,
        };
        curr.orderCount += 1;
        if (ord.status !== 'COMPLETED' && ord.status !== 'CANCELLED') {
          curr.activeOrderCount += 1;
        }
        if (ord.status !== 'CANCELLED') {
          curr.totalAmountPaise += ord.totalPaise;
        }
        summaryMap.set(ord.tableSessionId, curr);
      }

      return sessionRows.map((s) => {
        const counts = summaryMap.get(s.id) ?? {
          orderCount: 0,
          activeOrderCount: 0,
          totalAmountPaise: 0,
        };
        return {
          id: s.id,
          tableId: s.tableId,
          tableNumber: s.tableNumber,
          tableLabel: s.tableLabel,
          capacity: s.capacity,
          guestCount: s.guestCount,
          status: s.status,
          startedAt: s.startedAt.toISOString(),
          ...counts,
        };
      });
    } catch (error) {
      console.error('Failed to list active table sessions:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async closeTableSessionScoped(
    restaurantId: string,
    sessionId: string
  ): Promise<{ id: string; tableId: string } | null> {
    try {
      const [closed] = await db
        .update(tableSessions)
        .set({
          status: 'CLOSED',
          closedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tableSessions.id, sessionId),
            eq(tableSessions.restaurantId, restaurantId),
            eq(tableSessions.status, 'ACTIVE')
          )
        )
        .returning({ id: tableSessions.id, tableId: tableSessions.tableId });

      return closed ?? null;
    } catch (error) {
      console.error('Failed to close table session:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async markMenuItemUnavailableScoped(
    restaurantId: string,
    menuItemId: string
  ): Promise<{ id: string; name: string; isAvailable: boolean } | null> {
    try {
      const [updated] = await db
        .update(menuItems)
        .set({
          isAvailable: false,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(menuItems.id, menuItemId),
            eq(menuItems.restaurantId, restaurantId),
            eq(menuItems.isArchived, false)
          )
        )
        .returning({
          id: menuItems.id,
          name: menuItems.name,
          isAvailable: menuItems.isAvailable,
        });

      return updated ?? null;
    } catch (error) {
      console.error('Failed to mark menu item unavailable:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
