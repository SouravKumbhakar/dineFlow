# DineFlow — Implementation Plan

## 1. Architectural Overview

DineFlow is a multi-tenant restaurant and hotel dining management platform designed as a **modular monolith** with strict tenant isolation (`restaurantId` scoping on every restaurant-owned record), role-based access control across 8 roles, QR-based table ordering, Razorpay payments, and Socket.IO realtime operations.

### Workspace Structure

- `apps/web/` — Feature-based React + TypeScript + Vite + Tailwind CSS + shadcn/ui + React Router + TanStack Query frontend
- `apps/api/` — Modular Express + TypeScript REST API (`/api/v1`) and Socket.IO server (`config`, `middleware`, `modules/*`, `socket`, `utils`)
- `packages/shared/` — Shared TypeScript types, Zod schemas, role/status constants, and currency helpers (`@dineflow/shared`)
- `src/db/` — Drizzle ORM PostgreSQL schema, Drizzle Kit configuration, and lazy `pg.Pool` connection pool
- `src/lib/` — Firebase Auth client/server initialization (`firebase-applet-config.json`) and shared UI utilities
- `server.ts` — Unified HTTP + Socket.IO + Vite/Static entrypoint serving on port `3000`

### Platform Alignment Notes (AI Studio Cloud SQL Environment)

1. **PostgreSQL & ORM**: Provisioned on managed Cloud SQL for PostgreSQL using **Drizzle ORM** (`drizzle-orm` + `pg`) and **Drizzle Kit** (`drizzle-kit`), configured via `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD`.
2. **Authentication**: **Firebase Authentication** (`firebase` + `firebase-admin`) issues and verifies signed JWT ID tokens (`verifyIdToken`) with Google Sign-In, linked to PostgreSQL `users` and `restaurant_memberships` for RBAC.
3. **Security Safeguards**:
   - Strict CORS allowlist (`APP_URL`, `CORS_ORIGIN`, `localhost:3000`), Helmet headers, and Express rate limiting.
   - Server-side Zod validation for all inputs and parameterized Drizzle queries.
   - Cryptographically random QR table tokens (never exposing sequential IDs) and server-side price/tax/service-charge calculation.
   - Razorpay HMAC signature verification and duplicate-webhook protection via idempotency/event keys.

---

## 2. Phased Delivery Roadmap

### Phase 1: Project Setup & Monorepo Foundation (Completed)
- Configure modular workspace layout (`apps/web`, `apps/api`, `packages/shared`, `src/db`, `server.ts`).
- Provision Cloud SQL PostgreSQL instance and Firebase Auth OAuth configuration.
- Set up TypeScript path aliases, Vite + Tailwind v4 theme tokens (Royal Bistro warm ivory, deep burgundy, muted gold), shadcn/ui base primitives, TanStack Query, and React Router.
- Configure Express `/api/v1` router, security middleware (Helmet, CORS, rate limiting), centralized error handling, Socket.IO server, Docker Compose for local Postgres/Redis, and Vitest + Supertest suite.

### Phase 2: Database Models, Migrations, Auth, RBAC & Tenant Isolation (Completed)
- Expand `src/db/schema.ts` with all 12 PostgreSQL models using UUID PKs, foreign keys, indexes, integer paise monetary columns, and `restaurantId` tenant scoping:
  1. `restaurants`
  2. `users`
  3. `restaurant_memberships`
  4. `dining_tables`
  5. `table_sessions`
  6. `menu_categories`
  7. `menu_items`
  8. `orders`
  9. `order_items`
  10. `payments`
  11. `staff_assignments`
  12. `audit_logs`
- Push schema to Cloud SQL via `cloudsql-update-schema` and create idempotent seed script for **Royal Bistro** (`royal-bistro`).
- Implement `requireAuth`, `resolveTenantMembership`, and `requireRole(...)` middleware with strict cross-tenant isolation and audit logging.

### Phase 3: Restaurant Website, Landing Page & Menu Management (Completed)
- Build public Royal Bistro pages (`/`, `/menu`, `/about`, `/gallery`, `/contact`) with vintage intro animation, parallax herb/cutlery layers, featured dishes, and generated culinary photography.
- Build Menu & Category CRUD APIs (`/api/v1/menu/categories`, `/api/v1/menu/items`) with Cloudinary image upload integration and Admin menu management UI.

### Phase 4: QR Table Identification, Table Sessions, Cart & Order Creation (Completed)
- Implement `/r/:slug/t/:tableToken` QR resolution endpoint and table session lifecycle (`table_sessions`).
- Build backend-authoritative cart & order creation (`POST /api/v1/orders`) inside PostgreSQL transactions with `Idempotency-Key` deduplication, menu item price/name snapshots, tax/service charge calculation, and multi-order support per active table session.
- Build customer table ordering, customization modal, cart drawer, and live order tracking view (`/orders/:id`).

### Phase 5: Manager, Kitchen & Waiter Dashboards + Realtime Socket.IO (Completed)
- Enforce backend order transition state machine (`PENDING -> CONFIRMED -> PREPARING -> READY -> ASSIGNED -> SERVED -> COMPLETED` and controlled `CANCELLED`).
- Implement tenant-scoped Socket.IO rooms (`restaurant:{id}:manager`, `kitchen`, `waiter:{userId}`, `table:{sessionId}`).
- Build Manager Dashboard (incoming orders, waiter/delivery assignment, delayed order tracking, active table sessions), Kitchen Display System (live tickets, prep timers, accept/prepare/ready), and Waiter Dashboard (assigned orders only, serve updates, unavailable item reporting).

### Phase 6: Razorpay Payments, Tips & Billing
- Implement Razorpay order creation (`POST /api/v1/payments/create`), cryptographic signature verification (`POST /api/v1/payments/verify`), and raw-body webhook handler (`POST /api/v1/payments/webhook`) with duplicate webhook protection, tip handling, failure states, and refund scaffolding.
- Keep `order.status` and `order.paymentStatus` (`UNPAID`, `PENDING`, `PAID`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`) strictly decoupled.

### Phase 7: Admin Analytics, Sales Reports & Staff Management
- Implement real PostgreSQL aggregate queries (`GET /api/v1/admin/analytics`) for today's sales, daily/weekly/monthly revenue, best-selling dishes, peak ordering hours, cancelled orders, tips, and average order value.
- Build Admin Dashboard for overview metrics, table & QR code generation/revocation, staff role management, order/payment history, and restaurant settings.

### Phase 8: Security Hardening, Comprehensive Testing & Deployment
- Complete Vitest + Supertest integration suite covering auth, RBAC, tenant isolation, QR token validation/revocation, menu CRUD, idempotent order creation, order transitions, Razorpay signature/webhook verification, staff assignment, and analytics accuracy.
- Final security review, production build verification, and deployment readiness documentation.
