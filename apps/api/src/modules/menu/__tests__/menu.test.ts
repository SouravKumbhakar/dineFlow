import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const {
  verifyIdTokenMock,
  upsertFirebaseUserMock,
  findActiveMembershipsMock,
  findRestaurantBySlugMock,
  listCategoriesMock,
  listPublicItemsMock,
  findCategoryInTenantMock,
  createItemMock,
  updateItemScopedMock,
  createMediaAssetMock,
  findMediaAssetByIdMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertFirebaseUserMock: vi.fn(),
  findActiveMembershipsMock: vi.fn(),
  findRestaurantBySlugMock: vi.fn(),
  listCategoriesMock: vi.fn(),
  listPublicItemsMock: vi.fn(),
  findCategoryInTenantMock: vi.fn(),
  createItemMock: vi.fn(),
  updateItemScopedMock: vi.fn(),
  createMediaAssetMock: vi.fn(),
  findMediaAssetByIdMock: vi.fn(),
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

vi.mock('../menu.repository.ts', () => ({
  MenuRepository: class {
    findRestaurantBySlug = findRestaurantBySlugMock;
    listCategories = listCategoriesMock;
    listPublicItems = listPublicItemsMock;
    findItemById = vi.fn();
    findCategoryInTenant = findCategoryInTenantMock;
    createCategory = vi.fn();
    updateCategoryScoped = vi.fn();
    deleteCategoryScoped = vi.fn();
    listAdminItems = vi.fn().mockResolvedValue([]);
    createItem = createItemMock;
    updateItemScoped = updateItemScopedMock;
    archiveItemScoped = vi.fn();
    createMediaAsset = createMediaAssetMock;
    findMediaAssetById = findMediaAssetByIdMock;
  },
}));

import { createApiApp } from '../../../app.ts';

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const CATEGORY_ID = '33333333-3333-4333-8333-333333333333';
const ITEM_ID = '44444444-4444-4444-8444-444444444444';

describe('Phase 3 Menu CRUD & Tenant Isolation', () => {
  const app = createApiApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/v1/menu/categories returns active categories for royal-bistro', async () => {
    findRestaurantBySlugMock.mockResolvedValueOnce({ id: RESTAURANT_ID, slug: 'royal-bistro' });
    listCategoriesMock.mockResolvedValueOnce([
      {
        id: CATEGORY_ID,
        restaurantId: RESTAURANT_ID,
        name: 'Biryani',
        slug: 'biryani',
        description: 'Dum biryani',
        sortOrder: 3,
        isActive: true,
      },
    ]);

    const res = await request(app).get('/api/v1/menu/categories');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe('biryani');
  });

  it('GET /api/v1/menu/items supports filtering and pagination metadata', async () => {
    findRestaurantBySlugMock.mockResolvedValueOnce({ id: RESTAURANT_ID, slug: 'royal-bistro' });
    listPublicItemsMock.mockResolvedValueOnce({
      items: [
        {
          id: ITEM_ID,
          restaurantId: RESTAURANT_ID,
          categoryId: CATEGORY_ID,
          categoryName: 'Biryani',
          categorySlug: 'biryani',
          name: 'Awadhi Dum Mutton Biryani',
          description: 'Saffron basmati',
          pricePaise: 62500,
          imageUrl: null,
          dietaryType: 'NON_VEG',
          isAvailable: true,
          isFeatured: true,
          isArchived: false,
          prepTimeMinutes: 25,
          customizations: [],
        },
      ],
      total: 1,
    });

    const res = await request(app).get('/api/v1/menu/items?category=biryani&featured=true');

    expect(res.status).toBe(200);
    expect(res.body.data[0].pricePaise).toBe(62500);
    expect(res.body.meta.total).toBe(1);
  });

  it('rejects menu item creation when category belongs to a different tenant', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-admin',
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
      displayName: 'Admin',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-admin',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'ADMIN',
        isActive: true,
      },
    ]);
    findCategoryInTenantMock.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        categoryId: CATEGORY_ID,
        name: 'Smoked Galouti Kebab',
        pricePaise: 48500,
        dietaryType: 'NON_VEG',
      });

    expect(res.status).toBe(404);
    expect(createItemMock).not.toHaveBeenCalled();
  });

  it('allows ADMIN to create menu items for verified tenant category', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-admin',
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
      displayName: 'Admin',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-admin',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'ADMIN',
        isActive: true,
      },
    ]);
    findCategoryInTenantMock.mockResolvedValueOnce({
      id: CATEGORY_ID,
      restaurantId: RESTAURANT_ID,
      name: 'Starters',
      slug: 'starters',
      description: null,
      sortOrder: 1,
      isActive: true,
    });
    createItemMock.mockResolvedValueOnce({
      id: ITEM_ID,
      restaurantId: RESTAURANT_ID,
      categoryId: CATEGORY_ID,
      categoryName: 'Starters',
      categorySlug: 'starters',
      name: 'Smoked Galouti Kebab',
      description: 'Melt in mouth',
      pricePaise: 48500,
      imageUrl: null,
      dietaryType: 'NON_VEG',
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      prepTimeMinutes: 16,
      customizations: [],
    });

    const res = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        categoryId: CATEGORY_ID,
        name: 'Smoked Galouti Kebab',
        description: 'Melt in mouth',
        pricePaise: 48500,
        dietaryType: 'NON_VEG',
        isFeatured: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Smoked Galouti Kebab');
  });

  it('forbids KITCHEN role from updating menu items', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-kitchen',
      email: 'chef@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-kitchen',
      uid: 'uid-kitchen',
      email: 'chef@royalbistro.in',
      displayName: 'Chef',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-kitchen',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'KITCHEN',
        isActive: true,
      },
    ]);

    const res = await request(app)
      .patch(`/api/v1/menu/items/${ITEM_ID}`)
      .set('Authorization', 'Bearer valid-kitchen-token')
      .send({ isAvailable: false });

    expect(res.status).toBe(403);
    expect(updateItemScopedMock).not.toHaveBeenCalled();
  });

  it('persists uploaded dish image to database media storage and serves it publicly', async () => {
    const mediaId = '55555555-5555-4555-8555-555555555555';
    const sampleBase64 = Buffer.from('fake-jpeg-binary').toString('base64');
    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
    });
    upsertFirebaseUserMock.mockResolvedValueOnce({
      id: 'user-admin',
      uid: 'uid-admin',
      email: 'admin@royalbistro.in',
      displayName: 'Admin',
      phone: null,
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      isActive: true,
    });
    findActiveMembershipsMock.mockResolvedValueOnce([
      {
        membershipId: 'mem-admin',
        restaurantId: RESTAURANT_ID,
        restaurantSlug: 'royal-bistro',
        restaurantName: 'Royal Bistro',
        role: 'ADMIN',
        isActive: true,
      },
    ]);
    createMediaAssetMock.mockResolvedValueOnce({
      id: mediaId,
      mimeType: 'image/jpeg',
      sizeBytes: 16,
    });

    const uploadRes = await request(app)
      .post('/api/v1/menu/upload-local')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        filename: 'paneer-tikka.jpg',
        data: `data:image/jpeg;base64,${sampleBase64}`,
      });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.url).toBe(`/api/v1/menu/media/${mediaId}`);

    findMediaAssetByIdMock.mockResolvedValueOnce({
      id: mediaId,
      filename: 'paneer-tikka.jpg',
      mimeType: 'image/jpeg',
      dataBase64: sampleBase64,
      sizeBytes: 16,
    });

    const getRes = await request(app).get(`/api/v1/menu/media/${mediaId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers['content-type']).toContain('image/jpeg');
    expect(getRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('blocks private/localhost URLs in external image proxy (SSRF protection)', async () => {
    const res = await request(app).get(
      '/api/v1/menu/image-proxy?url=http%3A%2F%2F127.0.0.1%3A3000%2Fsecret.png'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BLOCKED_IMAGE_HOST');
  });
});
