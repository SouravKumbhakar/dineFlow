import { z } from 'zod';
import { STAFF_ROLES, USER_ROLES } from '../constants/roles.ts';

export const userRoleSchema = z.enum(USER_ROLES);
export const staffRoleSchema = z.enum(
  STAFF_ROLES as unknown as [
    'OWNER',
    'ADMIN',
    'MANAGER',
    'KITCHEN',
    'WAITER',
    'DELIVERY',
  ]
);

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(20).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const createRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  tagline: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional(),
  taxRateBps: z.coerce.number().int().min(0).max(3000).default(500),
  serviceChargeBps: z.coerce.number().int().min(0).max(3000).default(500),
  ownerEmail: z.string().trim().email(),
});

export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const updateRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().nullable().optional(),
  openingHours: z.record(z.string(), z.string()).nullable().optional(),
  taxRateBps: z.coerce.number().int().min(0).max(3000).optional(),
  serviceChargeBps: z.coerce.number().int().min(0).max(3000).optional(),
});

export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;

export const assignStaffSchema = z.object({
  email: z.string().trim().email(),
  displayName: z.string().trim().min(2).max(80).optional(),
  role: staffRoleSchema,
});

export type AssignStaffInput = z.infer<typeof assignStaffSchema>;

export const updateStaffMembershipSchema = z.object({
  role: staffRoleSchema.optional(),
  isActive: z.boolean().optional(),
});

export type UpdateStaffMembershipInput = z.infer<typeof updateStaffMembershipSchema>;

export interface AuthenticatedMembershipDto {
  membershipId: string;
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  role: (typeof USER_ROLES)[number];
  isActive: boolean;
}

export interface AuthSessionDto {
  user: {
    id: string;
    uid: string | null;
    email: string;
    displayName: string | null;
    avatarUrl: string | null;
    isPlatformSuperAdmin: boolean;
  };
  memberships: AuthenticatedMembershipDto[];
}
