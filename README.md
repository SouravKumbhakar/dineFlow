# DineFlow

**DineFlow** is a scalable, multi-tenant restaurant and hotel dining management platform debuting with **Royal Bistro**.

## Architecture

DineFlow uses a modular monolith layout:

- `apps/web/` — React, TypeScript, Vite, Tailwind CSS v4, shadcn/ui primitives, React Router, TanStack Query
- `apps/api/` — Express, TypeScript, modular feature folders (`routes`, `controller`, `service`, `repository`, `types`), Zod validation, Socket.IO
- `packages/shared/` — Shared constants, role/order/payment enums, Zod schemas, and currency helpers (`@dineflow/shared`)
- `src/db/` — Drizzle ORM PostgreSQL schema, Drizzle Kit config, and `pg.Pool` connection pool
- `src/lib/` — Firebase Authentication client/admin setup and UI helpers
- `server.ts` — Unified HTTP + Socket.IO + Vite/Static entrypoint on port `3000`

> **Database & Auth Note**: In this Cloud SQL environment, PostgreSQL is managed via Cloud SQL using **Drizzle ORM** (`drizzle-orm` + `pg`) and **Firebase Authentication** (`firebase` + `firebase-admin`), configured with `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD`. A `docker-compose.yml` file is included for local PostgreSQL 16 + Redis 7 development.

## Windows PowerShell Commands (Local Setup & Start)

```powershell
# 1. Copy environment template and fill in your local PostgreSQL / service credentials
Copy-Item .env.example .env

# 2. (Optional) Start local PostgreSQL 16 & Redis 7 containers with Docker Desktop
docker compose up -d

# 3. Install dependencies
npm install

# 4. Push database schema & seed Royal Bistro (when running against local Postgres)
npm run db:push
npm run db:seed

# 5. Run TypeScript typecheck & tests
npm run lint
npm test

# 6. Start the full-stack development server (Frontend + API + Socket.IO on port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser, or verify the API health endpoint at `http://localhost:3000/api/v1/health`.

## Production Build Commands

```powershell
npm run build
npm run start
```

## Implemented Workflows (Phases 1–7)

- Public website, dark-amber parallax menu discovery, navbar cart & bottom quick-cart modal (`/`, `/menu`, `/about`, `/gallery`, `/contact`)
- Admin Analytics & Revenue Reports, scannable Table QR generator, Staff & Role access control, CSV order/payment history, and Restaurant Settings (`/admin`)
- Admin menu, category & table QR management (`/admin/menu`)
- Guest QR table ordering & active sessions (`/r/:slug/t/:tableToken`)
- Live order tracking, Razorpay checkout, tips, webhooks & manager refunds (`/orders/:id`, `/manager`, `/api/v1/payments/webhook`)
- Realtime Manager Desk (`/manager`), Kitchen Display System (`/kitchen`), and Waiter Service (`/waiter`) with Socket.IO updates

