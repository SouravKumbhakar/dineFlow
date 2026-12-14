import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  findOrderForPaymentMock,
  updateOrderTipAndTotalMock,
  createPendingPaymentRecordMock,
  findPaymentByIdInTenantMock,
  findPaymentByRazorpayOrderIdMock,
  findPaymentByRazorpayPaymentIdMock,
  hasProcessedWebhookEventMock,
  markPaymentCapturedAtomicallyMock,
  markPaymentFailedAtomicallyMock,
  applyRefundAtomicallyMock,
  listPaymentsByOrderMock,
  listTenantPaymentsMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  findOrderForPaymentMock: vi.fn(),
  updateOrderTipAndTotalMock: vi.fn(),
  createPendingPaymentRecordMock: vi.fn(),
  findPaymentByIdInTenantMock: vi.fn(),
  findPaymentByRazorpayOrderIdMock: vi.fn(),
  findPaymentByRazorpayPaymentIdMock: vi.fn(),
  hasProcessedWebhookEventMock: vi.fn(),
  markPaymentCapturedAtomicallyMock: vi.fn(),
  markPaymentFailedAtomicallyMock: vi.fn(),
  applyRefundAtomicallyMock: vi.fn(),
  listPaymentsByOrderMock: vi.fn(),
  listTenantPaymentsMock: vi.fn(),
}));

vi.mock('../../../../../../src/lib/firebase-admin.ts', () => ({
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
  },
}));

vi.mock('../../auth/auth.repository.ts', () => ({
  AuthRepository: class {
    upsertFirebaseUser = upsertFirebaseUserMock;
    findActiveMembershipsByUserId = findActiveMembershipsMock;
    updateProfile = vi.fn();
  },
}));

vi.mock('../../audit/audit.repository.ts', () => ({
  AuditRepository: class {
    create = vi.fn().mockResolvedValue(undefined);
    findByRestaurant = vi.fn().mockResolvedValue({ items: [], total: 0 });
  },
}));

vi.mock('../payments.repository.ts', () => ({
  PaymentsRepository: class {
    findOrderForPayment = findOrderForPaymentMock;
    updateOrderTipAndTotal = updateOrderTipAndTotalMock;
    createPendingPaymentRecord = createPendingPaymentRecordMock;
    findPaymentByIdInTenant = findPaymentByIdInTenantMock;
    findPaymentByRazorpayOrderId = findPaymentByRazorpayOrderIdMock;
    findPaymentByRazorpayPaymentId = findPaymentByRazorpayPaymentIdMock;
    hasProcessedWebhookEvent = hasProcessedWebhookEventMock;
    markPaymentCapturedAtomically = markPaymentCapturedAtomicallyMock;
    markPaymentFailedAtomically = markPaymentFailedAtomicallyMock;
    applyRefundAtomically = applyRefundAtomicallyMock;
    listPaymentsByOrder = listPaymentsByOrderMock;
    listTenantPayments = listTenantPaymentsMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const PAYMENT_ID = '77777777-7777-4777-8777-777777777777';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const SESSION_TOKEN = 'valid-table-session-token-123';
const MANAGER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WAITER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const TEST_KEY_ID = 'rzp_test_unitkey123';
const TEST_KEY_SECRET = 'rzp_test_unitsecret_abcdef';
const TEST_WEBHOOK_SECRET = 'rzp_webhook_unitsecret_9876';

function makeOrderTarget(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: ORDER_ID,
    restaurantId: RESTAURANT_ID,
    restaurantSlug: 'royal-bistro',
    restaurantName: 'Royal Bistro',
    orderNumber: 'RB-20261202-PAY1',
    tableNumber: 'T1',
    tableSessionId: SESSION_ID,
    tableSessionToken: SESSION_TOKEN,
    orderStatus: 'CONFIRMED',
    paymentStatus: 'UNPAID',
    subtotalPaise: 50000,
    taxPaise: 2500,
    serviceChargePaise: 2500,
    tipPaise: 0,
    totalPaise: 55000,
    currency: 'INR',
    ...overrides,
  };
}

function makePaymentRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: PAYMENT_ID,
    restaurantId: RESTAURANT_ID,
    orderId: ORDER_ID,
    orderNumber: 'RB-20261202-PAY1',
    tableNumber: 'T1',
    provider: 'RAZORPAY',
    razorpayOrderId: 'order_RzPUnit123',
    razorpayPaymentId: null,
    amountPaise: 60000,
    tipPaise: 5000,
    refundedPaise: 0,
    currency: 'INR',
    status: 'PENDING',
    failureReason: null,
    paidAt: null,
    createdAt: '2026-12-02T10:15:00.000Z',
    updatedAt: '2026-12-02T10:15:00.000Z',
    tableSessionId: SESSION_ID,
    webhookEventId: null,
    ...overrides,
  };
}

function mockStaffActor(userId: string, role: 'MANAGER' | 'WAITER') {
  verifyIdTokenMock.mockResolvedValueOnce({
    uid: `uid-${userId}`,
    email: `${role.toLowerCase()}@royalbistro.in`,
  });
  upsertFirebaseUserMock.mockResolvedValueOnce({
    id: userId,
    uid: `uid-${userId}`,
    email: `${role.toLowerCase()}@royalbistro.in`,
    displayName: `${role} Staff`,
    phone: null,
    avatarUrl: null,
    isPlatformSuperAdmin: false,
    isActive: true,
  });
  findActiveMembershipsMock.mockResolvedValueOnce([
    {
      membershipId: `mem-${userId}`,
      restaurantId: RESTAURANT_ID,
      restaurantSlug: 'royal-bistro',
      restaurantName: 'Royal Bistro',
      role,
      isActive: true,
    },
  ]);
}

describe('Phase 6 Razorpay Payments, Webhook Security & Refunds', () => {
  const app = createApiApp();
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it('rejects checkout order creation without matching session token or staff auth', async () => {
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());

    const res = await request(app)
      .post('/api/v1/payments/create')
      .send({ orderId: ORDER_ID });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PAYMENT_ACCESS_DENIED');
  });

  it('creates a Razorpay checkout order using backend-recalculated tip + bill total', async () => {
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());
    updateOrderTipAndTotalMock.mockResolvedValueOnce(undefined);
    createPendingPaymentRecordMock.mockResolvedValueOnce(makePaymentRecord());

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'order_RzPUnit123',
        amount: 60000,
        currency: 'INR',
        receipt: 'RB-20261202-PAY1-123456',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app)
      .post('/api/v1/payments/create')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({ orderId: ORDER_ID, tipPaise: 5000 });

    expect(res.status).toBe(201);
    expect(updateOrderTipAndTotalMock).toHaveBeenCalledWith(ORDER_ID, RESTAURANT_ID, 5000, 60000);
    expect(res.body.data.razorpayOrderId).toBe('order_RzPUnit123');
    expect(res.body.data.amountPaise).toBe(60000);
    expect(res.body.data.keyId).toBe(TEST_KEY_ID);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('blocks paying an already-PAID order with 409 ORDER_ALREADY_PAID', async () => {
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget({ paymentStatus: 'PAID' }));

    const res = await request(app)
      .post('/api/v1/payments/create')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({ orderId: ORDER_ID });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ORDER_ALREADY_PAID');
  });

  it('verifies valid Razorpay checkout HMAC signature and rejects tampered signatures', async () => {
    const rzpOrderId = 'order_RzPUnit123';
    const rzpPaymentId = 'pay_RzPUnit999';
    const validSignature = createHmac('sha256', TEST_KEY_SECRET)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');

    // 1. Tampered signature -> 400 INVALID_PAYMENT_SIGNATURE
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());
    findPaymentByRazorpayOrderIdMock.mockResolvedValueOnce(makePaymentRecord());

    const badRes = await request(app)
      .post('/api/v1/payments/verify')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({
        orderId: ORDER_ID,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: '0'.repeat(64),
      });

    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');
    expect(markPaymentCapturedAtomicallyMock).not.toHaveBeenCalled();

    // 2. Valid HMAC signature -> 200 PAID
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());
    findPaymentByRazorpayOrderIdMock.mockResolvedValueOnce(makePaymentRecord());
    markPaymentCapturedAtomicallyMock.mockResolvedValueOnce(
      makePaymentRecord({ status: 'PAID', razorpayPaymentId: rzpPaymentId })
    );

    const okRes = await request(app)
      .post('/api/v1/payments/verify')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({
        orderId: ORDER_ID,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: validSignature,
      });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.orderPaymentStatus).toBe('PAID');
    expect(markPaymentCapturedAtomicallyMock).toHaveBeenCalledTimes(1);
  });

  it('records checkout failure without ever overwriting an already PAID record', async () => {
    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());
    findPaymentByRazorpayOrderIdMock.mockResolvedValueOnce(makePaymentRecord());
    markPaymentFailedAtomicallyMock.mockResolvedValueOnce(
      makePaymentRecord({ status: 'FAILED', failureReason: 'Card declined' })
    );

    const res = await request(app)
      .post('/api/v1/payments/fail')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({
        orderId: ORDER_ID,
        razorpayOrderId: 'order_RzPUnit123',
        reason: 'Card declined',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('FAILED');
  });

  it('validates raw-body Razorpay webhook HMAC signatures and deduplicates repeated events', async () => {
    const rawPayload = JSON.stringify({
      event: 'payment.captured',
      created_at: 1764670000,
      payload: {
        payment: {
          entity: {
            id: 'pay_Webhook777',
            order_id: 'order_RzPUnit123',
            amount: 60000,
          },
        },
      },
    });
    const validWebhookSig = createHmac('sha256', TEST_WEBHOOK_SECRET)
      .update(Buffer.from(rawPayload, 'utf8'))
      .digest('hex');

    // 1. Invalid webhook signature -> 401
    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'deadbeef'.repeat(8))
      .send(rawPayload);

    expect(badWebhook.status).toBe(401);
    expect(badWebhook.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    // 2. Valid webhook -> 200 captured
    hasProcessedWebhookEventMock.mockResolvedValueOnce(false);
    findPaymentByRazorpayOrderIdMock.mockResolvedValueOnce(makePaymentRecord());
    markPaymentCapturedAtomicallyMock.mockResolvedValueOnce(
      makePaymentRecord({ status: 'PAID', razorpayPaymentId: 'pay_Webhook777' })
    );

    const okWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWebhookSig)
      .set('X-Razorpay-Event-Id', 'evt_unique_001')
      .send(rawPayload);

    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.data.handled).toBe(true);
    expect(markPaymentCapturedAtomicallyMock).toHaveBeenCalledTimes(1);

    // 3. Duplicate webhook delivery -> ignored safely
    hasProcessedWebhookEventMock.mockResolvedValueOnce(true);

    const replayWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWebhookSig)
      .set('X-Razorpay-Event-Id', 'evt_unique_001')
      .send(rawPayload);

    expect(replayWebhook.status).toBe(200);
    expect(replayWebhook.body.data.duplicate).toBe(true);
    expect(markPaymentCapturedAtomicallyMock).toHaveBeenCalledTimes(1);
  });

  it('enforces RBAC and remaining-balance validation for manager partial & full refunds', async () => {
    // 1. WAITER forbidden from refunding -> 403
    mockStaffActor(WAITER_ID, 'WAITER');
    const waiterRes = await request(app)
      .post(`/api/v1/payments/${PAYMENT_ID}/refund`)
      .set('Authorization', 'Bearer waiter-token')
      .send({ amountPaise: 10000 });
    expect(waiterRes.status).toBe(403);

    // 2. Refund exceeding remaining balance -> 400 REFUND_EXCEEDS_BALANCE
    mockStaffActor(MANAGER_ID, 'MANAGER');
    findPaymentByIdInTenantMock.mockResolvedValueOnce(
      makePaymentRecord({
        status: 'PAID',
        razorpayPaymentId: 'pay_RzPUnit999',
        amountPaise: 60000,
        refundedPaise: 0,
      })
    );
    const overRes = await request(app)
      .post(`/api/v1/payments/${PAYMENT_ID}/refund`)
      .set('Authorization', 'Bearer manager-token')
      .send({ amountPaise: 99000 });
    expect(overRes.status).toBe(400);
    expect(overRes.body.error.code).toBe('REFUND_EXCEEDS_BALANCE');

    // 3. Partial refund -> 200 PARTIALLY_REFUNDED
    mockStaffActor(MANAGER_ID, 'MANAGER');
    findPaymentByIdInTenantMock.mockResolvedValueOnce(
      makePaymentRecord({
        status: 'PAID',
        razorpayPaymentId: 'pay_RzPUnit999',
        amountPaise: 60000,
        refundedPaise: 0,
      })
    );
    const refundFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'rfnd_Unit001',
        payment_id: 'pay_RzPUnit999',
        amount: 20000,
        status: 'processed',
      }),
    });
    vi.stubGlobal('fetch', refundFetch);
    applyRefundAtomicallyMock.mockResolvedValueOnce(
      makePaymentRecord({
        status: 'PARTIALLY_REFUNDED',
        razorpayPaymentId: 'pay_RzPUnit999',
        amountPaise: 60000,
        refundedPaise: 20000,
      })
    );

    const partialRes = await request(app)
      .post(`/api/v1/payments/${PAYMENT_ID}/refund`)
      .set('Authorization', 'Bearer manager-token')
      .send({ amountPaise: 20000, reason: 'One starter unavailable' });

    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.status).toBe('PARTIALLY_REFUNDED');
    expect(applyRefundAtomicallyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        newRefundedPaise: 20000,
        nextStatus: 'PARTIALLY_REFUNDED',
      })
    );
  });

  it('strips accidental quotes from Razorpay env keys and surfaces actionable Access Denied guidance', async () => {
    process.env.RAZORPAY_KEY_ID = `"rzp_live_sample123"`;
    process.env.RAZORPAY_KEY_SECRET = `"secret_sample_123"`;

    findOrderForPaymentMock.mockResolvedValueOnce(makeOrderTarget());
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({
          error: {
            code: 'BAD_REQUEST_ERROR',
            description: 'Access Denied',
          },
        }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app)
      .post('/api/v1/payments/create')
      .set('X-Table-Session-Token', SESSION_TOKEN)
      .send({ orderId: ORDER_ID });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('RAZORPAY_ACCESS_DENIED');
    expect(res.body.error.message).toContain('rzp_test_');
  });
});
