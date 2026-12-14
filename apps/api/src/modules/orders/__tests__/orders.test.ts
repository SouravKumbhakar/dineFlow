import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  findActiveRestaurantBySlugMock,
  findActiveTableByQrTokenMock,
  findSessionForTableOrderMock,
  findOrderByIdempotencyKeyMock,
  findMenuItemsForTenantMock,
  persistOrderAtomicallyMock,
  findOrderByIdMock,
  findSessionWithOrdersByTokenMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  findActiveRestaurantBySlugMock: vi.fn(),
  findActiveTableByQrTokenMock: vi.fn(),
  findSessionForTableOrderMock: vi.fn(),
  findOrderByIdempotencyKeyMock: vi.fn(),
  findMenuItemsForTenantMock: vi.fn(),
  persistOrderAtomicallyMock: vi.fn(),
  findOrderByIdMock: vi.fn(),
  findSessionWithOrdersByTokenMock: vi.fn(),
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

vi.mock('../orders.repository.ts', () => ({
  OrdersRepository: class {
    findActiveRestaurantBySlug = findActiveRestaurantBySlugMock;
    findActiveTableByQrToken = findActiveTableByQrTokenMock;
    findSessionForTableOrder = findSessionForTableOrderMock;
    findOrderByIdempotencyKey = findOrderByIdempotencyKeyMock;
    findMenuItemsForTenant = findMenuItemsForTenantMock;
    persistOrderAtomically = persistOrderAtomicallyMock;
    findOrderById = findOrderByIdMock;
    findSessionWithOrdersByToken = findSessionWithOrdersByTokenMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_RESTAURANT_ID = '99999999-9999-4999-8999-999999999999';
const TABLE_ID = '22222222-2222-4222-8222-222222222222';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const ITEM_KEBAB_ID = '55555555-5555-4555-8555-555555555555';
const ITEM_DAL_ID = '66666666-6666-4666-8666-666666666666';

const ROYAL_BISTRO = {
  id: RESTAURANT_ID,
  slug: 'royal-bistro',
  name: 'Royal Bistro',
  tagline: 'Heritage Flavors',
  currency: 'INR',
  taxRateBps: 500,
  serviceChargeBps: 500,
};

const TABLE_T1 = {
  id: TABLE_ID,
  tableNumber: 'T1',
  label: 'Window Alcove 1',
  capacity: 2,
};

const ACTIVE_SESSION = {
  id: SESSION_ID,
  sessionToken: 'session-token-valid-123',
  status: 'ACTIVE' as const,
  guestCount: 2,
  startedAt: '2026-12-02T10:00:00.000Z',
  closedAt: null,
};

describe('Phase 4 Idempotent Orders, Backend Pricing & Access Control', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects POST /api/v1/orders when Idempotency-Key header is missing', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [{ menuItemId: ITEM_KEBAB_ID, quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect(persistOrderAtomicallyMock).not.toHaveBeenCalled();
  });

  it('recalculates unit price, customizations, tax, service charge, and tip on the backend', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce(null);
    findSessionForTableOrderMock.mockResolvedValueOnce(ACTIVE_SESSION);
    findMenuItemsForTenantMock.mockResolvedValueOnce([
      {
        id: ITEM_KEBAB_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Smoked Galouti Kebab',
        pricePaise: 48500,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [
          {
            name: 'Portion Size',
            required: true,
            maxSelect: 1,
            options: [
              { id: 'reg', label: 'Regular (4 pcs)', priceDeltaPaise: 0 },
              { id: 'large', label: 'Royal Platter (8 pcs)', priceDeltaPaise: 38000 },
            ],
          },
          {
            name: 'Accompaniments',
            required: false,
            maxSelect: 2,
            options: [{ id: 'mint', label: 'Extra Mint Chutney', priceDeltaPaise: 4000 }],
          },
        ],
      },
    ]);

    persistOrderAtomicallyMock.mockImplementationOnce(async (payload) => ({
      idempotentReplay: false,
      order: {
        id: ORDER_ID,
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        orderNumber: 'RB-20261202-ABC123',
        tableNumber: 'T1',
        tableLabel: 'Window Alcove 1',
        tableSessionId: SESSION_ID,
        orderType: 'DINE_IN',
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        subtotalPaise: payload.subtotalPaise,
        taxPaise: payload.taxPaise,
        serviceChargePaise: payload.serviceChargePaise,
        tipPaise: payload.tipPaise,
        totalPaise: payload.totalPaise,
        specialInstructions: payload.specialInstructions,
        confirmedAt: null,
        preparingAt: null,
        readyAt: null,
        servedAt: null,
        completedAt: null,
        cancelledAt: null,
        createdAt: '2026-12-02T10:05:00.000Z',
        updatedAt: '2026-12-02T10:05:00.000Z',
        items: payload.items.map((item: Record<string, unknown>, idx: number) => ({
          id: `item-${idx}`,
          ...item,
        })),
      },
    }));

    // Unit price: 48500 + 38000 (large) + 4000 (mint) = 90500
    // Qty 2 => subtotal 181000
    // GST 5% => 9050, Service 5% => 9050, Tip 5000 => Total 204100
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-order-key-001')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        tipPaise: 5000,
        items: [
          {
            menuItemId: ITEM_KEBAB_ID,
            quantity: 2,
            selectedCustomizations: [
              { groupName: 'Portion Size', optionIds: ['large'] },
              { groupName: 'Accompaniments', optionIds: ['mint'] },
            ],
            // Attempted tampered price should be stripped/ignored
            unitPricePaise: 100,
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.idempotentReplay).toBe(false);
    expect(res.body.data.order.subtotalPaise).toBe(181000);
    expect(res.body.data.order.taxPaise).toBe(9050);
    expect(res.body.data.order.serviceChargePaise).toBe(9050);
    expect(res.body.data.order.tipPaise).toBe(5000);
    expect(res.body.data.order.totalPaise).toBe(204100);
    expect(res.body.data.order.items[0].itemNameSnapshot).toBe('Smoked Galouti Kebab');
  });

  it('replays the existing order on duplicate Idempotency-Key without creating a second order', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce({
      tableSessionToken: ACTIVE_SESSION.sessionToken,
      order: {
        id: ORDER_ID,
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        orderNumber: 'RB-20261202-REPLAY',
        tableNumber: 'T1',
        tableLabel: 'Window Alcove 1',
        tableSessionId: SESSION_ID,
        orderType: 'DINE_IN',
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        subtotalPaise: 42500,
        taxPaise: 2125,
        serviceChargePaise: 2125,
        tipPaise: 0,
        totalPaise: 46750,
        specialInstructions: null,
        confirmedAt: null,
        preparingAt: null,
        readyAt: null,
        servedAt: null,
        completedAt: null,
        cancelledAt: null,
        createdAt: '2026-12-02T10:05:00.000Z',
        updatedAt: '2026-12-02T10:05:00.000Z',
        items: [],
      },
    });

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-order-key-001')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [{ menuItemId: ITEM_DAL_ID, quantity: 1 }],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.idempotentReplay).toBe(true);
    expect(res.body.data.order.orderNumber).toBe('RB-20261202-REPLAY');
    expect(persistOrderAtomicallyMock).not.toHaveBeenCalled();
  });

  it('rejects sold-out dishes with 409 MENU_ITEM_UNAVAILABLE', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce(null);
    findSessionForTableOrderMock.mockResolvedValueOnce(ACTIVE_SESSION);
    findMenuItemsForTenantMock.mockResolvedValueOnce([
      {
        id: ITEM_DAL_ID,
        restaurantId: RESTAURANT_ID,
        name: '24-Hour Dal Royal',
        pricePaise: 42500,
        isAvailable: false,
        isArchived: false,
        categoryIsActive: true,
        customizations: [],
      },
    ]);

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-order-soldout')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [{ menuItemId: ITEM_DAL_ID, quantity: 1 }],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MENU_ITEM_UNAVAILABLE');
    expect(persistOrderAtomicallyMock).not.toHaveBeenCalled();
  });

  it('rejects missing required customization groups with 400 REQUIRED_CUSTOMIZATION_MISSING', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce(null);
    findSessionForTableOrderMock.mockResolvedValueOnce(ACTIVE_SESSION);
    findMenuItemsForTenantMock.mockResolvedValueOnce([
      {
        id: ITEM_KEBAB_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Smoked Galouti Kebab',
        pricePaise: 48500,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [
          {
            name: 'Portion Size',
            required: true,
            maxSelect: 1,
            options: [{ id: 'reg', label: 'Regular (4 pcs)', priceDeltaPaise: 0 }],
          },
        ],
      },
    ]);

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-missing-cust')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [{ menuItemId: ITEM_KEBAB_ID, quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('REQUIRED_CUSTOMIZATION_MISSING');
  });

  it('rejects cross-tenant menu items not belonging to the target restaurant', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce(null);
    findSessionForTableOrderMock.mockResolvedValueOnce(ACTIVE_SESSION);
    // Tenant-scoped query returns empty when menuItem belongs to another restaurant
    findMenuItemsForTenantMock.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-cross-tenant')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [{ menuItemId: ITEM_DAL_ID, quantity: 1 }],
      });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MENU_ITEM_NOT_FOUND');
  });

  it('enforces order tracking access control via X-Table-Session-Token or tenant staff auth', async () => {
    const orderRecord = {
      tableSessionToken: ACTIVE_SESSION.sessionToken,
      order: {
        id: ORDER_ID,
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        orderNumber: 'RB-20261202-TRACK1',
        tableNumber: 'T1',
        tableLabel: 'Window Alcove 1',
        tableSessionId: SESSION_ID,
        orderType: 'DINE_IN',
        status: 'PREPARING',
        paymentStatus: 'UNPAID',
        subtotalPaise: 42500,
        taxPaise: 2125,
        serviceChargePaise: 2125,
        tipPaise: 0,
        totalPaise: 46750,
        specialInstructions: null,
        confirmedAt: null,
        preparingAt: null,
        readyAt: null,
        servedAt: null,
        completedAt: null,
        cancelledAt: null,
        createdAt: '2026-12-02T10:05:00.000Z',
        updatedAt: '2026-12-02T10:05:00.000Z',
        items: [],
      },
    };

    // 1. Unauthenticated & missing session token -> 403
    findOrderByIdMock.mockResolvedValueOnce(orderRecord);
    const blockedRes = await request(app).get(`/api/v1/orders/${ORDER_ID}`);
    expect(blockedRes.status).toBe(403);

    // 2. Wrong tenant staff -> 403
    verifyIdTokenMock.mockResolvedValueOnce({ uid: 'other-staff', email: 'staff@other.in' });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'u-other',
      uid: 'other-staff',
      email: 'staff@other.in',
      displayName: 'Other Staff',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-other',
        restaurantId: OTHER_RESTAURANT_ID,
        restaurantSlug: 'other-bistro',
        restaurantName: 'Other Bistro',
        role: 'MANAGER',
        isActive: true,
      },
    ]);
    findOrderByIdMock.mockResolvedValueOnce(orderRecord);
    const crossTenantRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', 'Bearer other-staff-token');
    expect(crossTenantRes.status).toBe(403);

    // 3. Matching table session token -> 200
    findOrderByIdMock.mockResolvedValueOnce(orderRecord);
    const allowedRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('X-Table-Session-Token', ACTIVE_SESSION.sessionToken);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.status).toBe('PREPARING');
  });

  it('lists all orders belonging to an active table session', async () => {
    findSessionWithOrdersByTokenMock.mockResolvedValueOnce({
      restaurant: ROYAL_BISTRO,
      table: TABLE_T1,
      session: ACTIVE_SESSION,
      orders: [
        { id: ORDER_ID, orderNumber: 'RB-20261202-001' },
        { id: '77777777-7777-4777-8777-777777777777', orderNumber: 'RB-20261202-002' },
      ],
    });

    const res = await request(app).get(
      `/api/v1/orders/session/${ACTIVE_SESSION.sessionToken}`
    );

    expect(res.status).toBe(200);
    expect(res.body.data.orders).toHaveLength(2);
  });

  it('prices Biryani + Extra Mutton customization paired with Raita, Onion Salad, Dessert & Drink accurately', async () => {
    const BIRYANI_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const RAITA_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const ONION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const PHIRNI_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const DRINK_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

    findActiveRestaurantBySlugMock.mockResolvedValueOnce(ROYAL_BISTRO);
    findActiveTableByQrTokenMock.mockResolvedValueOnce(TABLE_T1);
    findOrderByIdempotencyKeyMock.mockResolvedValueOnce(null);
    findSessionForTableOrderMock.mockResolvedValueOnce(ACTIVE_SESSION);
    findMenuItemsForTenantMock.mockResolvedValueOnce([
      {
        id: BIRYANI_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Chicken Biryani Solo',
        pricePaise: 25000,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [
          {
            name: 'Spice & Dum Finish',
            required: true,
            maxSelect: 1,
            options: [{ id: 'spicy-masala', label: 'Spicy Mirch Masala', priceDeltaPaise: 0 }],
          },
          {
            name: 'Biryani Protein & Dum Aloo Add-Ons',
            required: false,
            maxSelect: 4,
            options: [{ id: 'extra-mutton', label: 'Extra Mutton Piece', priceDeltaPaise: 20000 }],
          },
        ],
      },
      {
        id: RAITA_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Vegetable Raita',
        pricePaise: 8000,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [],
      },
      {
        id: ONION_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Onion Salad',
        pricePaise: 6000,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [],
      },
      {
        id: PHIRNI_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Phirni',
        pricePaise: 8000,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [],
      },
      {
        id: DRINK_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Masala Cold Drinks',
        pricePaise: 10000,
        isAvailable: true,
        isArchived: false,
        categoryIsActive: true,
        customizations: [],
      },
    ]);

    persistOrderAtomicallyMock.mockImplementationOnce(async (payload) => ({
      idempotentReplay: false,
      order: {
        id: ORDER_ID,
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        orderNumber: 'RB-20261210-BIRYANI',
        tableNumber: 'T1',
        tableLabel: 'Window Alcove 1',
        tableSessionId: SESSION_ID,
        orderType: 'DINE_IN',
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        subtotalPaise: payload.subtotalPaise,
        taxPaise: payload.taxPaise,
        serviceChargePaise: payload.serviceChargePaise,
        tipPaise: payload.tipPaise,
        totalPaise: payload.totalPaise,
        specialInstructions: payload.specialInstructions,
        confirmedAt: null,
        preparingAt: null,
        readyAt: null,
        servedAt: null,
        completedAt: null,
        cancelledAt: null,
        createdAt: '2026-12-10T10:05:00.000Z',
        updatedAt: '2026-12-10T10:05:00.000Z',
        items: payload.items.map((item: Record<string, unknown>, idx: number) => ({
          id: `item-${idx}`,
          ...item,
        })),
      },
    }));

    // 25000 + 20000 (extra mutton) + 8000 (raita) + 6000 (salted onion) + 8000 (phirni) + 10000 (drink) = 77000
    // 5% tax = 3850, 5% service = 3850 => Total = 84700
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'idem-biryani-combo-001')
      .send({
        restaurantSlug: 'royal-bistro',
        tableToken: 'valid-qr-token-1234',
        items: [
          {
            menuItemId: BIRYANI_ID,
            quantity: 1,
            selectedCustomizations: [
              { groupName: 'Spice & Dum Finish', optionIds: ['spicy-masala'] },
              { groupName: 'Biryani Protein & Dum Aloo Add-Ons', optionIds: ['extra-mutton'] },
            ],
          },
          { menuItemId: RAITA_ID, quantity: 1 },
          { menuItemId: ONION_ID, quantity: 1 },
          { menuItemId: PHIRNI_ID, quantity: 1 },
          { menuItemId: DRINK_ID, quantity: 1 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.order.subtotalPaise).toBe(77000);
    expect(res.body.data.order.taxPaise).toBe(3850);
    expect(res.body.data.order.serviceChargePaise).toBe(3850);
    expect(res.body.data.order.totalPaise).toBe(84700);
    expect(res.body.data.order.items).toHaveLength(5);
  });
});

