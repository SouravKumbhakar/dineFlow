import { getSocketServer, getTenantRoom } from '../../socket/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import type { AuthenticatedMembershipDto } from '../auth/auth.types.ts';
import { PaymentsRepository } from './payments.repository.ts';
import type {
  CreatePaymentCheckoutDto,
  CreateRazorpayPaymentInput,
  FailRazorpayPaymentInput,
  OrderPaymentTargetRecord,
  PaymentRecordDto,
  RazorpayWebhookPayload,
  RefundPaymentInput,
  VerifyPaymentResultDto,
  VerifyRazorpayPaymentInput,
} from './payments.types.ts';
import { RazorpayClient } from './razorpay.client.ts';

export class PaymentsService {
  private readonly repository: PaymentsRepository;
  private readonly razorpayClient: RazorpayClient;
  private readonly auditService: AuditService;

  constructor(
    repository = new PaymentsRepository(),
    razorpayClient = new RazorpayClient(),
    auditService = new AuditService()
  ) {
    this.repository = repository;
    this.razorpayClient = razorpayClient;
    this.auditService = auditService;
  }

  private assertOrderAccess(
    order: OrderPaymentTargetRecord,
    context: {
      sessionToken?: string;
      memberships?: AuthenticatedMembershipDto[];
      isSuperAdmin?: boolean;
    }
  ): void {
    if (context.isSuperAdmin) return;

    const hasStaffMembership = Boolean(
      context.memberships?.some((m) => m.restaurantId === order.restaurantId && m.isActive)
    );
    if (hasStaffMembership) return;

    if (
      context.sessionToken &&
      order.tableSessionToken &&
      context.sessionToken === order.tableSessionToken
    ) {
      return;
    }

    throw new AppError(
      403,
      'PAYMENT_ACCESS_DENIED',
      'A matching active table session token or staff authorization is required'
    );
  }

  private emitPaymentUpdate(
    restaurantId: string,
    tableSessionId: string | null,
    payment: PaymentRecordDto
  ): void {
    const io = getSocketServer();
    if (!io) return;

    let emitter = io
      .to(getTenantRoom(restaurantId, 'manager'))
      .to(getTenantRoom(restaurantId, 'kitchen'));

    if (tableSessionId) {
      emitter = emitter.to(getTenantRoom(restaurantId, 'table', tableSessionId));
    }

    emitter.emit('payment:updated', payment);
  }

  async createCheckoutOrder(
    input: CreateRazorpayPaymentInput,
    access: {
      sessionToken?: string;
      memberships?: AuthenticatedMembershipDto[];
      isSuperAdmin?: boolean;
    }
  ): Promise<CreatePaymentCheckoutDto> {
    const order = await this.repository.findOrderForPayment(input.orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    this.assertOrderAccess(order, {
      ...access,
      sessionToken: access.sessionToken ?? input.sessionToken,
    });

    if (order.orderStatus === 'CANCELLED') {
      throw new AppError(409, 'ORDER_CANCELLED', 'Cancelled orders cannot be paid');
    }

    if (
      order.paymentStatus === 'PAID' ||
      order.paymentStatus === 'REFUNDED' ||
      order.paymentStatus === 'PARTIALLY_REFUNDED'
    ) {
      throw new AppError(409, 'ORDER_ALREADY_PAID', 'This order has already been paid');
    }

    let tipPaise = order.tipPaise;
    let totalPaise = order.totalPaise;

    if (typeof input.tipPaise === 'number' && input.tipPaise !== order.tipPaise) {
      tipPaise = input.tipPaise;
      totalPaise = order.subtotalPaise + order.taxPaise + order.serviceChargePaise + tipPaise;
      await this.repository.updateOrderTipAndTotal(
        order.id,
        order.restaurantId,
        tipPaise,
        totalPaise
      );
    }

    if (totalPaise <= 0) {
      throw new AppError(400, 'INVALID_PAYMENT_AMOUNT', 'Order total must be greater than zero');
    }

    const { keyId } = this.razorpayClient.getKeyCredentials();
    const receipt = `${order.orderNumber}-${Date.now().toString().slice(-6)}`.slice(0, 40);

    const rzOrder = await this.razorpayClient.createOrder({
      amountPaise: totalPaise,
      currency: order.currency,
      receipt,
      notes: {
        dineflowOrderId: order.id,
        dineflowOrderNumber: order.orderNumber,
        restaurantId: order.restaurantId,
      },
    });

    const payment = await this.repository.createPendingPaymentRecord({
      restaurantId: order.restaurantId,
      orderId: order.id,
      razorpayOrderId: rzOrder.id,
      amountPaise: totalPaise,
      tipPaise,
      currency: order.currency,
    });

    this.emitPaymentUpdate(order.restaurantId, order.tableSessionId, payment);

    return {
      paymentId: payment.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzOrder.id,
      keyId,
      amountPaise: totalPaise,
      tipPaise,
      currency: order.currency,
      restaurantName: order.restaurantName,
      receipt,
    };
  }

  async verifyCheckoutPayment(
    input: VerifyRazorpayPaymentInput,
    access: {
      sessionToken?: string;
      memberships?: AuthenticatedMembershipDto[];
      isSuperAdmin?: boolean;
      actorUserId?: string;
    }
  ): Promise<VerifyPaymentResultDto> {
    const order = await this.repository.findOrderForPayment(input.orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    this.assertOrderAccess(order, {
      ...access,
      sessionToken: access.sessionToken ?? input.sessionToken,
    });

    const payment = await this.repository.findPaymentByRazorpayOrderId(input.razorpayOrderId);
    if (!payment || payment.orderId !== order.id || payment.restaurantId !== order.restaurantId) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Matching payment record not found');
    }

    const isSignatureValid = this.razorpayClient.verifyCheckoutSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature
    );

    if (!isSignatureValid) {
      throw new AppError(
        400,
        'INVALID_PAYMENT_SIGNATURE',
        'Razorpay payment signature verification failed'
      );
    }

    if (payment.status === 'PAID') {
      return {
        payment,
        orderPaymentStatus: 'PAID',
      };
    }

    const captured = await this.repository.markPaymentCapturedAtomically({
      paymentId: payment.id,
      restaurantId: order.restaurantId,
      orderId: order.id,
      razorpayPaymentId: input.razorpayPaymentId,
      razorpaySignature: input.razorpaySignature,
    });

    await this.auditService.recordSafe({
      restaurantId: order.restaurantId,
      actorUserId: access.actorUserId ?? null,
      action: 'PAYMENT_VERIFIED',
      entityType: 'PAYMENT',
      entityId: captured.id,
      metadata: {
        orderId: order.id,
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        amountPaise: captured.amountPaise,
      },
    });

    this.emitPaymentUpdate(order.restaurantId, captured.tableSessionId, captured);

    return {
      payment: captured,
      orderPaymentStatus: 'PAID',
    };
  }

  async recordCheckoutFailure(
    input: FailRazorpayPaymentInput,
    access: {
      sessionToken?: string;
      memberships?: AuthenticatedMembershipDto[];
      isSuperAdmin?: boolean;
      actorUserId?: string;
    }
  ): Promise<PaymentRecordDto> {
    const order = await this.repository.findOrderForPayment(input.orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    this.assertOrderAccess(order, {
      ...access,
      sessionToken: access.sessionToken ?? input.sessionToken,
    });

    const payment = await this.repository.findPaymentByRazorpayOrderId(input.razorpayOrderId);
    if (!payment || payment.orderId !== order.id || payment.restaurantId !== order.restaurantId) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Matching payment record not found');
    }

    if (
      payment.status === 'PAID' ||
      payment.status === 'REFUNDED' ||
      payment.status === 'PARTIALLY_REFUNDED'
    ) {
      return payment;
    }

    const failed = await this.repository.markPaymentFailedAtomically({
      paymentId: payment.id,
      restaurantId: order.restaurantId,
      orderId: order.id,
      reason: input.reason ?? 'Customer cancelled or payment declined',
    });

    this.emitPaymentUpdate(order.restaurantId, failed.tableSessionId, failed);
    return failed;
  }

  async handleWebhook(params: {
    rawBody: Buffer | undefined;
    signature: string | undefined;
    eventIdHeader: string | undefined;
    payload: RazorpayWebhookPayload;
  }): Promise<{ handled: boolean; duplicate?: boolean; event: string }> {
    if (!params.rawBody || !params.signature) {
      throw new AppError(
        400,
        'WEBHOOK_SIGNATURE_REQUIRED',
        'Webhook raw payload and X-Razorpay-Signature header are required'
      );
    }

    const valid = this.razorpayClient.verifyWebhookSignature(params.rawBody, params.signature);
    if (!valid) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature');
    }

    const event = params.payload.event ?? 'unknown';
    const paymentEntity = params.payload.payload?.payment?.entity;
    const orderEntity = params.payload.payload?.order?.entity;
    const refundEntity = params.payload.payload?.refund?.entity;

    const dedupeEventId =
      params.eventIdHeader?.trim() ||
      [
        event,
        refundEntity?.id ?? paymentEntity?.id ?? orderEntity?.id ?? 'none',
        params.payload.created_at ?? '',
      ].join(':');

    if (dedupeEventId && (await this.repository.hasProcessedWebhookEvent(dedupeEventId))) {
      return { handled: true, duplicate: true, event };
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
      const razorpayPaymentId = paymentEntity?.id;
      if (!razorpayOrderId) {
        return { handled: false, event };
      }

      const existing = await this.repository.findPaymentByRazorpayOrderId(razorpayOrderId);
      if (!existing) {
        return { handled: false, event };
      }

      if (existing.status === 'PAID') {
        return { handled: true, duplicate: true, event };
      }

      const updated = await this.repository.markPaymentCapturedAtomically({
        paymentId: existing.id,
        restaurantId: existing.restaurantId,
        orderId: existing.orderId,
        razorpayPaymentId: razorpayPaymentId ?? existing.razorpayPaymentId ?? razorpayOrderId,
        webhookEventId: dedupeEventId,
      });

      await this.auditService.recordSafe({
        restaurantId: existing.restaurantId,
        action: 'PAYMENT_WEBHOOK_CAPTURED',
        entityType: 'PAYMENT',
        entityId: updated.id,
        metadata: { event, dedupeEventId },
      });

      this.emitPaymentUpdate(existing.restaurantId, existing.tableSessionId, updated);
      return { handled: true, event };
    }

    if (event === 'payment.failed') {
      const razorpayOrderId = paymentEntity?.order_id;
      if (!razorpayOrderId) {
        return { handled: false, event };
      }

      const existing = await this.repository.findPaymentByRazorpayOrderId(razorpayOrderId);
      if (!existing) {
        return { handled: false, event };
      }

      if (
        existing.status === 'PAID' ||
        existing.status === 'REFUNDED' ||
        existing.status === 'PARTIALLY_REFUNDED'
      ) {
        return { handled: true, duplicate: true, event };
      }

      const failed = await this.repository.markPaymentFailedAtomically({
        paymentId: existing.id,
        restaurantId: existing.restaurantId,
        orderId: existing.orderId,
        razorpayPaymentId: paymentEntity?.id ?? null,
        reason:
          paymentEntity?.error_description ||
          paymentEntity?.error_reason ||
          'Payment failed via Razorpay webhook',
        webhookEventId: dedupeEventId,
      });

      this.emitPaymentUpdate(existing.restaurantId, existing.tableSessionId, failed);
      return { handled: true, event };
    }

    if (event === 'refund.processed' || event === 'refund.created') {
      const razorpayPaymentId = refundEntity?.payment_id ?? paymentEntity?.id;
      const refundAmount = refundEntity?.amount;
      if (!razorpayPaymentId || typeof refundAmount !== 'number') {
        return { handled: false, event };
      }

      const existing = await this.repository.findPaymentByRazorpayPaymentId(razorpayPaymentId);
      if (!existing) {
        return { handled: false, event };
      }

      const cappedRefunded = Math.min(existing.amountPaise, existing.refundedPaise + refundAmount);
      const nextStatus = cappedRefunded >= existing.amountPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

      const refunded = await this.repository.applyRefundAtomically({
        paymentId: existing.id,
        restaurantId: existing.restaurantId,
        orderId: existing.orderId,
        newRefundedPaise: cappedRefunded,
        nextStatus,
        webhookEventId: dedupeEventId,
      });

      this.emitPaymentUpdate(existing.restaurantId, existing.tableSessionId, refunded);
      return { handled: true, event };
    }

    return { handled: false, event };
  }

  async issueRefund(
    restaurantId: string,
    actorUserId: string,
    paymentId: string,
    input: RefundPaymentInput
  ): Promise<PaymentRecordDto> {
    const payment = await this.repository.findPaymentByIdInTenant(paymentId, restaurantId);
    if (!payment) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
    }

    if (payment.status !== 'PAID' && payment.status !== 'PARTIALLY_REFUNDED') {
      throw new AppError(
        409,
        'PAYMENT_NOT_REFUNDABLE',
        `Cannot refund a payment with status ${payment.status}`
      );
    }

    if (!payment.razorpayPaymentId) {
      throw new AppError(
        409,
        'MISSING_GATEWAY_PAYMENT_ID',
        'Cannot issue refund without a verified Razorpay payment ID'
      );
    }

    const remainingRefundable = payment.amountPaise - payment.refundedPaise;
    if (remainingRefundable <= 0) {
      throw new AppError(409, 'ALREADY_FULLY_REFUNDED', 'This payment has already been refunded');
    }

    const refundAmount = input.amountPaise ?? remainingRefundable;
    if (refundAmount > remainingRefundable) {
      throw new AppError(
        400,
        'REFUND_EXCEEDS_BALANCE',
        `Refund amount exceeds remaining paid balance of ${remainingRefundable} paise`
      );
    }

    const gatewayRefund = await this.razorpayClient.createRefund({
      razorpayPaymentId: payment.razorpayPaymentId,
      amountPaise: refundAmount,
      notes: {
        dineflowPaymentId: payment.id,
        reason: input.reason ?? 'Restaurant manager initiated refund',
      },
    });

    const newRefundedPaise = payment.refundedPaise + refundAmount;
    const nextStatus = newRefundedPaise >= payment.amountPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

    const updated = await this.repository.applyRefundAtomically({
      paymentId: payment.id,
      restaurantId,
      orderId: payment.orderId,
      newRefundedPaise,
      nextStatus,
    });

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'PAYMENT_REFUNDED',
      entityType: 'PAYMENT',
      entityId: updated.id,
      metadata: {
        refundId: gatewayRefund.id,
        refundAmountPaise: refundAmount,
        reason: input.reason ?? null,
      },
    });

    this.emitPaymentUpdate(restaurantId, updated.tableSessionId, updated);
    return updated;
  }

  async listOrderPayments(
    orderId: string,
    access: {
      sessionToken?: string;
      memberships?: AuthenticatedMembershipDto[];
      isSuperAdmin?: boolean;
    }
  ): Promise<PaymentRecordDto[]> {
    const order = await this.repository.findOrderForPayment(orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    this.assertOrderAccess(order, access);
    return this.repository.listPaymentsByOrder(order.id, order.restaurantId);
  }

  async listAdminPayments(restaurantId: string): Promise<PaymentRecordDto[]> {
    return this.repository.listTenantPayments(restaurantId);
  }
}
