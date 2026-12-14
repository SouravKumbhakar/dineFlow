import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  findByMembershipAndRestaurantMock,
  updateMembershipScopedMock,
  listByRestaurantMock,
  assignStaffMemberMock,
  updateByIdMock,
  createWithOwnerMock,
  findPublicBySlugMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  findByMembershipAndRestaurantMock: vi.fn(),
  updateMembershipScopedMock: vi.fn(),
  listByRestaurantMock: vi.fn(),
  assignStaffMemberMock: vi.fn(),
  updateByIdMock: vi.fn(),
  createWithOwnerMock: vi.fn(),
  findPublicBySlugMock: vi.fn(),
}));

vi.mock('../../../../../../src/lib/firebase-admin.ts', () => ({
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
  },
}));

vi.mock('../auth.repository.ts', () => ({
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

vi.mock('../../staff/staff.repository.ts', () => ({
  StaffRepository: class {
    listByRestaurant = listByRestaurantMock;
    assignStaffMember = assignStaffMemberMock;
    findByMembershipIdAndRestaurant = findByMembershipAndRestaurantMock;
    updateMembershipScoped = updateMembershipScopedMock;
  },
}));

vi.mock('../../restaurants/restaurants.repository.ts', () => ({
  RestaurantsRepository: class {
    findPublicBySlug = findPublicBySlugMock;
    findAll = vi.fn().mockResolvedValue({ items: [], total: 0 });
    createWithOwner = createWithOwnerMock;
    updateById = updateByIdMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_A_ID = '11111111-1111-4111-8111-111111111111';
const RESTAURANT_B_ID = '22222222-2222-4222-8222-222222222222';

describe('Phase 2 Auth, RBAC & Tenant Isolation', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects invalid Bearer tokens with 401', async () => {
    verifyIdTokenMock.mockRejectedValueOnce(new Error('Invalid JWT'));

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer bad-token');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('blocks WAITER role from managing staff (403 FORBIDDEN)', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-waiter',
      email: 'waiter@royalbistro.in',
      name: 'Waiter One',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-waiter',
      uid: 'uid-waiter',
      email: 'waiter@royalbistro.in',
      displayName: 'Waiter One',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-waiter',
        restaurantId: RESTAURANT_A_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'WAITER',
        isActive: true,
      },
    ]);

    const res = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', 'Bearer valid-waiter-token');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('prevents ADMIN from assigning OWNER role (403 FORBIDDEN)', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-admin',
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
      displayName: 'Admin One',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-admin',
        restaurantId: RESTAURANT_A_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'ADMIN',
        isActive: true,
      },
    ]);

    const res = await request(app)
      .post('/api/v1/staff')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ email: 'newowner@royalbistro.in', role: 'OWNER' });

    expect(res.status).toBe(403);
    expect(assignStaffMemberMock).not.toHaveBeenCalled();
  });

  it('enforces strict tenant isolation when Restaurant A OWNER spoofs X-Restaurant-Id for Restaurant B', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-owner-a',
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
      displayName: 'Owner A',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-owner-a',
        restaurantId: RESTAURANT_A_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'OWNER',
        isActive: true,
      },
    ]);

    const res = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', 'Bearer valid-owner-a-token')
      .set('X-Restaurant-Id', RESTAURANT_B_ID);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('TENANT_ACCESS_DENIED');
    expect(listByRestaurantMock).not.toHaveBeenCalled();
  });

  it('scopes membership updates to authenticated tenant and blocks cross-tenant membership ID access', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-owner-a',
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
      displayName: 'Owner A',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-owner-a',
        restaurantId: RESTAURANT_A_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'OWNER',
        isActive: true,
      },
    ]);
    findByMembershipAndRestaurantMock.mockResolvedValueOnce(null);

    const res = await request(app)
      .patch('/api/v1/staff/99999999-9999-4999-8999-999999999999')
      .set('Authorization', 'Bearer valid-owner-a-token')
      .send({ role: 'MANAGER' });

    expect(res.status).toBe(404);
    expect(findByMembershipAndRestaurantMock).toHaveBeenCalledWith(
      '99999999-9999-4999-8999-999999999999',
      RESTAURANT_A_ID
    );
    expect(updateMembershipScopedMock).not.toHaveBeenCalled();
  });

  it('blocks non-super-admin OWNER from creating a new platform restaurant (403)', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-owner-a',
      uid: 'uid-owner-a',
      email: 'owner@royalbistro.in',
      displayName: 'Owner A',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', 'Bearer valid-owner-a-token')
      .send({
        name: 'Rogue Bistro',
        slug: 'rogue-bistro',
        ownerEmail: 'owner@rogue.in',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SUPER_ADMIN_REQUIRED');
    expect(createWithOwnerMock).not.toHaveBeenCalled();
  });

  it('allows SUPER_ADMIN to create a new restaurant and returns 201', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-super',
      email: 'super@dineflow.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-super',
      uid: 'uid-super',
      email: 'super@dineflow.in',
      displayName: 'Platform Admin',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: true,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([]);
    findPublicBySlugMock.mockResolvedValueOnce(null);
    createWithOwnerMock.mockResolvedValueOnce({
      id: RESTAURANT_B_ID,
      slug: 'saffron-house',
      name: 'Saffron House',
    });

    const res = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', 'Bearer valid-super-token')
      .send({
        name: 'Saffron House',
        slug: 'saffron-house',
        ownerEmail: 'owner@saffronhouse.in',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe('saffron-house');
  });
});
