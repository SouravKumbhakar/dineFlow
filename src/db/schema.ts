import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// --- PostgreSQL Enums ---

export const userRoleEnum = pgEnum('user_role', [
  'SUPER_ADMIN',
  'OWNER',
  'ADMIN',
  'MANAGER',
  'KITCHEN',
  'WAITER',
  'DELIVERY',
  'CUSTOMER',
]);

export const tableSessionStatusEnum = pgEnum('table_session_status', ['ACTIVE', 'CLOSED']);

export const dietaryTypeEnum = pgEnum('dietary_type', ['VEG', 'NON_VEG', 'VEGAN', 'EGG']);

export const orderStatusEnum = pgEnum('order_status', [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'ASSIGNED',
  'SERVED',
  'COMPLETED',
  'CANCELLED',
]);

export const orderTypeEnum = pgEnum('order_type', ['DINE_IN', 'DELIVERY', 'TAKEAWAY']);

export const paymentStatusEnum = pgEnum('payment_status', [
  'UNPAID',
  'PENDING',
  'PAID',
  'FAILED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
]);

export const assignmentRoleEnum = pgEnum('assignment_role', ['WAITER', 'DELIVERY']);

export const assignmentStatusEnum = pgEnum('assignment_status', [
  'ACTIVE',
  'COMPLETED',
  'REASSIGNED',
]);

// --- 1. Restaurants ---

export const restaurants = pgTable(
  'restaurants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    tagline: text('tagline'),
    description: text('description'),
    logoUrl: text('logo_url'),
    coverImageUrl: text('cover_image_url'),
    address: text('address'),
    phone: text('phone'),
    email: text('email'),
    openingHours: jsonb('opening_hours').$type<Record<string, string>>(),
    currency: text('currency').notNull().default('INR'),
    taxRateBps: integer('tax_rate_bps').notNull().default(500),
    serviceChargeBps: integer('service_charge_bps').notNull().default(500),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('restaurants_slug_idx').on(table.slug)]
);

// --- 2. Users ---

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    isPlatformSuperAdmin: boolean('is_platform_super_admin').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('users_uid_idx').on(table.uid),
    index('users_email_idx').on(table.email),
  ]
);

// --- 3. Restaurant Memberships (Tenant-Scoped RBAC) ---

export const restaurantMemberships = pgTable(
  'restaurant_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: userRoleEnum('role').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('restaurant_memberships_tenant_user_uniq').on(table.restaurantId, table.userId),
    index('restaurant_memberships_restaurant_idx').on(table.restaurantId),
    index('restaurant_memberships_user_idx').on(table.userId),
  ]
);

// --- 4. Dining Tables ---

export const diningTables = pgTable(
  'dining_tables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    tableNumber: text('table_number').notNull(),
    label: text('label'),
    capacity: integer('capacity').notNull().default(4),
    qrToken: text('qr_token').notNull().unique(),
    tokenRevokedAt: timestamp('token_revoked_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('dining_tables_restaurant_number_uniq').on(table.restaurantId, table.tableNumber),
    index('dining_tables_restaurant_idx').on(table.restaurantId),
    index('dining_tables_qr_token_idx').on(table.qrToken),
  ]
);

// --- 5. Table Sessions ---

export const tableSessions = pgTable(
  'table_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    tableId: uuid('table_id')
      .notNull()
      .references(() => diningTables.id, { onDelete: 'cascade' }),
    sessionToken: text('session_token').notNull().unique(),
    status: tableSessionStatusEnum('status').notNull().default('ACTIVE'),
    guestCount: integer('guest_count').notNull().default(1),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('table_sessions_restaurant_idx').on(table.restaurantId),
    index('table_sessions_table_status_idx').on(table.tableId, table.status),
  ]
);

// --- 6. Menu Categories ---

export const menuCategories = pgTable(
  'menu_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('menu_categories_restaurant_slug_uniq').on(table.restaurantId, table.slug),
    index('menu_categories_restaurant_sort_idx').on(table.restaurantId, table.sortOrder),
  ]
);

// --- 7. Menu Items ---

export interface MenuCustomizationGroup {
  name: string;
  required: boolean;
  maxSelect: number;
  options: Array<{
    id: string;
    label: string;
    priceDeltaPaise: number;
  }>;
}

export const menuItems = pgTable(
  'menu_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => menuCategories.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    description: text('description'),
    pricePaise: integer('price_paise').notNull(),
    imageUrl: text('image_url'),
    dietaryType: dietaryTypeEnum('dietary_type').notNull().default('VEG'),
    isAvailable: boolean('is_available').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    prepTimeMinutes: integer('prep_time_minutes').notNull().default(15),
    customizations: jsonb('customizations').$type<MenuCustomizationGroup[]>().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('menu_items_restaurant_idx').on(table.restaurantId),
    index('menu_items_category_idx').on(table.categoryId),
    index('menu_items_available_idx').on(table.restaurantId, table.isAvailable, table.isArchived),
  ]
);

// --- 7b. Media Assets (Persistent Dish Photos across Dev & Published Containers) ---

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('media_assets_restaurant_idx').on(table.restaurantId)]
);

// --- 8. Orders ---

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    orderNumber: text('order_number').notNull(),
    tableId: uuid('table_id').references(() => diningTables.id, { onDelete: 'set null' }),
    tableSessionId: uuid('table_session_id').references(() => tableSessions.id, {
      onDelete: 'set null',
    }),
    customerUserId: uuid('customer_user_id').references(() => users.id, { onDelete: 'set null' }),
    orderType: orderTypeEnum('order_type').notNull().default('DINE_IN'),
    status: orderStatusEnum('status').notNull().default('PENDING'),
    paymentStatus: paymentStatusEnum('payment_status').notNull().default('UNPAID'),
    idempotencyKey: text('idempotency_key').notNull(),
    subtotalPaise: integer('subtotal_paise').notNull(),
    taxPaise: integer('tax_paise').notNull(),
    serviceChargePaise: integer('service_charge_paise').notNull(),
    tipPaise: integer('tip_paise').notNull().default(0),
    totalPaise: integer('total_paise').notNull(),
    specialInstructions: text('special_instructions'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    preparingAt: timestamp('preparing_at', { withTimezone: true }),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    servedAt: timestamp('served_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancellationReason: text('cancellation_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('orders_restaurant_idempotency_uniq').on(table.restaurantId, table.idempotencyKey),
    uniqueIndex('orders_restaurant_number_uniq').on(table.restaurantId, table.orderNumber),
    index('orders_restaurant_status_idx').on(table.restaurantId, table.status),
    index('orders_session_idx').on(table.tableSessionId),
    index('orders_created_at_idx').on(table.restaurantId, table.createdAt),
  ]
);

// --- 9. Order Items ---

export interface OrderItemCustomizationSnapshot {
  groupName: string;
  optionLabel: string;
  priceDeltaPaise: number;
}

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    menuItemId: uuid('menu_item_id')
      .notNull()
      .references(() => menuItems.id, { onDelete: 'restrict' }),
    itemNameSnapshot: text('item_name_snapshot').notNull(),
    unitPricePaise: integer('unit_price_paise').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalPaise: integer('line_total_paise').notNull(),
    customizationsSnapshot: jsonb('customizations_snapshot')
      .$type<OrderItemCustomizationSnapshot[]>()
      .default([]),
    specialInstructions: text('special_instructions'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('order_items_restaurant_idx').on(table.restaurantId),
    index('order_items_order_idx').on(table.orderId),
  ]
);

// --- 10. Payments ---

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('RAZORPAY'),
    razorpayOrderId: text('razorpay_order_id').unique(),
    razorpayPaymentId: text('razorpay_payment_id').unique(),
    razorpaySignature: text('razorpay_signature'),
    webhookEventId: text('webhook_event_id').unique(),
    amountPaise: integer('amount_paise').notNull(),
    tipPaise: integer('tip_paise').notNull().default(0),
    refundedPaise: integer('refunded_paise').notNull().default(0),
    currency: text('currency').notNull().default('INR'),
    status: paymentStatusEnum('status').notNull().default('PENDING'),
    failureReason: text('failure_reason'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payments_restaurant_idx').on(table.restaurantId),
    index('payments_order_idx').on(table.orderId),
    index('payments_status_idx').on(table.restaurantId, table.status),
  ]
);

// --- 11. Staff Assignments ---

export const staffAssignments = pgTable(
  'staff_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    staffUserId: uuid('staff_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignedByUserId: uuid('assigned_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assignmentRole: assignmentRoleEnum('assignment_role').notNull(),
    status: assignmentStatusEnum('status').notNull().default('ACTIVE'),
    notes: text('notes'),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('staff_assignments_restaurant_idx').on(table.restaurantId),
    index('staff_assignments_order_idx').on(table.orderId),
    index('staff_assignments_staff_status_idx').on(table.staffUserId, table.status),
  ]
);

// --- 12. Audit Logs ---

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    restaurantId: uuid('restaurant_id').references(() => restaurants.id, {
      onDelete: 'set null',
    }),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_restaurant_created_idx').on(table.restaurantId, table.createdAt),
    index('audit_logs_actor_idx').on(table.actorUserId),
  ]
);

// --- Drizzle Relations ---

export const restaurantsRelations = relations(restaurants, ({ many }) => ({
  memberships: many(restaurantMemberships),
  diningTables: many(diningTables),
  tableSessions: many(tableSessions),
  menuCategories: many(menuCategories),
  menuItems: many(menuItems),
  orders: many(orders),
  payments: many(payments),
  staffAssignments: many(staffAssignments),
  auditLogs: many(auditLogs),
}));

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(restaurantMemberships),
  orders: many(orders),
  staffAssignments: many(staffAssignments),
  auditLogs: many(auditLogs),
}));

export const restaurantMembershipsRelations = relations(restaurantMemberships, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [restaurantMemberships.restaurantId],
    references: [restaurants.id],
  }),
  user: one(users, {
    fields: [restaurantMemberships.userId],
    references: [users.id],
  }),
}));

export const diningTablesRelations = relations(diningTables, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [diningTables.restaurantId],
    references: [restaurants.id],
  }),
  sessions: many(tableSessions),
  orders: many(orders),
}));

export const tableSessionsRelations = relations(tableSessions, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [tableSessions.restaurantId],
    references: [restaurants.id],
  }),
  table: one(diningTables, {
    fields: [tableSessions.tableId],
    references: [diningTables.id],
  }),
  orders: many(orders),
}));

export const menuCategoriesRelations = relations(menuCategories, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [menuCategories.restaurantId],
    references: [restaurants.id],
  }),
  items: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [menuItems.restaurantId],
    references: [restaurants.id],
  }),
  category: one(menuCategories, {
    fields: [menuItems.categoryId],
    references: [menuCategories.id],
  }),
  orderItems: many(orderItems),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [orders.restaurantId],
    references: [restaurants.id],
  }),
  table: one(diningTables, {
    fields: [orders.tableId],
    references: [diningTables.id],
  }),
  tableSession: one(tableSessions, {
    fields: [orders.tableSessionId],
    references: [tableSessions.id],
  }),
  customer: one(users, {
    fields: [orders.customerUserId],
    references: [users.id],
  }),
  items: many(orderItems),
  payments: many(payments),
  assignments: many(staffAssignments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [orderItems.restaurantId],
    references: [restaurants.id],
  }),
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  menuItem: one(menuItems, {
    fields: [orderItems.menuItemId],
    references: [menuItems.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [payments.restaurantId],
    references: [restaurants.id],
  }),
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
}));

export const staffAssignmentsRelations = relations(staffAssignments, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [staffAssignments.restaurantId],
    references: [restaurants.id],
  }),
  order: one(orders, {
    fields: [staffAssignments.orderId],
    references: [orders.id],
  }),
  staffUser: one(users, {
    fields: [staffAssignments.staffUserId],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [auditLogs.restaurantId],
    references: [restaurants.id],
  }),
  actor: one(users, {
    fields: [auditLogs.actorUserId],
    references: [users.id],
  }),
}));
