# DineFlow — Progress Log

## Phase 1: Project Setup & Monorepo Foundation — COMPLETED
- Provisioned Cloud SQL PostgreSQL (`ai-studio-44dc1040`) and Firebase Auth OAuth.
- Configured modular workspace (`apps/web`, `apps/api`, `packages/shared`, `src/db`, `server.ts`), Docker Compose, and Vitest + Supertest.

## Phase 2: Database Models, Auth, RBAC & Tenant Isolation — COMPLETED
- Implemented full 12-model Drizzle PostgreSQL schema, pushed to Cloud SQL, and seeded Royal Bistro (`royal-bistro`).
- Built Firebase Auth verification, database-backed tenant resolution, RBAC guards, and `auth`, `restaurants`, `staff`, and `audit` modules.

## Phase 3: Restaurant Website & Menu Management — COMPLETED

**Summary of Work Completed:**
1. **Menu & Category APIs (`apps/api/src/modules/menu/`)**:
   - Implemented public endpoints (`/api/v1/menu/categories`, `/api/v1/menu/items`, `/api/v1/menu/items/:id`) with category/dietary filtering, search, sorting, and pagination.
   - Implemented RBAC-protected Admin/Manager CRUD endpoints for categories and menu items (strictly tenant-scoped, with category ownership checks, soft-archiving, audit logging, and server-side Cloudinary upload signature generation).
   - Seeded 12 Royal Bistro dishes with realistic customization groups (`Portion Size`, `Accompaniments`, `Spice Level`, `Extras`) in Cloud SQL and `src/db/seed.ts`.
2. **Dark-Amber Glassmorphic UI & Multi-Layer Parallax (`apps/web/src/`)**:
   - Built dark espresso/glowing amber visual aesthetic (`HomePage`, `MenuPage`, `AboutPage`, `GalleryPage`, `ContactPage`) with dismissible `VintageIntroOverlay`, multi-layer GPU-composited `ParallaxBackdrop`, and `LowerCreamParallaxSection` featuring floating vegetables, herbs, spoon, fork, and spork layers.
   - Built interactive `CategoryTileBar`, `DishCard`, resilient `DishArtwork`, and `DishDetailSheet` with portion selectors, toggle switches, and quantity stepper.
   - Built `/admin/menu` (`AdminMenuPage`) for category management, dish CRUD, availability toggles, and Cloudinary image uploads.
3. **Tests**:
   - Added Supertest integration tests (`apps/api/src/modules/menu/__tests__/menu.test.ts`) covering public listing, filtering, cross-tenant category rejection, dish creation, and RBAC guards.

## Phase 4: QR Table Ordering, Sessions, Cart & Orders — COMPLETED

**Summary of Work Completed:**
1. **QR Table Identification & Sessions (`apps/api/src/modules/tables/`)**:
   - Implemented `GET /api/v1/tables/qr/:slug/:tableToken` validating active, unrevoked cryptographic table tokens and returning active `table_sessions` + existing session orders without exposing sequential IDs.
   - Added RBAC-protected table admin listing (`GET /api/v1/tables/admin`) and QR token rotation (`POST /api/v1/tables/:id/rotate-token`) with audit logs.
2. **Backend-Authoritative Orders (`apps/api/src/modules/orders/`)**:
   - Implemented `POST /api/v1/orders` inside atomic PostgreSQL transactions with strict `Idempotency-Key` deduplication, server-side menu/customization/tax/service-charge/tip calculation, item snapshots, and Socket.IO `order:created` emission.
   - Implemented session-scoped order tracking (`GET /api/v1/orders/:id` requiring matching `X-Table-Session-Token` or restaurant staff membership, plus `GET /api/v1/orders/session/:sessionToken`).
3. **Customer QR Ordering, Responsive Polish & Tests (`apps/web/src/`)**:
   - Built `/r/:slug/t/:tableToken` (`TableOrderingPage`), upgraded `DishDetailSheet` with Add-to-Cart & kitchen notes, built slide-over `CartDrawer` with tip presets, and built live `OrderTrackingPage` (`/orders/:id`) with Socket.IO room updates and multi-order session switching.
   - Completed responsive audit across `HomePage`, `MenuPage`, `AboutPage`, `GalleryPage`, `ContactPage`, `AdminMenuPage`, `SiteHeader`, and ordering drawers/sheets.
   - Added Vitest + Supertest tests (`tables.test.ts`, `orders.test.ts`, `index.test.ts`) verifying QR token security, server pricing math, idempotent replay, customization validation, and tracking access control.

## Phase 5: Manager, Kitchen & Waiter Dashboards + Realtime — COMPLETED

**Summary of Work Completed:**
1. **Global Navbar Cart, Bottom Floating Cart Bar & Unified Cart Context (`apps/web/src/features/ordering/`)**:
   - Added persistent `CartContext` across public discovery (`/`, `/menu`) and QR table sessions (`/r/:slug/t/:tableToken`).
   - Added Navbar Cart button with live item badge in `SiteHeader`, compact bottom `FloatingCartBar`, and slide-over `GlobalCartDrawer` with table QR binding and server-verified pricing.
2. **Backend Operations & Lifecycle APIs (`apps/api/src/modules/operations/`)**:
   - Enforced `ORDER_TRANSITIONS` + `ORDER_TRANSITION_ROLE_MATRIX` (`PATCH /api/v1/operations/orders/:id/status`), strict `WAITER`/`DELIVERY` order scoping (`GET /api/v1/operations/orders`), atomic staff assignments/reassignments (`POST /api/v1/operations/orders/:id/assign`), active table session closure (`POST /api/v1/operations/sessions/:id/close`), and unavailable dish reporting (`POST /api/v1/operations/menu-items/unavailable`).
   - Added Firebase-authenticated Socket.IO room authorization (`join:staff-room` -> `manager`, `kitchen`, `waiter:{userId}`) with real-time `order:status-updated`, `order:assigned`, `table:session-closed`, and `menu:availability-changed` broadcasts.
3. **Staff Dashboards & Tests (`apps/web/src/features/operations/` & `operations.test.ts`)**:
   - Built `ManagerDashboardPage` (`/manager`), `KitchenDisplayPage` (`/kitchen`), `WaiterDashboardPage` (`/waiter`), and role-aware `StaffWorkspaceNav`.
   - Added Vitest + Supertest suite covering role-scoped queues, invalid transition guards, waiter assignment enforcement, staff assignment, session closure, unavailable-item reporting, and cross-tenant isolation.

## Phase 6: Razorpay Payments, Webhook Verification, Tips & Billing — COMPLETED

**Summary of Work Completed:**
1. **Backend Razorpay Payment Engine (`apps/api/src/modules/payments/`)**:
   - Implemented server-authoritative Razorpay order creation (`POST /api/v1/payments/create`) with optional pre-payment tip update and decoupled `order.status` vs `order.paymentStatus`.
   - Implemented timing-safe HMAC-SHA256 checkout signature verification (`POST /api/v1/payments/verify`) and checkout failure handling (`POST /api/v1/payments/fail`).
   - Implemented raw-body `X-Razorpay-Signature` HMAC verification and duplicate `webhookEventId` deduplication on `POST /api/v1/payments/webhook` covering `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`.
   - Implemented RBAC-protected tenant payment ledger (`GET /api/v1/payments/admin`) and partial/full Razorpay refunds (`POST /api/v1/payments/:paymentId/refund`), broadcasting `payment:updated` events over Socket.IO.
2. **Checkout, Receipt & Manager Refund UI (`apps/web/src/features/`)**:
   - Built `OrderPaymentPanel` on `/orders/:id` with tip adjustment, dynamic Razorpay Checkout SDK loading, retry on failed payments, and live verified receipt display.
   - Added a **Payments** ledger & refund modal tab to `ManagerDashboardPage` (`/manager`).
3. **Tests**:
   - Added Vitest + Supertest tests (`payments.test.ts`) verifying access control, tip/bill server calculation, HMAC checkout signature verification, raw-body webhook validation + deduplication, failure tracking, and manager refunds.

## Phase 7: Admin Analytics, Sales Reports & Staff Management — COMPLETED

**Summary of Work Completed:**
1. **Backend Analytics, Table CRUD & Settings (`apps/api/src/modules/analytics/`, `tables/`, `restaurants/`, `staff/`)**:
   - Implemented real PostgreSQL aggregation endpoints (`GET /api/v1/admin/analytics`) computing today's sales, total orders, active table sessions, pending kitchen/service queue, average order value, tips, refunds, daily/weekly/monthly sales trends, best-selling dishes, 24-hour peak ordering distribution, and cancelled orders.
   - Extended dining table management (`POST /api/v1/tables/admin`, `PATCH /api/v1/tables/:id`) with duplicate table number conflict protection, capacity/status editing, and 192-bit QR token generation/rotation.
   - Added `GET /api/v1/restaurants/current` and hardened `StaffService` to block non-OWNER privilege escalation and protect the last active restaurant OWNER from accidental demotion or deactivation.
2. **Admin Console UI (`/admin` — `apps/web/src/features/admin/`)**:
   - Built `AdminDashboardPage`, `AnalyticsChartsSection`, and `TableQrStandeeCard` with KPI cards, Daily/Weekly/Monthly revenue charts, 24-hour peak ordering grid, scannable client-rendered QR standees with PNG export, staff RBAC directory, CSV-exportable order/payment ledgers, and restaurant profile/tax settings.
3. **Tests**:
   - Added Vitest + Supertest suite (`apps/api/src/modules/analytics/__tests__/admin-analytics.test.ts`) verifying RBAC boundaries, query validation, table conflict checks, staff last-owner protection, and restaurant settings access control.

**Next Phase:**
- Phase 8: Expanded Testing, Security Audit & Production Hardening.
