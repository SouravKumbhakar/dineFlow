import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import type {
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuItemsQueryInput,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from '../../../../../packages/shared/src/index.ts';
import { db } from '../../../../../src/db/index.ts';
import { mediaAssets, menuCategories, menuItems, restaurants } from '../../../../../src/db/schema.ts';
import { AppError } from '../../utils/api-response.ts';
import type { MenuCategoryDto, MenuItemDto } from './menu.types.ts';

export class MenuRepository {
  async findRestaurantBySlug(slug: string): Promise<{ id: string; slug: string } | null> {
    try {
      const [row] = await db
        .select({ id: restaurants.id, slug: restaurants.slug })
        .from(restaurants)
        .where(and(eq(restaurants.slug, slug.trim().toLowerCase()), eq(restaurants.isActive, true)))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to look up restaurant slug:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listCategories(restaurantId: string, includeInactive: boolean): Promise<MenuCategoryDto[]> {
    try {
      const condition = includeInactive
        ? eq(menuCategories.restaurantId, restaurantId)
        : and(eq(menuCategories.restaurantId, restaurantId), eq(menuCategories.isActive, true));

      return await db
        .select({
          id: menuCategories.id,
          restaurantId: menuCategories.restaurantId,
          name: menuCategories.name,
          slug: menuCategories.slug,
          description: menuCategories.description,
          sortOrder: menuCategories.sortOrder,
          isActive: menuCategories.isActive,
        })
        .from(menuCategories)
        .where(condition)
        .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.name));
    } catch (error) {
      console.error('Failed to list menu categories:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findCategoryInTenant(categoryId: string, restaurantId: string): Promise<MenuCategoryDto | null> {
    try {
      const [row] = await db
        .select({
          id: menuCategories.id,
          restaurantId: menuCategories.restaurantId,
          name: menuCategories.name,
          slug: menuCategories.slug,
          description: menuCategories.description,
          sortOrder: menuCategories.sortOrder,
          isActive: menuCategories.isActive,
        })
        .from(menuCategories)
        .where(
          and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, restaurantId))
        )
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to find menu category:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async createCategory(
    restaurantId: string,
    slug: string,
    input: CreateCategoryInput
  ): Promise<MenuCategoryDto> {
    try {
      const [created] = await db
        .insert(menuCategories)
        .values({
          restaurantId,
          name: input.name,
          slug,
          description: input.description ?? null,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
        })
        .returning({
          id: menuCategories.id,
          restaurantId: menuCategories.restaurantId,
          name: menuCategories.name,
          slug: menuCategories.slug,
          description: menuCategories.description,
          sortOrder: menuCategories.sortOrder,
          isActive: menuCategories.isActive,
        });

      return created;
    } catch (error) {
      console.error('Failed to create category:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateCategoryScoped(
    categoryId: string,
    restaurantId: string,
    input: UpdateCategoryInput
  ): Promise<MenuCategoryDto | null> {
    try {
      const [updated] = await db
        .update(menuCategories)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, restaurantId))
        )
        .returning({
          id: menuCategories.id,
          restaurantId: menuCategories.restaurantId,
          name: menuCategories.name,
          slug: menuCategories.slug,
          description: menuCategories.description,
          sortOrder: menuCategories.sortOrder,
          isActive: menuCategories.isActive,
        });

      return updated ?? null;
    } catch (error) {
      console.error('Failed to update category:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async deleteCategoryScoped(categoryId: string, restaurantId: string): Promise<boolean> {
    try {
      const [{ itemCount }] = await db
        .select({ itemCount: count() })
        .from(menuItems)
        .where(
          and(
            eq(menuItems.categoryId, categoryId),
            eq(menuItems.restaurantId, restaurantId),
            eq(menuItems.isArchived, false)
          )
        );

      if (Number(itemCount) > 0) {
        throw new AppError(
          409,
          'CATEGORY_IN_USE',
          'Move or archive menu items in this category before deleting it'
        );
      }

      const deleted = await db
        .delete(menuCategories)
        .where(
          and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, restaurantId))
        )
        .returning({ id: menuCategories.id });

      return deleted.length > 0;
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('Failed to delete category:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listPublicItems(
    restaurantId: string,
    query: MenuItemsQueryInput
  ): Promise<{ items: MenuItemDto[]; total: number }> {
    try {
      const filters = [
        eq(menuItems.restaurantId, restaurantId),
        eq(menuItems.isArchived, false),
        eq(menuCategories.isActive, true),
      ];

      if (query.category && query.category !== 'all') {
        filters.push(eq(menuCategories.slug, query.category.toLowerCase()));
      }
      if (query.dietaryType) {
        filters.push(eq(menuItems.dietaryType, query.dietaryType));
      }
      if (query.featured !== undefined) {
        filters.push(eq(menuItems.isFeatured, query.featured));
      }
      if (query.search) {
        const pattern = `%${query.search}%`;
        const searchOr = or(
          ilike(menuItems.name, pattern),
          ilike(menuItems.description, pattern)
        );
        if (searchOr) filters.push(searchOr);
      }

      const whereClause = and(...filters);
      const offset = (query.page - 1) * query.limit;

      const orderClauses =
        query.sort === 'price_asc'
          ? [asc(menuItems.pricePaise), asc(menuItems.name)]
          : query.sort === 'price_desc'
            ? [desc(menuItems.pricePaise), asc(menuItems.name)]
            : query.sort === 'name'
              ? [asc(menuItems.name)]
              : [desc(menuItems.isFeatured), asc(menuCategories.sortOrder), asc(menuItems.name)];

      const [items, totalRows] = await Promise.all([
        db
          .select({
            id: menuItems.id,
            restaurantId: menuItems.restaurantId,
            categoryId: menuItems.categoryId,
            categoryName: menuCategories.name,
            categorySlug: menuCategories.slug,
            name: menuItems.name,
            description: menuItems.description,
            pricePaise: menuItems.pricePaise,
            imageUrl: menuItems.imageUrl,
            dietaryType: menuItems.dietaryType,
            isAvailable: menuItems.isAvailable,
            isFeatured: menuItems.isFeatured,
            isArchived: menuItems.isArchived,
            prepTimeMinutes: menuItems.prepTimeMinutes,
            customizations: menuItems.customizations,
          })
          .from(menuItems)
          .innerJoin(menuCategories, eq(menuItems.categoryId, menuCategories.id))
          .where(whereClause)
          .orderBy(...orderClauses)
          .limit(query.limit)
          .offset(offset),
        db
          .select({ total: count() })
          .from(menuItems)
          .innerJoin(menuCategories, eq(menuItems.categoryId, menuCategories.id))
          .where(whereClause),
      ]);

      return {
        items: items.map((row) => ({
          ...row,
          customizations: row.customizations ?? [],
        })),
        total: Number(totalRows[0]?.total ?? 0),
      };
    } catch (error) {
      console.error('Failed to list public menu items:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listAdminItems(restaurantId: string): Promise<MenuItemDto[]> {
    try {
      const rows = await db
        .select({
          id: menuItems.id,
          restaurantId: menuItems.restaurantId,
          categoryId: menuItems.categoryId,
          categoryName: menuCategories.name,
          categorySlug: menuCategories.slug,
          name: menuItems.name,
          description: menuItems.description,
          pricePaise: menuItems.pricePaise,
          imageUrl: menuItems.imageUrl,
          dietaryType: menuItems.dietaryType,
          isAvailable: menuItems.isAvailable,
          isFeatured: menuItems.isFeatured,
          isArchived: menuItems.isArchived,
          prepTimeMinutes: menuItems.prepTimeMinutes,
          customizations: menuItems.customizations,
        })
        .from(menuItems)
        .innerJoin(menuCategories, eq(menuItems.categoryId, menuCategories.id))
        .where(eq(menuItems.restaurantId, restaurantId))
        .orderBy(asc(menuItems.isArchived), asc(menuCategories.sortOrder), asc(menuItems.name));

      return rows.map((row) => ({
        ...row,
        customizations: row.customizations ?? [],
      }));
    } catch (error) {
      console.error('Failed to list admin menu items:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findItemById(itemId: string, restaurantId: string): Promise<MenuItemDto | null> {
    try {
      const [row] = await db
        .select({
          id: menuItems.id,
          restaurantId: menuItems.restaurantId,
          categoryId: menuItems.categoryId,
          categoryName: menuCategories.name,
          categorySlug: menuCategories.slug,
          name: menuItems.name,
          description: menuItems.description,
          pricePaise: menuItems.pricePaise,
          imageUrl: menuItems.imageUrl,
          dietaryType: menuItems.dietaryType,
          isAvailable: menuItems.isAvailable,
          isFeatured: menuItems.isFeatured,
          isArchived: menuItems.isArchived,
          prepTimeMinutes: menuItems.prepTimeMinutes,
          customizations: menuItems.customizations,
        })
        .from(menuItems)
        .innerJoin(menuCategories, eq(menuItems.categoryId, menuCategories.id))
        .where(and(eq(menuItems.id, itemId), eq(menuItems.restaurantId, restaurantId)))
        .limit(1);

      return row ? { ...row, customizations: row.customizations ?? [] } : null;
    } catch (error) {
      console.error('Failed to find menu item:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async createItem(restaurantId: string, input: CreateMenuItemInput): Promise<MenuItemDto> {
    try {
      const [inserted] = await db
        .insert(menuItems)
        .values({
          restaurantId,
          categoryId: input.categoryId,
          name: input.name,
          description: input.description ?? null,
          pricePaise: input.pricePaise,
          imageUrl: input.imageUrl ?? null,
          dietaryType: input.dietaryType,
          isAvailable: input.isAvailable,
          isFeatured: input.isFeatured,
          isArchived: false,
          prepTimeMinutes: input.prepTimeMinutes,
          customizations: input.customizations,
        })
        .returning({ id: menuItems.id });

      const full = await this.findItemById(inserted.id, restaurantId);
      if (!full) {
        throw new Error('Created item lookup failed');
      }
      return full;
    } catch (error) {
      console.error('Failed to create menu item:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateItemScoped(
    itemId: string,
    restaurantId: string,
    input: UpdateMenuItemInput
  ): Promise<MenuItemDto | null> {
    try {
      const [updated] = await db
        .update(menuItems)
        .set({
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          ...(input.dietaryType !== undefined ? { dietaryType: input.dietaryType } : {}),
          ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
          ...(input.prepTimeMinutes !== undefined ? { prepTimeMinutes: input.prepTimeMinutes } : {}),
          ...(input.customizations !== undefined ? { customizations: input.customizations } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(menuItems.id, itemId), eq(menuItems.restaurantId, restaurantId)))
        .returning({ id: menuItems.id });

      if (!updated) return null;
      return this.findItemById(updated.id, restaurantId);
    } catch (error) {
      console.error('Failed to update menu item:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async archiveItemScoped(itemId: string, restaurantId: string): Promise<MenuItemDto | null> {
    return this.updateItemScoped(itemId, restaurantId, {
      isArchived: true,
      isAvailable: false,
    });
  }

  async createMediaAsset(input: {
    restaurantId: string;
    filename: string;
    mimeType: string;
    dataBase64: string;
    sizeBytes: number;
  }): Promise<{ id: string; mimeType: string; sizeBytes: number }> {
    try {
      const [created] = await db
        .insert(mediaAssets)
        .values({
          restaurantId: input.restaurantId,
          filename: input.filename,
          mimeType: input.mimeType,
          dataBase64: input.dataBase64,
          sizeBytes: input.sizeBytes,
        })
        .returning({
          id: mediaAssets.id,
          mimeType: mediaAssets.mimeType,
          sizeBytes: mediaAssets.sizeBytes,
        });

      return created;
    } catch (error) {
      console.error('Failed to store media asset:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findMediaAssetById(id: string): Promise<{
    id: string;
    filename: string;
    mimeType: string;
    dataBase64: string;
    sizeBytes: number;
  } | null> {
    try {
      const [row] = await db
        .select({
          id: mediaAssets.id,
          filename: mediaAssets.filename,
          mimeType: mediaAssets.mimeType,
          dataBase64: mediaAssets.dataBase64,
          sizeBytes: mediaAssets.sizeBytes,
        })
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to find media asset:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
