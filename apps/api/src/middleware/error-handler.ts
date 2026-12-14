import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, sendError } from '../utils/api-response.ts';

export function apiNotFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, 'VALIDATION_ERROR', err.issues[0]?.message ?? 'Invalid request input', {
      issues: err.issues,
    });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    sendError(res, 403, 'CORS_FORBIDDEN', 'Origin not allowed');
    return;
  }

  console.error('Unhandled API error:', err);
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}
