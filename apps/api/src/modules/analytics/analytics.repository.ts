import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  diningTables,
  orderItems,
  orders,
  payments,
  tableSessions,
} from '../../../../../src/db/schema.ts';
import type {
  AdminAnalyticsResponseDto,
  BestSellingDishDto,
  CancelledOrderSummaryDto,
  PeakHourDto,
  RevenueSeriesPointDto,
} from './analytics.types.ts';

const ACTIVE_PENDING_STATUSES = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'ASSIGNED'] as const;

function formatDayLabel(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  if (!y || !m || !d) return isoDay;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(Date.UTC(y, m - 1, 1));
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export class AnalyticsRepository {
  async getTenantAnalytics(
    restaurantId: string,
    days = 14
  ): Promise<AdminAnalyticsResponseDto> {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const dailyStart = new Date(startOfToday);
    dailyStart.setDate(dailyStart.getDate() - (days - 1));

    const weeklyStart = new Date(startOfToday);
    weeklyStart.setDate(weeklyStart.getDate() - 7 * 11);

    const monthlyStart = new Date(startOfToday);
    monthlyStart.setMonth(monthlyStart.getMonth() - 11);
    monthlyStart.setDate(1);

    try {
      const [
        todayRows,
        overallRows,
        cancelledRows,
        pendingRows,
        activeTableRows,
        paymentRows,
        dailyRows,
        weeklyRows,
        monthlyRows,
        topDishRows,
        hourRows,
        recentCancelledRows,
      ] = await Promise.all([
        db
          .select({
            salesPaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
            ordersCount: sql<string>`COUNT(*)::bigint`,
          })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, restaurantId),
              ne(orders.status, 'CANCELLED'),
              gte(orders.createdAt, startOfToday)
            )
          ),

        db
          .select({
            totalRevenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
            totalOrdersCount: sql<string>`COUNT(*)::bigint`,
            avgOrderValuePaise: sql<string>`COALESCE(ROUND(AVG(${orders.totalPaise})), 0)::bigint`,
            totalTipsPaise: sql<string>`COALESCE(SUM(${orders.tipPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(and(eq(orders.restaurantId, restaurantId), ne(orders.status, 'CANCELLED'))),

        db
          .select({
            cancelledCount: sql<string>`COUNT(*)::bigint`,
            cancelledRevenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(and(eq(orders.restaurantId, restaurantId), eq(orders.status, 'CANCELLED'))),

        db
          .select({
            pendingCount: sql<string>`COUNT(*)::bigint`,
          })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, restaurantId),
              inArray(orders.status, [...ACTIVE_PENDING_STATUSES])
            )
          ),

        db
          .select({
            activeTablesCount: sql<string>`COUNT(*)::bigint`,
          })
          .from(tableSessions)
          .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, 'ACTIVE'))),

        db
          .select({
            paidRevenuePaise: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN ${payments.amountPaise} ELSE 0 END), 0)::bigint`,
            refundedPaise: sql<string>`COALESCE(SUM(${payments.refundedPaise}), 0)::bigint`,
          })
          .from(payments)
          .where(eq(payments.restaurantId, restaurantId)),

        db
          .select({
            bucketKey: sql<string>`TO_CHAR(DATE_TRUNC('day', ${orders.createdAt}), 'YYYY-MM-DD')`,
            ordersCount: sql<string>`COUNT(*)::bigint`,
            revenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
            tipsPaise: sql<string>`COALESCE(SUM(${orders.tipPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, restaurantId),
              ne(orders.status, 'CANCELLED'),
              gte(orders.createdAt, dailyStart)
            )
          )
          .groupBy(sql`DATE_TRUNC('day', ${orders.createdAt})`)
          .orderBy(sql`DATE_TRUNC('day', ${orders.createdAt}) ASC`),

        db
          .select({
            bucketKey: sql<string>`TO_CHAR(DATE_TRUNC('week', ${orders.createdAt}), 'YYYY-MM-DD')`,
            ordersCount: sql<string>`COUNT(*)::bigint`,
            revenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
            tipsPaise: sql<string>`COALESCE(SUM(${orders.tipPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, restaurantId),
              ne(orders.status, 'CANCELLED'),
              gte(orders.createdAt, weeklyStart)
            )
          )
          .groupBy(sql`DATE_TRUNC('week', ${orders.createdAt})`)
          .orderBy(sql`DATE_TRUNC('week', ${orders.createdAt}) ASC`),

        db
          .select({
            bucketKey: sql<string>`TO_CHAR(DATE_TRUNC('month', ${orders.createdAt}), 'YYYY-MM')`,
            ordersCount: sql<string>`COUNT(*)::bigint`,
            revenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
            tipsPaise: sql<string>`COALESCE(SUM(${orders.tipPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(
            and(
              eq(orders.restaurantId, restaurantId),
              ne(orders.status, 'CANCELLED'),
              gte(orders.createdAt, monthlyStart)
            )
          )
          .groupBy(sql`DATE_TRUNC('month', ${orders.createdAt})`)
          .orderBy(sql`DATE_TRUNC('month', ${orders.createdAt}) ASC`),

        db
          .select({
            menuItemId: orderItems.menuItemId,
            itemName: orderItems.itemNameSnapshot,
            quantitySold: sql<string>`COALESCE(SUM(${orderItems.quantity}), 0)::bigint`,
            revenuePaise: sql<string>`COALESCE(SUM(${orderItems.lineTotalPaise}), 0)::bigint`,
            ordersCount: sql<string>`COUNT(DISTINCT ${orderItems.orderId})::bigint`,
          })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .where(and(eq(orders.restaurantId, restaurantId), ne(orders.status, 'CANCELLED')))
          .groupBy(orderItems.menuItemId, orderItems.itemNameSnapshot)
          .orderBy(
            desc(sql`SUM(${orderItems.quantity})`),
            desc(sql`SUM(${orderItems.lineTotalPaise})`)
          )
          .limit(10),

        db
          .select({
            hour: sql<number>`EXTRACT(HOUR FROM ${orders.createdAt})::int`,
            ordersCount: sql<string>`COUNT(*)::bigint`,
            revenuePaise: sql<string>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(and(eq(orders.restaurantId, restaurantId), ne(orders.status, 'CANCELLED')))
          .groupBy(sql`EXTRACT(HOUR FROM ${orders.createdAt})::int`)
          .orderBy(sql`EXTRACT(HOUR FROM ${orders.createdAt})::int ASC`),

        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            tableNumber: diningTables.tableNumber,
            totalPaise: orders.totalPaise,
            cancellationReason: orders.cancellationReason,
            cancelledAt: orders.cancelledAt,
            createdAt: orders.createdAt,
          })
          .from(orders)
          .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
          .where(and(eq(orders.restaurantId, restaurantId), eq(orders.status, 'CANCELLED')))
          .orderBy(desc(orders.createdAt))
          .limit(10),
      ]);

      // Build continuous daily timeline
      const dailyMap = new Map(dailyRows.map((r) => [r.bucketKey, r]));
      const dailySales: RevenueSeriesPointDto[] = [];
      for (let i = 0; i < days; i++) {
        const d = new Date(dailyStart);
        d.setDate(dailyStart.getDate() + i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const row = dailyMap.get(key);
        dailySales.push({
          bucketKey: key,
          label: formatDayLabel(key),
          ordersCount: Number(row?.ordersCount ?? 0),
          revenuePaise: Number(row?.revenuePaise ?? 0),
          tipsPaise: Number(row?.tipsPaise ?? 0),
        });
      }

      const weeklySales: RevenueSeriesPointDto[] = weeklyRows.map((row) => ({
        bucketKey: row.bucketKey,
        label: `Wk ${formatDayLabel(row.bucketKey)}`,
        ordersCount: Number(row.ordersCount ?? 0),
        revenuePaise: Number(row.revenuePaise ?? 0),
        tipsPaise: Number(row.tipsPaise ?? 0),
      }));

      const monthlySales: RevenueSeriesPointDto[] = monthlyRows.map((row) => ({
        bucketKey: row.bucketKey,
        label: formatMonthLabel(row.bucketKey),
        ordersCount: Number(row.ordersCount ?? 0),
        revenuePaise: Number(row.revenuePaise ?? 0),
        tipsPaise: Number(row.tipsPaise ?? 0),
      }));

      const bestSellingDishes: BestSellingDishDto[] = topDishRows.map((row) => ({
        menuItemId: row.menuItemId,
        itemName: row.itemName,
        quantitySold: Number(row.quantitySold ?? 0),
        revenuePaise: Number(row.revenuePaise ?? 0),
        ordersCount: Number(row.ordersCount ?? 0),
      }));

      const hourMap = new Map(hourRows.map((r) => [Number(r.hour), r]));
      const peakOrderingHours: PeakHourDto[] = Array.from({ length: 24 }, (_, hour) => {
        const row = hourMap.get(hour);
        return {
          hour,
          label: `${String(hour).padStart(2, '0')}:00`,
          ordersCount: Number(row?.ordersCount ?? 0),
          revenuePaise: Number(row?.revenuePaise ?? 0),
        };
      });

      const recentCancelledOrders: CancelledOrderSummaryDto[] = recentCancelledRows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        tableNumber: row.tableNumber ?? null,
        totalPaise: Number(row.totalPaise ?? 0),
        cancellationReason: row.cancellationReason ?? null,
        cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      }));

      const todayRow = todayRows[0];
      const overallRow = overallRows[0];
      const cancelledRow = cancelledRows[0];
      const pendingRow = pendingRows[0];
      const activeTableRow = activeTableRows[0];
      const paymentRow = paymentRows[0];

      return {
        overview: {
          todaySalesPaise: Number(todayRow?.salesPaise ?? 0),
          todayOrdersCount: Number(todayRow?.ordersCount ?? 0),
          totalRevenuePaise: Number(overallRow?.totalRevenuePaise ?? 0),
          totalOrdersCount: Number(overallRow?.totalOrdersCount ?? 0),
          activeTablesCount: Number(activeTableRow?.activeTablesCount ?? 0),
          pendingOrdersCount: Number(pendingRow?.pendingCount ?? 0),
          averageOrderValuePaise: Number(overallRow?.avgOrderValuePaise ?? 0),
          totalTipsPaise: Number(overallRow?.totalTipsPaise ?? 0),
          cancelledOrdersCount: Number(cancelledRow?.cancelledCount ?? 0),
          cancelledRevenuePaise: Number(cancelledRow?.cancelledRevenuePaise ?? 0),
          paidRevenuePaise: Number(paymentRow?.paidRevenuePaise ?? 0),
          refundedPaise: Number(paymentRow?.refundedPaise ?? 0),
        },
        dailySales,
        weeklySales,
        monthlySales,
        bestSellingDishes,
        peakOrderingHours,
        recentCancelledOrders,
      };
    } catch (error) {
      console.error('Failed to query tenant analytics:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
