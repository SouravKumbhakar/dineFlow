import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  listTenantOrdersMock,
  findOrderInTenantMock,
  updateOrderStatusScopedMock,
  findOperationalMemberInTenantMock,
  assignOrderStaffAtomicallyMock,
  listOperationalStaffMock,
  listActiveTableSessionsMock,
  closeTableSessionScopedMock,
  markMenuItemUnavailableScopedMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  listTenantOrdersMock: vi.fn(),
  findOrderInTenantMock: vi.fn(),
  updateOrderStatusScopedMock: vi.fn(),
  findOperationalMemberInTenantMock: vi.fn(),
  assignOrderStaffAtomicallyMock: vi.fn(),
  listOperationalStaffMock: vi.fn(),
  listActiveTableSessionsMock: vi.fn(),
  closeTableSessionScopedMock: vi.fn(),
  markMenuItemUnavailableScopedMock: vi.fn(),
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

vi.mock('../operations.repository.ts', () => ({
  OperationsRepository: class {
    listTenantOrders = listTenantOrdersMock;
    findOrderInTenant = findOrderInTenantMock;
    updateOrderStatusScoped = updateOrderStatusScopedMock;
    findOperationalMemberInTenant = findOperationalMemberInTenantMock;
    assignOrderStaffAtomically = assignOrderStaffAtomicallyMock;
    listOperationalStaff = listOperationalStaffMock;
    listActiveTableSessions = listActiveTableSessionsMock;
    closeTableSessionScoped = closeTableSessionScopedMock;
    markMenuItemUnavailableScoped = markMenuItemUnavailableScopedMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const MANAGER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const KITCHEN_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const WAITER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTHER_WAITER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const MENU_ITEM_ID = '55555555-5555-4555-8555-555555555555';

function mockActor(
  userId: string,
  role: 'MANAGER' | 'KITCHEN' | 'WAITER' | 'OWNER' | 'ADMIN' | 'DELIVERY',
  restaurantId = RESTAURANT_ID
) {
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
      restaurantId,
      restaurantSlug: 'royal-bistro',
      restaurantName: 'Royal Bistro',
      role,
      isActive: true,
    },
  ]);
}

function makeOrder(
  overrides: Partial<{
    status: string;
    assignments: Array<{
      id: string;
      staffUserId: string;
      staffName: string | null;
      staffEmail: string;
      assignmentRole: 'WAITER' | 'DELIVERY';
      status: 'ACTIVE' | 'REASSIGNED' | 'COMPLETED';
      notes: string | null;
      assignedAt: string;
      completedAt: string | null;
    }>;
  }> = {}
) {
  return {
    id: ORDER_ID,
    restaurantId: RESTAURANT_ID,
    restaurantSlug: 'royal-bistro',
    restaurantName: 'Royal Bistro',
    orderNumber: 'RB-20261202-OPS1',
    tableNumber: 'T2',
    tableLabel: 'Courtyard Two',
    tableSessionId: SESSION_ID,
    orderType: 'DINE_IN',
    status: overrides.status ?? 'PENDING',
    paymentStatus: 'UNPAID',
    subtotalPaise: 48500,
    taxPaise: 2425,
    serviceChargePaise: 2425,
    tipPaise: 0,
    totalPaise: 53350,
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
    assignments: overrides.assignments ?? [],
    elapsedMinutes: 4,
    isDelayed: false,
  };
}

describe('Phase 5 Operations: Manager, Kitchen & Waiter Workflows', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('scopes GET /api/v1/operations/orders strictly by waiter assignment for WAITER role', async () => {
    mockActor(WAITER_ID, 'WAITER');
    listTenantOrdersMock.mockResolvedValueOnce([makeOrder({ status: 'ASSIGNED' })]);

    const waiterRes = await request(app)
      .get('/api/v1/operations/orders?scope=active')
      .set('Authorization', 'Bearer waiter-token');

    expect(waiterRes.status).toBe(200);
    expect(listTenantOrdersMock).toHaveBeenCalledWith(RESTAURANT_ID, {
      scope: 'active',
      assignedToUserId: WAITER_ID,
    });

    mockActor(MANAGER_ID, 'MANAGER');
    listTenantOrdersMock.mockResolvedValueOnce([makeOrder({ status: 'PENDING' })]);

    const managerRes = await request(app)
      .get('/api/v1/operations/orders?scope=active')
      .set('Authorization', 'Bearer manager-token');

    expect(managerRes.status).toBe(200);
    expect(listTenantOrdersMock).toHaveBeenLastCalledWith(RESTAURANT_ID, {
      scope: 'active',
    });
  });

  it('allows MANAGER to confirm PENDING order and blocks invalid state transitions or unauthorized roles', async () => {
    // 1. MANAGER confirms PENDING -> CONFIRMED
    mockActor(MANAGER_ID, 'MANAGER');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'PENDING' }));
    updateOrderStatusScopedMock.mockResolvedValueOnce(makeOrder({ status: 'CONFIRMED' }));

    const okRes = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer manager-token')
      .send({ status: 'CONFIRMED' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.status).toBe('CONFIRMED');

    // 2. Invalid jump PENDING -> READY -> 400 INVALID_ORDER_TRANSITION
    mockActor(KITCHEN_ID, 'KITCHEN');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'PENDING' }));

    const badJump = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer kitchen-token')
      .send({ status: 'READY' });

    expect(badJump.status).toBe(400);
    expect(badJump.body.error.code).toBe('INVALID_ORDER_TRANSITION');

    // 3. WAITER cannot confirm PENDING order -> 403 FORBIDDEN
    mockActor(WAITER_ID, 'WAITER');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'PENDING' }));

    const waiterConfirm = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer waiter-token')
      .send({ status: 'CONFIRMED' });

    expect(waiterConfirm.status).toBe(403);
    expect(waiterConfirm.body.error.code).toBe('FORBIDDEN');

    // 4. KITCHEN cannot mark order SERVED -> 403 FORBIDDEN
    mockActor(KITCHEN_ID, 'KITCHEN');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'READY' }));

    const kitchenServe = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer kitchen-token')
      .send({ status: 'SERVED' });

    expect(kitchenServe.status).toBe(403);
    expect(kitchenServe.body.error.code).toBe('FORBIDDEN');
  });

  it('prevents a WAITER from serving an unassigned order and allows their assigned order', async () => {
    // Assigned to OTHER_WAITER_ID -> WAITER_ID gets 403 ORDER_NOT_ASSIGNED
    mockActor(WAITER_ID, 'WAITER');
    findOrderInTenantMock.mockResolvedValueOnce(
      makeOrder({
        status: 'ASSIGNED',
        assignments: [
          {
            id: 'assign-1',
            staffUserId: OTHER_WAITER_ID,
            staffName: 'Other Waiter',
            staffEmail: 'other@royalbistro.in',
            assignmentRole: 'WAITER',
            status: 'ACTIVE',
            notes: null,
            assignedAt: '2026-12-02T10:10:00.000Z',
            completedAt: null,
          },
        ],
      })
    );

    const blocked = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer waiter-token')
      .send({ status: 'SERVED' });

    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('ORDER_NOT_ASSIGNED');

    // Assigned to WAITER_ID -> 200 SERVED
    mockActor(WAITER_ID, 'WAITER');
    findOrderInTenantMock.mockResolvedValueOnce(
      makeOrder({
        status: 'ASSIGNED',
        assignments: [
          {
            id: 'assign-2',
            staffUserId: WAITER_ID,
            staffName: 'Primary Waiter',
            staffEmail: 'waiter@royalbistro.in',
            assignmentRole: 'WAITER',
            status: 'ACTIVE',
            notes: null,
            assignedAt: '2026-12-02T10:10:00.000Z',
            completedAt: null,
          },
        ],
      })
    );
    updateOrderStatusScopedMock.mockResolvedValueOnce(makeOrder({ status: 'SERVED' }));

    const allowed = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer waiter-token')
      .send({ status: 'SERVED' });

    expect(allowed.status).toBe(200);
    expect(allowed.body.data.status).toBe('SERVED');
  });

  it('allows MANAGER to assign tenant staff and blocks cross-tenant staff or KITCHEN assignments', async () => {
    // 1. KITCHEN forbidden from assigning staff -> 403
    mockActor(KITCHEN_ID, 'KITCHEN');
    const forbiddenAssign = await request(app)
      .post(`/api/v1/operations/orders/${ORDER_ID}/assign`)
      .set('Authorization', 'Bearer kitchen-token')
      .send({ staffUserId: WAITER_ID, assignmentRole: 'WAITER' });

    expect(forbiddenAssign.status).toBe(403);

    // 2. Non-existent / cross-tenant staff -> 404 STAFF_NOT_FOUND
    mockActor(MANAGER_ID, 'MANAGER');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'READY' }));
    findOperationalMemberInTenantMock.mockResolvedValueOnce(null);

    const missingStaff = await request(app)
      .post(`/api/v1/operations/orders/${ORDER_ID}/assign`)
      .set('Authorization', 'Bearer manager-token')
      .send({ staffUserId: WAITER_ID, assignmentRole: 'WAITER' });

    expect(missingStaff.status).toBe(404);
    expect(missingStaff.body.error.code).toBe('STAFF_NOT_FOUND');

    // 3. Valid assignment -> 200 and advances READY -> ASSIGNED
    mockActor(MANAGER_ID, 'MANAGER');
    findOrderInTenantMock.mockResolvedValueOnce(makeOrder({ status: 'READY' }));
    findOperationalMemberInTenantMock.mockResolvedValueOnce({
      userId: WAITER_ID,
      displayName: 'Arjun Waiter',
      email: 'arjun@royalbistro.in',
      role: 'WAITER',
    });
    assignOrderStaffAtomicallyMock.mockResolvedValueOnce(makeOrder({ status: 'ASSIGNED' }));

    const okAssign = await request(app)
      .post(`/api/v1/operations/orders/${ORDER_ID}/assign`)
      .set('Authorization', 'Bearer manager-token')
      .send({ staffUserId: WAITER_ID, assignmentRole: 'WAITER' });

    expect(okAssign.status).toBe(200);
    expect(okAssign.body.data.status).toBe('ASSIGNED');
    expect(assignOrderStaffAtomicallyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        restaurantId: RESTAURANT_ID,
        orderId: ORDER_ID,
        staffUserId: WAITER_ID,
        advanceToAssigned: true,
      })
    );
  });

  it('supports manager session closing and staff unavailable-item reporting with tenant scoping', async () => {
    // 1. Manager closes active table session
    mockActor(MANAGER_ID, 'MANAGER');
    closeTableSessionScopedMock.mockResolvedValueOnce({
      id: SESSION_ID,
      tableId: '22222222-2222-4222-8222-222222222222',
    });

    const closeRes = await request(app)
      .post(`/api/v1/operations/sessions/${SESSION_ID}/close`)
      .set('Authorization', 'Bearer manager-token');

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.status).toBe('CLOSED');

    // 2. Waiter reports dish unavailable -> 200
    mockActor(WAITER_ID, 'WAITER');
    markMenuItemUnavailableScopedMock.mockResolvedValueOnce({
      id: MENU_ITEM_ID,
      name: 'Smoked Galouti Kebab',
      isAvailable: false,
    });

    const unavailableRes = await request(app)
      .post('/api/v1/operations/menu-items/unavailable')
      .set('Authorization', 'Bearer waiter-token')
      .send({ menuItemId: MENU_ITEM_ID, reason: 'Kitchen sold out' });

    expect(unavailableRes.status).toBe(200);
    expect(unavailableRes.body.data.isAvailable).toBe(false);
  });

  it('returns 404 when a manager attempts to mutate an order from another restaurant', async () => {
    mockActor(MANAGER_ID, 'MANAGER', RESTAURANT_ID);
    findOrderInTenantMock.mockResolvedValueOnce(null);

    const res = await request(app)
      .patch(`/api/v1/operations/orders/${ORDER_ID}/status`)
      .set('Authorization', 'Bearer manager-token')
      .send({ status: 'CONFIRMED' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ORDER_NOT_FOUND');
  });
});
