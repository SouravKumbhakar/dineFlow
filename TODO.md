# DineFlow — Master TODO Checklist

## Phase 1: Project Setup & Foundation
- [x] Provision Cloud SQL PostgreSQL instance and Firebase Auth OAuth setup
- [x] Configure modular monorepo layout (`apps/web`, `apps/api`, `packages/shared`)
- [x] Configure TypeScript aliases, Vite, Vitest, Tailwind CSS v4, and shadcn/ui primitives
- [x] Set up Drizzle ORM (`src/db/schema.ts`, `drizzle.config.ts`, `src/db/index.ts`)
- [x] Set up Express `/api/v1` app factory, Helmet/CORS/rate-limiting, Zod validation, and Socket.IO
- [x] Create Docker Compose and Dockerfile for local and production runs
- [x] Verify `npm run lint`, `npm run build`, and `npm test`

## Phase 2: Database Models, Auth, RBAC & Tenant Isolation
- [x] Implement full 12-model Drizzle PostgreSQL schema (`restaurants`, `users`, `restaurant_memberships`, `dining_tables`, `table_sessions`, `menu_categories`, `menu_items`, `orders`, `order_items`, `payments`, `staff_assignments`, `audit_logs`)
- [x] Apply schema updates to Cloud SQL and create Royal Bistro seed script
- [x] Implement user sync, tenant membership resolution, RBAC guard middleware, and audit logging
- [x] Add Supertest tests for auth, RBAC, and cross-tenant isolation

## Phase 3: Restaurant Website & Menu Management
- [x] Build Royal Bistro landing page with dark-amber glassmorphic discovery, vintage intro screen, and multi-layer parallax
- [x] Build public Menu, About, Gallery, and Contact pages backed by PostgreSQL APIs
- [x] Implement Menu & Category CRUD APIs and Cloudinary upload signature integration
- [x] Build Admin Menu & Category Management UI

## Phase 4: QR Table Ordering, Sessions, Cart & Orders
- [x] Implement `/r/:slug/t/:tableToken` QR validation and session creation
- [x] Implement backend-calculated cart/order creation with transactions & `Idempotency-Key`
- [x] Build customer QR menu, customization modal, cart, and order tracking UI

## Phase 5: Manager, Kitchen & Waiter Dashboards + Realtime
- [x] Implement backend order lifecycle validation and staff assignment APIs
- [x] Implement tenant-scoped Socket.IO real-time event broadcasting
- [x] Build Manager Dashboard, Kitchen Display System (KDS), and Waiter Dashboard

## Phase 6: Razorpay Payments & Billing
- [x] Implement Razorpay order creation, signature verification, and webhook handler
- [x] Implement tip support, failure handling, duplicate webhook guard, and refund structure
- [x] Build checkout & payment status UI

## Phase 7: Admin Analytics & Staff Management
- [x] Implement real PostgreSQL analytics aggregations (daily/weekly/monthly, best sellers, peak hours)
- [x] Build Admin Dashboard (overview KPIs, tables & QR generator, staff management, reports)

## Phase 8: Testing, Security & Production Hardening
- [ ] Expand Vitest + Supertest coverage across all critical flows
- [ ] Final security audit and deployment verification
