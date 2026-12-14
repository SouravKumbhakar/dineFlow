import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  getTenantAnalyticsMock,
  listAdminTablesMock,
  findByTableNumberMock,
  createAdminTableMock,
  updateAdminTableMock,
  listStaffMock,
  assignStaffMemberMock,
  findStaffMembershipMock,
  countActiveOwnersMock,
  updateStaffMembershipMock,
  findRestaurantByIdMock,
  updateRestaurantByIdMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  getTenantAnalyticsMock: vi.fn(),
  listAdminTablesMock: vi.fn(),
  findByTableNumberMock: vi.fn(),
  createAdminTableMock: vi.fn(),
  updateAdminTableMock: vi.fn(),
  listStaffMock: vi.fn(),
  assignStaffMemberMock: vi.fn(),
  findStaffMembershipMock: vi.fn(),
  countActiveOwnersMock: vi.fn(),
  updateStaffMembershipMock: vi.fn(),
  findRestaurantByIdMock: vi.fn(),
  updateRestaurantByIdMock: vi.fn(),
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

vi.mock('../analytics.repository.ts', () => ({
  AnalyticsRepository: class {
    getTenantAnalytics = getTenantAnalyticsMock;
  },
}));

vi.mock('../../tables/tables.repository.ts', () => ({
  TablesRepository: class {
    listAdminTables = listAdminTablesMock;
    findByTableNumber = findByTableNumberMock;
    createAdminTable = createAdminTableMock;
    updateAdminTable = updateAdminTableMock;
    rotateTableQrToken = vi.fn();
    findActiveRestaurantBySlug = vi.fn();
    findActiveTableByQrToken = vi.fn();
    findOrCreateActiveSession = vi.fn();
    listOrdersForSession = vi.fn();
    findSessionRoomByToken = vi.fn();
  },
}));

vi.mock('../../staff/staff.repository.ts', () => ({
  StaffRepository: class {
    listByRestaurant = listStaffMock;
    assignStaffMember = assignStaffMemberMock;
    findByMembershipIdAndRestaurant = findStaffMembershipMock;
    countActiveOwners = countActiveOwnersMock;
    updateMembershipScoped = updateStaffMembershipMock;
  },
}));

vi.mock('../../restaurants/restaurants.repository.ts', () => ({
  RestaurantsRepository: class {
    findById = findRestaurantByIdMock;
    updateById = updateRestaurantByIdMock;
    findPublicBySlug = vi.fn();
    findAll = vi.fn();
    createWithOwner = vi.fn();
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const OWNER_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MANAGER_USER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const WAITER_USER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const TABLE_ID = '22222222-2222-4222-8222-222222222222';
const MEMBERSHIP_ID = '33333333-3333-4333-8333-333333333333';

function mockAuthenticatedRole(
  userId: string,
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'WAITER'
) {
  verifyIdTokenMock.mockResolvedValue({
    uid: `firebase-${userId}`,
    email: `${role.toLowerCase()}@royalbistro.com`,
    name: `${role} User`,
  });
  upsertFirebaseUserMock.mockResolvedValue({
    id: userId,
    uid: `firebase-${userId}`,
    email: `${role.toLowerCase()}@royalbistro.com`,
    displayName: `${role} User`,
    avatarUrl: null,
    isPlatformSuperAdmin: false,
    isActive: true,
  });
  findActiveMembershipsMock.mockResolvedValue([
    {
      membershipId: '99999999-9999-4999-8999-999999999999',
      restaurantId: RESTAURANT_ID,
      restaurantSlug: 'royal-bistro',
      restaurantName: 'Royal Bistro',
      role,
      isActive: true,
    },
  ]);
}

describe('Phase 7 Admin Analytics, Table QR CRUD, Staff RBAC & Settings API', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/v1/admin/analytics', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/admin/analytics');
      expect(res.status).toBe(401);
    });

    it('rejects WAITER role with 403', async () => {
      mockAuthenticatedRole(WAITER_USER_ID, 'WAITER');
      const res = await request(app)
        .get('/api/v1/admin/analytics')
        .set('Authorization', 'Bearer token');
      expect(res.status).toBe(403);
    });

    it('returns tenant-scoped analytics for MANAGER and forwards validated days param', async () => {
      mockAuthenticatedRole(MANAGER_USER_ID, 'MANAGER');
      getTenantAnalyticsMock.mockResolvedValue({
        overview: {
          todaySalesPaise: 250000,
          todayOrdersCount: 4,
          totalRevenuePaise: 1200000,
          totalOrdersCount: 18,
          activeTablesCount: 3,
          pendingOrdersCount: 2,
          averageOrderValuePaise: 66667,
          totalTipsPaise: 45000,
          cancelledOrdersCount: 1,
          cancelledRevenuePaise: 50000,
          paidRevenuePaise: 1150000,
          refundedPaise: 0,
        },
        dailySales: [],
        weeklySales: [],
        monthlySales: [],
        bestSellingDishes: [],
        peakOrderingHours: [],
        recentCancelledOrders: [],
      });

      const res = await request(app)
        .get('/api/v1/admin/analytics?days=30')
        .set('Authorization', 'Bearer token');

      expect(res.status).toBe(200);
      expect(res.body.data.overview.todaySalesPaise).toBe(250000);
      expect(getTenantAnalyticsMock).toHaveBeenCalledWith(RESTAURANT_ID, 30);
    });

    it('rejects out-of-range days query values with 400', async () => {
      mockAuthenticatedRole(OWNER_USER_ID, 'OWNER');
      const res = await request(app)
        .get('/api/v1/admin/analytics?days=2')
        .set('Authorization', 'Bearer token');
      expect(res.status).toBe(400);
    });
  });

  describe('Dining Table Admin CRUD', () => {
    it('blocks duplicate table numbers with 409 conflict', async () => {
      mockAuthenticatedRole(ADMIN_USER_ID, 'ADMIN');
      findByTableNumberMock.mockResolvedValue({
        id: TABLE_ID,
        restaurantId: RESTAURANT_ID,
        tableNumber: '11',
      });

      const res = await request(app)
        .post('/api/v1/tables/admin')
        .set('Authorization', 'Bearer token')
        .send({ tableNumber: '11', label: 'Garden Lounge', capacity: 4 });

      expect(res.status).toBe(409);
      expect(createAdminTableMock).not.toHaveBeenCalled();
    });

    it('creates a new dining table with QR token for MANAGER/ADMIN', async () => {
      mockAuthenticatedRole(MANAGER_USER_ID, 'MANAGER');
      findByTableNumberMock.mockResolvedValue(null);
      createAdminTableMock.mockResolvedValue({
        id: TABLE_ID,
        restaurantId: RESTAURANT_ID,
        tableNumber: '11',
        label: 'Garden Lounge',
        capacity: 6,
        qrToken: 'qr_random_token_123456',
        tokenRevokedAt: null,
        isActive: true,
      });

      const res = await request(app)
        .post('/api/v1/tables/admin')
        .set('Authorization', 'Bearer token')
        .send({ tableNumber: '11', label: 'Garden Lounge', capacity: 6 });

      expect(res.status).toBe(201);
      expect(res.body.data.qrToken).toBe('qr_random_token_123456');
      expect(createAdminTableMock).toHaveBeenCalledWith(RESTAURANT_ID, {
        tableNumber: '11',
        label: 'Garden Lounge',
        capacity: 6,
        isActive: true,
      });
    });

    it('rejects non-UUID table IDs on PATCH /api/v1/tables/:id', async () => {
      mockAuthenticatedRole(ADMIN_USER_ID, 'ADMIN');
      const res = await request(app)
        .patch('/api/v1/tables/not-a-uuid')
        .set('Authorization', 'Bearer token')
        .send({ capacity: 8 });
      expect(res.status).toBe(400);
    });
  });

  describe('Staff RBAC Escalation & Last-Owner Guards', () => {
    it('prevents ADMIN from assigning OWNER role', async () => {
      mockAuthenticatedRole(ADMIN_USER_ID, 'ADMIN');
      const res = await request(app)
        .post('/api/v1/staff')
        .set('Authorization', 'Bearer token')
        .send({ email: 'new@royalbistro.com', role: 'OWNER' });

      expect(res.status).toBe(403);
      expect(assignStaffMemberMock).not.toHaveBeenCalled();
    });

    it('prevents demoting or deactivating the last active OWNER', async () => {
      mockAuthenticatedRole(OWNER_USER_ID, 'OWNER');
      findStaffMembershipMock.mockResolvedValue({
        id: MEMBERSHIP_ID,
        restaurantId: RESTAURANT_ID,
        userId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        role: 'OWNER',
        isActive: true,
      });
      countActiveOwnersMock.mockResolvedValue(1);

      const res = await request(app)
        .patch(`/api/v1/staff/${MEMBERSHIP_ID}`)
        .set('Authorization', 'Bearer token')
        .send({ role: 'MANAGER' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('LAST_OWNER_REQUIRED');
      expect(updateStaffMembershipMock).not.toHaveBeenCalled();
    });
  });

  describe('Restaurant Settings Endpoints', () => {
    it('allows MANAGER to read GET /api/v1/restaurants/current', async () => {
      mockAuthenticatedRole(MANAGER_USER_ID, 'MANAGER');
      findRestaurantByIdMock.mockResolvedValue({
        id: RESTAURANT_ID,
        slug: 'royal-bistro',
        name: 'Royal Bistro',
        taxRateBps: 500,
        serviceChargeBps: 500,
        currency: 'INR',
        isActive: true,
      });

      const res = await request(app)
        .get('/api/v1/restaurants/current')
        .set('Authorization', 'Bearer token');

      expect(res.status).toBe(200);
      expect(res.body.data.slug).toBe('royal-bistro');
    });

    it('blocks MANAGER from modifying PATCH /api/v1/restaurants/current', async () => {
      mockAuthenticatedRole(MANAGER_USER_ID, 'MANAGER');
      const res = await request(app)
        .patch('/api/v1/restaurants/current')
        .set('Authorization', 'Bearer token')
        .send({ taxRateBps: 1000 });

      expect(res.status).toBe(403);
      expect(updateRestaurantByIdMock).not.toHaveBeenCalled();
    });

    it('allows OWNER to update restaurant settings', async () => {
      mockAuthenticatedRole(OWNER_USER_ID, 'OWNER');
      updateRestaurantByIdMock.mockResolvedValue({
        id: RESTAURANT_ID,
        slug: 'royal-bistro',
        name: 'Royal Bistro',
        taxRateBps: 500,
        serviceChargeBps: 750,
      });

      const res = await request(app)
        .patch('/api/v1/restaurants/current')
        .set('Authorization', 'Bearer token')
        .send({ serviceChargeBps: 750 });

      expect(res.status).toBe(200);
      expect(updateRestaurantByIdMock).toHaveBeenCalledWith(RESTAURANT_ID, {
        serviceChargeBps: 750,
      });
    });
  });
});
