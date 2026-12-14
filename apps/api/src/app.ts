import express, { Router } from 'express';
import { apiNotFoundHandler, errorHandler } from './middleware/error-handler.ts';
import { createSecurityMiddleware } from './middleware/security.ts';
import { auditRouter } from './modules/audit/audit.routes.ts';
import { analyticsRouter } from './modules/analytics/analytics.routes.ts';
import { authRouter } from './modules/auth/auth.routes.ts';
import { healthRouter } from './modules/health/health.routes.ts';
import { menuRouter } from './modules/menu/menu.routes.ts';
import { operationsRouter } from './modules/operations/operations.routes.ts';
import { ordersRouter } from './modules/orders/orders.routes.ts';
import { paymentsRouter } from './modules/payments/payments.routes.ts';
import { restaurantsRouter } from './modules/restaurants/restaurants.routes.ts';
import { staffRouter } from './modules/staff/staff.routes.ts';
import { tablesRouter } from './modules/tables/tables.routes.ts';
import { sendSuccess } from './utils/api-response.ts';

export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '6mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  const v1Router = Router();

  v1Router.get('/', (_req, res) => {
    sendSuccess(res, {
      name: 'DineFlow REST API',
      version: 'v1',
      status: 'operational',
    });
  });

  v1Router.use('/health', healthRouter);
  v1Router.use('/auth', authRouter);
  v1Router.use('/restaurants', restaurantsRouter);
  v1Router.use('/staff', staffRouter);
  v1Router.use('/audit-logs', auditRouter);
  v1Router.use('/admin/analytics', analyticsRouter);
  v1Router.use('/menu', menuRouter);
  v1Router.use('/tables', tablesRouter);
  v1Router.use('/orders', ordersRouter);
  v1Router.use('/operations', operationsRouter);
  v1Router.use('/payments', paymentsRouter);

  app.use('/api/v1', ...createSecurityMiddleware(), v1Router);
  app.use('/api', apiNotFoundHandler);
  app.use(errorHandler);

  return app;
}
