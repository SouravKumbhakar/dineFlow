import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  SQL_HOST: z.string().optional(),
  SQL_DB_NAME: z.string().optional(),
  SQL_USER: z.string().optional(),
  SQL_PASSWORD: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.issues);
  throw new Error('Environment validation failed');
}

export const env = parsed.data;

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
  if (env.APP_URL && env.APP_URL !== 'MY_APP_URL') {
    const cleanAppUrl = env.APP_URL.replace(/\/$/, '');
    origins.add(cleanAppUrl);
    if (cleanAppUrl.includes('://ais-dev-')) {
      origins.add(cleanAppUrl.replace('://ais-dev-', '://ais-pre-'));
    } else if (cleanAppUrl.includes('://ais-pre-')) {
      origins.add(cleanAppUrl.replace('://ais-pre-', '://ais-dev-'));
    }
  }
  if (env.CORS_ORIGIN) {
    for (const item of env.CORS_ORIGIN.split(',')) {
      const trimmed = item.trim().replace(/\/$/, '');
      if (trimmed) {
        origins.add(trimmed);
      }
    }
  }
  return Array.from(origins);
}

