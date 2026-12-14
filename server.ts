import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './apps/api/src/app.ts';
import { env } from './apps/api/src/config/env.ts';
import { initSocketServer } from './apps/api/src/socket/index.ts';

async function startServer(): Promise<void> {
  const app = createApiApp();
  const httpServer = createServer(app);

  initSocketServer(httpServer);

  const uploadsDir = path.resolve(process.cwd(), 'public/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  if (env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res, next) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  const port = env.PORT;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`DineFlow server listening on http://0.0.0.0:${port} (${env.NODE_ENV})`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start DineFlow server:', error);
  process.exit(1);
});
