import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  diningTables,
  orders,
  payments,
  restaurants,
  tableSessions,
} from '../../../../../src/db/schema.ts';
import type {
  InternalPaymentLookupRecord,
  OrderPaymentTargetRecord,
  PaymentRecordDto,
  PaymentStatus,
} from './payments.types.ts';

function toPaymentDto(row: {
  payment: typeof payments.$inferSelect;
  orderNumber: string;
  tableNumber: string | null;
}): PaymentRecordDto {
  return {
    id: row.payment.id,
    restaurantId: row.payment.restaurantId,
    orderId: row.payment.orderId,
    orderNumber: row.orderNumber,
    tableNumber: row.tableNumber ?? null,
    provider: row.payment.provider,
    razorpayOrderId: row.payment.razorpayOrderId,
    razorpayPaymentId: row.payment.razorpayPaymentId,
    amountPaise: row.payment.amountPaise,
    tipPaise: row.payment.tipPaise,
    refundedPaise: row.payment.refundedPaise,
    currency: row.payment.currency,
    status: row.payment.status,
    failureReason: row.payment.failureReason,
    paidAt: row.payment.paidAt ? row.payment.paidAt.toISOString() : null,
    createdAt: row.payment.createdAt.toISOString(),
    updatedAt: row.payment.updatedAt.toISOString(),
  };
}

export class PaymentsRepository {
  async findOrderForPayment(orderId: string): Promise<OrderPaymentTargetRecord | null> {
    try {
      const [row] = await db
        .select({
          order: orders,
          restaurantSlug: restaurants.slug,
          restaurantName: restaurants.name,
          currency: restaurants.currency,
          tableNumber: diningTables.tableNumber,
          tableSessionToken: tableSessions.sessionToken,
        })
        .from(orders)
        .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .leftJoin(tableSessions, eq(orders.tableSessionId, tableSessions.id))
        .where(eq(orders.id, orderId))
        .limit(1);

      if (!row) return null;

      return {
        id: row.order.id,
        restaurantId: row.order.restaurantId,
        restaurantSlug: row.restaurantSlug,
        restaurantName: row.restaurantName,
        orderNumber: row.order.orderNumber,
        tableNumber: row.tableNumber ?? null,
        tableSessionId: row.order.tableSessionId,
        tableSessionToken: row.tableSessionToken ?? null,
        orderStatus: row.order.status,
        paymentStatus: row.order.paymentStatus,
        subtotalPaise: row.order.subtotalPaise,
        taxPaise: row.order.taxPaise,
        serviceChargePaise: row.order.serviceChargePaise,
        tipPaise: row.order.tipPaise,
        totalPaise: row.order.totalPaise,
        currency: row.currency,
      };
    } catch (error) {
      console.error('Failed to look up order for payment:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateOrderTipAndTotal(
    orderId: string,
    restaurantId: string,
    tipPaise: number,
    totalPaise: number
  ): Promise<void> {
    try {
      await db
        .update(orders)
        .set({
          tipPaise,
          totalPaise,
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, orderId), eq(orders.restaurantId, restaurantId)));
    } catch (error) {
      console.error('Failed to update order tip before payment:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async createPendingPaymentRecord(params: {
    restaurantId: string;
    orderId: string;
    razorpayOrderId: string;
    amountPaise: number;
    tipPaise: number;
    currency: string;
  }): Promise<PaymentRecordDto> {
    try {
      const paymentId = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(payments)
          .values({
            restaurantId: params.restaurantId,
            orderId: params.orderId,
            provider: 'RAZORPAY',
            razorpayOrderId: params.razorpayOrderId,
            amountPaise: params.amountPaise,
            tipPaise: params.tipPaise,
            currency: params.currency,
            status: 'PENDING',
          })
          .returning({ id: payments.id });

        await tx
          .update(orders)
          .set({
            paymentStatus: 'PENDING',
            updatedAt: new Date(),
          })
          .where(
            and(eq(orders.id, params.orderId), eq(orders.restaurantId, params.restaurantId))
          );

        return inserted.id;
      });

      const created = await this.findPaymentByIdInTenant(paymentId, params.restaurantId);
      if (!created) {
        throw new Error('Created payment record not found');
      }
      return created;
    } catch (error) {
      console.error('Failed to create pending payment record:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findPaymentByIdInTenant(
    paymentId: string,
    restaurantId: string
  ): Promise<InternalPaymentLookupRecord | null> {
    try {
      const [row] = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          tableSessionId: orders.tableSessionId,
          tableNumber: diningTables.tableNumber,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(and(eq(payments.id, paymentId), eq(payments.restaurantId, restaurantId)))
        .limit(1);

      if (!row) return null;
      return {
        ...toPaymentDto(row),
        tableSessionId: row.tableSessionId,
        webhookEventId: row.payment.webhookEventId,
      };
    } catch (error) {
      console.error('Failed to find payment by ID:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findPaymentByRazorpayOrderId(
    razorpayOrderId: string
  ): Promise<InternalPaymentLookupRecord | null> {
    try {
      const [row] = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          tableSessionId: orders.tableSessionId,
          tableNumber: diningTables.tableNumber,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(eq(payments.razorpayOrderId, razorpayOrderId))
        .limit(1);

      if (!row) return null;
      return {
        ...toPaymentDto(row),
        tableSessionId: row.tableSessionId,
        webhookEventId: row.payment.webhookEventId,
      };
    } catch (error) {
      console.error('Failed to find payment by Razorpay order ID:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findPaymentByRazorpayPaymentId(
    razorpayPaymentId: string
  ): Promise<InternalPaymentLookupRecord | null> {
    try {
      const [row] = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          tableSessionId: orders.tableSessionId,
          tableNumber: diningTables.tableNumber,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(eq(payments.razorpayPaymentId, razorpayPaymentId))
        .limit(1);

      if (!row) return null;
      return {
        ...toPaymentDto(row),
        tableSessionId: row.tableSessionId,
        webhookEventId: row.payment.webhookEventId,
      };
    } catch (error) {
      console.error('Failed to find payment by Razorpay payment ID:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async hasProcessedWebhookEvent(webhookEventId: string): Promise<boolean> {
    try {
      const [row] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.webhookEventId, webhookEventId))
        .limit(1);
      return Boolean(row);
    } catch (error) {
      console.error('Failed to check webhook deduplication key:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async markPaymentCapturedAtomically(params: {
    paymentId: string;
    restaurantId: string;
    orderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string | null;
    webhookEventId?: string | null;
  }): Promise<InternalPaymentLookupRecord> {
    try {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            status: 'PAID',
            razorpayPaymentId: params.razorpayPaymentId,
            ...(params.razorpaySignature ? { razorpaySignature: params.razorpaySignature } : {}),
            ...(params.webhookEventId ? { webhookEventId: params.webhookEventId } : {}),
            failureReason: null,
            paidAt: now,
            updatedAt: now,
          })
          .where(
            and(eq(payments.id, params.paymentId), eq(payments.restaurantId, params.restaurantId))
          );

        await tx
          .update(orders)
          .set({
            paymentStatus: 'PAID',
            updatedAt: now,
          })
          .where(
            and(eq(orders.id, params.orderId), eq(orders.restaurantId, params.restaurantId))
          );
      });

      const updated = await this.findPaymentByIdInTenant(params.paymentId, params.restaurantId);
      if (!updated) throw new Error('Captured payment could not be loaded');
      return updated;
    } catch (error) {
      console.error('Failed to capture payment atomically:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async markPaymentFailedAtomically(params: {
    paymentId: string;
    restaurantId: string;
    orderId: string;
    razorpayPaymentId?: string | null;
    reason: string;
    webhookEventId?: string | null;
  }): Promise<InternalPaymentLookupRecord> {
    try {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            status: 'FAILED',
            ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
            ...(params.webhookEventId ? { webhookEventId: params.webhookEventId } : {}),
            failureReason: params.reason.slice(0, 500),
            updatedAt: now,
          })
          .where(
            and(eq(payments.id, params.paymentId), eq(payments.restaurantId, params.restaurantId))
          );

        await tx
          .update(orders)
          .set({
            paymentStatus: 'FAILED',
            updatedAt: now,
          })
          .where(
            and(eq(orders.id, params.orderId), eq(orders.restaurantId, params.restaurantId))
          );
      });

      const updated = await this.findPaymentByIdInTenant(params.paymentId, params.restaurantId);
      if (!updated) throw new Error('Failed payment record could not be loaded');
      return updated;
    } catch (error) {
      console.error('Failed to mark payment as failed:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async applyRefundAtomically(params: {
    paymentId: string;
    restaurantId: string;
    orderId: string;
    newRefundedPaise: number;
    nextStatus: Extract<PaymentStatus, 'REFUNDED' | 'PARTIALLY_REFUNDED'>;
    webhookEventId?: string | null;
  }): Promise<InternalPaymentLookupRecord> {
    try {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            refundedPaise: params.newRefundedPaise,
            status: params.nextStatus,
            ...(params.webhookEventId ? { webhookEventId: params.webhookEventId } : {}),
            updatedAt: now,
          })
          .where(
            and(eq(payments.id, params.paymentId), eq(payments.restaurantId, params.restaurantId))
          );

        await tx
          .update(orders)
          .set({
            paymentStatus: params.nextStatus,
            updatedAt: now,
          })
          .where(
            and(eq(orders.id, params.orderId), eq(orders.restaurantId, params.restaurantId))
          );
      });

      const updated = await this.findPaymentByIdInTenant(params.paymentId, params.restaurantId);
      if (!updated) throw new Error('Refunded payment record could not be loaded');
      return updated;
    } catch (error) {
      console.error('Failed to apply refund atomically:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listPaymentsByOrder(orderId: string, restaurantId: string): Promise<PaymentRecordDto[]> {
    try {
      const rows = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          tableNumber: diningTables.tableNumber,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(and(eq(payments.orderId, orderId), eq(payments.restaurantId, restaurantId)))
        .orderBy(desc(payments.createdAt));

      return rows.map(toPaymentDto);
    } catch (error) {
      console.error('Failed to list order payments:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listTenantPayments(restaurantId: string): Promise<PaymentRecordDto[]> {
    try {
      const rows = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          tableNumber: diningTables.tableNumber,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
        .where(eq(payments.restaurantId, restaurantId))
        .orderBy(desc(payments.createdAt))
        .limit(150);

      return rows.map(toPaymentDto);
    } catch (error) {
      console.error('Failed to list tenant payments:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
