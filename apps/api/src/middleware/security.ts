import type { RequestHandler } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { isAllowedRequestOrigin } from '../config/cors.ts';
import { getAllowedOrigins } from '../config/env.ts';

export function createSecurityMiddleware(): RequestHandler[] {
  const allowedOrigins = getAllowedOrigins();

  const helmetMiddleware = helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: false,
  });

  const corsMiddleware = cors((req, callback) => {
    const origin = req.headers.origin;
    if (!isAllowedRequestOrigin(origin, req.headers, allowedOrigins)) {
      callback(new Error('Origin not allowed by CORS'));
      return;
    }

    callback(null, {
      origin: origin || true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Idempotency-Key',
        'X-Requested-With',
        'X-Restaurant-Id',
        'X-Table-Session-Token',
        'X-Razorpay-Signature',
        'X-Razorpay-Event-Id',
      ],
    });
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again shortly.',
      },
    },
  });

  return [helmetMiddleware, corsMiddleware, apiLimiter];
}
