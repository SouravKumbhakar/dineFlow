export const USER_ROLES = [
  'SUPER_ADMIN',
  'OWNER',
  'ADMIN',
  'MANAGER',
  'KITCHEN',
  'WAITER',
  'DELIVERY',
  'CUSTOMER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_HIERARCHY: Record<UserRole, number> = {
  SUPER_ADMIN: 100,
  OWNER: 90,
  ADMIN: 80,
  MANAGER: 70,
  KITCHEN: 50,
  WAITER: 50,
  DELIVERY: 40,
  CUSTOMER: 10,
};

export const STAFF_ROLES: readonly UserRole[] = [
  'OWNER',
  'ADMIN',
  'MANAGER',
  'KITCHEN',
  'WAITER',
  'DELIVERY',
] as const;
