import { createHash } from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  CloudinarySignatureDto,
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuItemsQueryInput,
  PaginationMeta,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from '../../../../../packages/shared/src/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { MenuRepository } from './menu.repository.ts';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_MEDIA_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_PROXY_IMAGE_BYTES = 5 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd')
    ) {
      return true;
    }
  }
  return false;
}

function inferMimeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function toKebabSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || 'category';
}

export class MenuService {
  private readonly repository: MenuRepository;
  private readonly auditService: AuditService;

  constructor(repository = new MenuRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async getPublicCategories(restaurantSlug: string) {
    const restaurant = await this.repository.findRestaurantBySlug(restaurantSlug);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', `Restaurant '${restaurantSlug}' not found`);
    }
    return this.repository.listCategories(restaurant.id, false);
  }

  async getPublicItems(
    query: MenuItemsQueryInput
  ): Promise<{ items: Awaited<ReturnType<MenuRepository['listPublicItems']>>['items']; meta: PaginationMeta }> {
    const restaurant = await this.repository.findRestaurantBySlug(query.restaurantSlug);
    if (!restaurant) {
      throw new AppError(
        404,
        'RESTAURANT_NOT_FOUND',
        `Restaurant '${query.restaurantSlug}' not found`
      );
    }

    const { items, total } = await this.repository.listPublicItems(restaurant.id, query);
    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getPublicItemById(itemId: string, restaurantSlug: string) {
    const restaurant = await this.repository.findRestaurantBySlug(restaurantSlug);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', `Restaurant '${restaurantSlug}' not found`);
    }

    const item = await this.repository.findItemById(itemId, restaurant.id);
    if (!item || item.isArchived) {
      throw new AppError(404, 'MENU_ITEM_NOT_FOUND', 'Menu item not found');
    }
    return item;
  }

  async listAdminCategories(restaurantId: string) {
    return this.repository.listCategories(restaurantId, true);
  }

  async createCategory(restaurantId: string, actorUserId: string, input: CreateCategoryInput) {
    const slug = input.slug ? input.slug.toLowerCase() : toKebabSlug(input.name);
    const created = await this.repository.createCategory(restaurantId, slug, input);

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_CATEGORY_CREATED',
      entityType: 'MENU_CATEGORY',
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug },
    });

    return created;
  }

  async updateCategory(
    restaurantId: string,
    actorUserId: string,
    categoryId: string,
    input: UpdateCategoryInput
  ) {
    const updated = await this.repository.updateCategoryScoped(categoryId, restaurantId, input);
    if (!updated) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Menu category not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_CATEGORY_UPDATED',
      entityType: 'MENU_CATEGORY',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(input) },
    });

    return updated;
  }

  async deleteCategory(restaurantId: string, actorUserId: string, categoryId: string) {
    const deleted = await this.repository.deleteCategoryScoped(categoryId, restaurantId);
    if (!deleted) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Menu category not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_CATEGORY_DELETED',
      entityType: 'MENU_CATEGORY',
      entityId: categoryId,
    });

    return { deleted: true, id: categoryId };
  }

  async listAdminItems(restaurantId: string) {
    return this.repository.listAdminItems(restaurantId);
  }

  async createMenuItem(restaurantId: string, actorUserId: string, input: CreateMenuItemInput) {
    const category = await this.repository.findCategoryInTenant(input.categoryId, restaurantId);
    if (!category) {
      throw new AppError(
        404,
        'CATEGORY_NOT_FOUND',
        'Selected category does not belong to this restaurant'
      );
    }

    const created = await this.repository.createItem(restaurantId, input);
    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_ITEM_CREATED',
      entityType: 'MENU_ITEM',
      entityId: created.id,
      metadata: { name: created.name, pricePaise: created.pricePaise },
    });

    return created;
  }

  async updateMenuItem(
    restaurantId: string,
    actorUserId: string,
    itemId: string,
    input: UpdateMenuItemInput
  ) {
    if (input.categoryId) {
      const category = await this.repository.findCategoryInTenant(input.categoryId, restaurantId);
      if (!category) {
        throw new AppError(
          404,
          'CATEGORY_NOT_FOUND',
          'Selected category does not belong to this restaurant'
        );
      }
    }

    const updated = await this.repository.updateItemScoped(itemId, restaurantId, input);
    if (!updated) {
      throw new AppError(404, 'MENU_ITEM_NOT_FOUND', 'Menu item not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_ITEM_UPDATED',
      entityType: 'MENU_ITEM',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(input) },
    });

    return updated;
  }

  async archiveMenuItem(restaurantId: string, actorUserId: string, itemId: string) {
    const archived = await this.repository.archiveItemScoped(itemId, restaurantId);
    if (!archived) {
      throw new AppError(404, 'MENU_ITEM_NOT_FOUND', 'Menu item not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_ITEM_ARCHIVED',
      entityType: 'MENU_ITEM',
      entityId: archived.id,
    });

    return archived;
  }

  createCloudinaryUploadSignature(restaurantId: string): CloudinarySignatureDto {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppError(
        503,
        'CLOUDINARY_NOT_CONFIGURED',
        'Cloudinary image uploads are not configured. Set CLOUDINARY_* secrets or provide an image URL.'
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `dineflow/${restaurantId}/menu`;
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(signaturePayload).digest('hex');

    return {
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
    };
  }

  async uploadLocalFile(
    restaurantId: string,
    filename: string,
    base64Data: string
  ): Promise<{ url: string }> {
    if (!filename || !base64Data) {
      throw new AppError(400, 'INVALID_FILE', 'Filename and image data are required');
    }

    const dataUriMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(base64Data.trim());
    let mimeType = dataUriMatch ? dataUriMatch[1].toLowerCase() : inferMimeFromFilename(filename);
    if (mimeType === 'image/jpg') {
      mimeType = 'image/jpeg';
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      throw new AppError(
        400,
        'UNSUPPORTED_IMAGE_TYPE',
        'Only JPEG, PNG, WebP, and GIF dish images are supported'
      );
    }

    const rawBase64 = (dataUriMatch ? dataUriMatch[2] : base64Data).replace(/\s+/g, '');
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length === 0) {
      throw new AppError(400, 'INVALID_FILE', 'Uploaded image file is empty');
    }
    if (buffer.length > MAX_MEDIA_UPLOAD_BYTES) {
      throw new AppError(
        413,
        'FILE_TOO_LARGE',
        'Image exceeds 4 MB limit after compression. Please pick a smaller photo.'
      );
    }

    const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120) || 'dish.jpg';
    const asset = await this.repository.createMediaAsset({
      restaurantId,
      filename: cleanName,
      mimeType,
      dataBase64: buffer.toString('base64'),
      sizeBytes: buffer.length,
    });

    return { url: `/api/v1/menu/media/${asset.id}` };
  }

  async getMediaAsset(id: string): Promise<{ mimeType: string; buffer: Buffer; filename: string }> {
    if (!UUID_REGEX.test(id)) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Dish image not found');
    }

    const asset = await this.repository.findMediaAssetById(id);
    if (!asset) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Dish image not found');
    }

    return {
      mimeType: asset.mimeType,
      buffer: Buffer.from(asset.dataBase64, 'base64'),
      filename: asset.filename,
    };
  }

  async proxyExternalImage(rawUrl: string): Promise<{ contentType: string; buffer: Buffer }> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new AppError(400, 'INVALID_IMAGE_URL', 'A valid image URL is required');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new AppError(400, 'INVALID_IMAGE_URL', 'Only HTTP and HTTPS image URLs are allowed');
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      isPrivateOrBlockedIp(hostname)
    ) {
      throw new AppError(403, 'BLOCKED_IMAGE_HOST', 'Private or local image hosts are not allowed');
    }

    if (net.isIP(hostname) === 0) {
      try {
        const resolved = await dns.lookup(hostname, { all: true });
        if (resolved.some((entry) => isPrivateOrBlockedIp(entry.address))) {
          throw new AppError(403, 'BLOCKED_IMAGE_HOST', 'Private or local image hosts are not allowed');
        }
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(502, 'IMAGE_FETCH_FAILED', 'Could not resolve external image host');
      }
    }

    try {
      const response = await fetch(parsed.toString(), {
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
          'User-Agent': 'DineFlow-ImageProxy/1.0',
        },
      });

      if (!response.ok) {
        throw new AppError(502, 'IMAGE_FETCH_FAILED', 'External image host returned an error');
      }

      const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!contentType.startsWith('image/') || contentType === 'image/svg+xml') {
        throw new AppError(415, 'INVALID_IMAGE_TYPE', 'External URL did not return a raster image');
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length === 0 || buffer.length > MAX_PROXY_IMAGE_BYTES) {
        throw new AppError(413, 'IMAGE_TOO_LARGE', 'External image exceeds allowed size limit');
      }

      return { contentType, buffer };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, 'IMAGE_FETCH_FAILED', 'Unable to load external dish image');
    }
  }
}
