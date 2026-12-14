import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  findActiveRestaurantBySlugMock,
  findActiveTableByQrTokenMock,
  findOrCreateActiveSessionMock,
  confirmTableBookingSessionMock,
  listOrdersForSessionMock,
  listAdminTablesMock,
  rotateTableQrTokenMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  findActiveRestaurantBySlugMock: vi.fn(),
  findActiveTableByQrTokenMock: vi.fn(),
  findOrCreateActiveSessionMock: vi.fn(),
  confirmTableBookingSessionMock: vi.fn(),
  listOrdersForSessionMock: vi.fn(),
  listAdminTablesMock: vi.fn(),
  rotateTableQrTokenMock: vi.fn(),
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

vi.mock('../tables.repository.ts', () => ({
  TablesRepository: class {
    findActiveRestaurantBySlug = findActiveRestaurantBySlugMock;
    findActiveTableByQrToken = findActiveTableByQrTokenMock;
    findOrCreateActiveSession = findOrCreateActiveSessionMock;
    confirmTableBookingSession = confirmTableBookingSessionMock;
    listOrdersForSession = listOrdersForSessionMock;
    findSessionRoomByToken = vi.fn();
    listAdminTables = listAdminTablesMock;
    rotateTableQrToken = rotateTableQrTokenMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const TABLE_ID = '22222222-2222-4222-8222-222222222222';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';

describe('Phase 4 QR Table Resolution & Admin Table Tokens', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resolves a valid QR table token into restaurant, table summary, and active session', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce({
      id: RESTAURANT_ID,
      slug: 'royal-bistro',
      name: 'Royal Bistro',
      tagline: 'Heritage Flavors',
      currency: 'INR',
      taxRateBps: 500,
      serviceChargeBps: 500,
    });
    findActiveTableByQrTokenMock.mockResolvedValueOnce({
      id: TABLE_ID,
      restaurantId: RESTAURANT_ID,
      tableNumber: 'T1',
      label: 'Window Alcove 1',
      capacity: 2,
      qrToken: 'valid-qr-token-1234',
      tokenRevokedAt: null,
      isActive: true,
    });
    findOrCreateActiveSessionMock.mockResolvedValueOnce({
      id: SESSION_ID,
      sessionToken: 'session-tok-abc12345',
      status: 'ACTIVE',
      guestCount: 2,
      startedAt: '2026-12-02T10:00:00.000Z',
      closedAt: null,
    });
    listOrdersForSessionMock.mockResolvedValueOnce([]);

    const res = await request(app).get('/api/v1/tables/qr/royal-bistro/valid-qr-token-1234');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.table.tableNumber).toBe('T1');
    expect(res.body.data.table.id).toBeUndefined();
    expect(res.body.data.session.sessionToken).toBe('session-tok-abc12345');
  });

  it('rejects unknown or revoked QR table tokens cleanly with 404', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce({
      id: RESTAURANT_ID,
      slug: 'royal-bistro',
      name: 'Royal Bistro',
      tagline: null,
      currency: 'INR',
      taxRateBps: 500,
      serviceChargeBps: 500,
    });
    findActiveTableByQrTokenMock.mockResolvedValueOnce(null);
    listAdminTablesMock.mockResolvedValueOnce([]);

    const res = await request(app).get('/api/v1/tables/qr/royal-bistro/revoked-token-xyz');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('INVALID_TABLE_TOKEN');
    expect(findOrCreateActiveSessionMock).not.toHaveBeenCalled();
  });

  it('forbids WAITER from accessing admin table QR tokens', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-waiter',
      email: 'waiter@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-waiter',
      uid: 'uid-waiter',
      email: 'waiter@royalbistro.in',
      displayName: 'Waiter',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-waiter',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'WAITER',
        isActive: true,
      },
    ]);

    const res = await request(app)
      .get('/api/v1/tables/admin')
      .set('Authorization', 'Bearer waiter-token');

    expect(res.status).toBe(403);
    expect(listAdminTablesMock).not.toHaveBeenCalled();
  });

  it('allows MANAGER to rotate a table QR token', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-manager',
      email: 'manager@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-manager',
      uid: 'uid-manager',
      email: 'manager@royalbistro.in',
      displayName: 'Manager',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-manager',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'MANAGER',
        isActive: true,
      },
    ]);
    rotateTableQrTokenMock.mockResolvedValueOnce({
      id: TABLE_ID,
      restaurantId: RESTAURANT_ID,
      tableNumber: 'T1',
      label: 'Window Alcove 1',
      capacity: 2,
      qrToken: 'rotated-fresh-token-999',
      tokenRevokedAt: null,
      isActive: true,
    });

    const res = await request(app)
      .post(`/api/v1/tables/${TABLE_ID}/rotate-token`)
      .set('Authorization', 'Bearer manager-token');

    expect(res.status).toBe(200);
    expect(res.body.data.qrToken).toBe('rotated-fresh-token-999');
  });

  it('confirms customer table booking with guest count and returns updated session', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce({
      id: RESTAURANT_ID,
      slug: 'royal-bistro',
      name: 'Royal Bistro',
      tagline: 'Heritage Flavors',
      currency: 'INR',
      taxRateBps: 500,
      serviceChargeBps: 500,
    });
    findActiveTableByQrTokenMock.mockResolvedValueOnce({
      id: TABLE_ID,
      restaurantId: RESTAURANT_ID,
      tableNumber: 'T2',
      label: 'Courtyard 2',
      capacity: 4,
      qrToken: 'valid-qr-token-1234',
      tokenRevokedAt: null,
      isActive: true,
    });
    confirmTableBookingSessionMock.mockResolvedValueOnce({
      id: SESSION_ID,
      sessionToken: 'session-tok-confirmed',
      status: 'ACTIVE',
      guestCount: 3,
      startedAt: '2026-12-10T10:00:00.000Z',
      closedAt: null,
    });
    listOrdersForSessionMock.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/api/v1/tables/qr/royal-bistro/valid-qr-token-1234/confirm')
      .send({ guestCount: 3, guestName: 'Aarav' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.session.guestCount).toBe(3);
    expect(res.body.data.table.tableNumber).toBe('T2');
  });

  it('rejects table booking confirmation when guestCount exceeds table capacity', async () => {
    findActiveRestaurantBySlugMock.mockResolvedValueOnce({
      id: RESTAURANT_ID,
      slug: 'royal-bistro',
      name: 'Royal Bistro',
      tagline: null,
      currency: 'INR',
      taxRateBps: 500,
      serviceChargeBps: 500,
    });
    findActiveTableByQrTokenMock.mockResolvedValueOnce({
      id: TABLE_ID,
      restaurantId: RESTAURANT_ID,
      tableNumber: 'T1',
      label: 'Alcove 1',
      capacity: 2,
      qrToken: 'valid-qr-token-1234',
      tokenRevokedAt: null,
      isActive: true,
    });

    const res = await request(app)
      .post('/api/v1/tables/qr/royal-bistro/valid-qr-token-1234/confirm')
      .send({ guestCount: 5 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CAPACITY_EXCEEDED');
    expect(confirmTableBookingSessionMock).not.toHaveBeenCalled();
  });
});
