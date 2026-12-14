import { z } from 'zod';

export const DIETARY_TYPES = ['VEG', 'NON_VEG', 'VEGAN', 'EGG'] as const;
export type DietaryType = (typeof DIETARY_TYPES)[number];

export const dietaryTypeSchema = z.enum(DIETARY_TYPES);

export const menuCustomizationOptionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  priceDeltaPaise: z.coerce.number().int().min(0).max(500_000),
});

export const menuCustomizationGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  required: z.boolean().default(false),
  maxSelect: z.coerce.number().int().min(1).max(10).default(1),
  options: z.array(menuCustomizationOptionSchema).min(1).max(20),
});

export type MenuCustomizationGroupDto = z.infer<typeof menuCustomizationGroupSchema>;

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case')
    .optional(),
  description: z.string().trim().max(300).optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

const dishImageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (val) => {
      if (
        val.startsWith('/api/v1/menu/media/') ||
        val.startsWith('/uploads/') ||
        val.startsWith('/assets/') ||
        val.startsWith('/src/assets/')
      ) {
        return true;
      }
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    'Image URL must be a valid http(s) URL or uploaded media path'
  );

export const createMenuItemSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(800).optional(),
  pricePaise: z.coerce.number().int().min(100).max(5_000_000),
  imageUrl: dishImageUrlSchema.nullable().optional(),
  dietaryType: dietaryTypeSchema.default('VEG'),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  prepTimeMinutes: z.coerce.number().int().min(1).max(180).default(15),
  customizations: z.array(menuCustomizationGroupSchema).max(10).default([]),
});

export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;

export const updateMenuItemSchema = z.object({
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(800).nullable().optional(),
  pricePaise: z.coerce.number().int().min(100).max(5_000_000).optional(),
  imageUrl: dishImageUrlSchema.nullable().optional(),
  dietaryType: dietaryTypeSchema.optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  prepTimeMinutes: z.coerce.number().int().min(1).max(180).optional(),
  customizations: z.array(menuCustomizationGroupSchema).max(10).optional(),
});

export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;

export const menuItemsQuerySchema = z.object({
  restaurantSlug: z.string().trim().min(1).max(80).default('royal-bistro'),
  category: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
  dietaryType: dietaryTypeSchema.optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sort: z.enum(['featured', 'price_asc', 'price_desc', 'name']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(300).default(50),
});

export type MenuItemsQueryInput = z.infer<typeof menuItemsQuerySchema>;

export interface MenuCategoryDto {
  id: string;
  restaurantId: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItemDto {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  name: string;
  description: string | null;
  pricePaise: number;
  imageUrl: string | null;
  dietaryType: DietaryType;
  isAvailable: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  prepTimeMinutes: number;
  customizations: MenuCustomizationGroupDto[];
}

export interface CloudinarySignatureDto {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
}
