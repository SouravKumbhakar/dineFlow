import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { UserRole } from '../../../../packages/shared/src/index.ts';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { AuthService } from '../modules/auth/auth.service.ts';
import type { AuthenticatedMembershipDto, DbUserRecord } from '../modules/auth/auth.types.ts';
import { sendError } from '../utils/api-response.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  authUser?: DbUserRecord;
  memberships?: AuthenticatedMembershipDto[];
  tenant?: AuthenticatedMembershipDto;
}

const authService = new AuthService();

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication token is required');
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication token is missing');
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      sendError(res, 401, 'INVALID_TOKEN', 'Authenticated account must include a verified email');
      return;
    }

    req.user = decoded;
    const synced = await authService.authenticateAndSync({
      uid: decoded.uid,
      email: decoded.email,
      displayName: typeof decoded.name === 'string' ? decoded.name : null,
      avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
    });

    req.authUser = synced.user;
    req.memberships = synced.memberships;
    next();
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      const appErr = error as { statusCode: number; code: string; message: string };
      sendError(res, appErr.statusCode, appErr.code, appErr.message);
      return;
    }
    console.error('Authentication verification failed:', error);
    sendError(res, 401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    if (decoded.email) {
      const synced = await authService.authenticateAndSync({
        uid: decoded.uid,
        email: decoded.email,
        displayName: typeof decoded.name === 'string' ? decoded.name : null,
        avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
      });
      req.authUser = synced.user;
      req.memberships = synced.memberships;
    }
  } catch {
    // Ignore invalid optional token and continue as public visitor
  }
  next();
}

export function resolveTenant(req: AuthRequest, res: Response, next: NextFunction): void {
  const memberships = req.memberships ?? [];
  const requestedRestaurantId = req.header('X-Restaurant-Id')?.trim();

  if (requestedRestaurantId) {
    const matched = memberships.find((m) => m.restaurantId === requestedRestaurantId);
    if (!matched) {
      sendError(
        res,
        403,
        'TENANT_ACCESS_DENIED',
        'You do not have active access to the requested restaurant'
      );
      return;
    }
    req.tenant = matched;
    next();
    return;
  }

  if (memberships.length === 0) {
    sendError(
      res,
      403,
      'NO_TENANT_MEMBERSHIP',
      'No active restaurant membership is associated with this account'
    );
    return;
  }

  req.tenant = memberships[0];
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      sendError(res, 401, 'UNAUTHORIZED', 'Authentication is required');
      return;
    }

    if (allowedRoles.includes('SUPER_ADMIN') && req.authUser.isPlatformSuperAdmin) {
      next();
      return;
    }

    if (!req.tenant) {
      sendError(res, 403, 'TENANT_CONTEXT_REQUIRED', 'Restaurant membership context is required');
      return;
    }

    if (!allowedRoles.includes(req.tenant.role)) {
      sendError(
        res,
        403,
        'FORBIDDEN',
        `Role ${req.tenant.role} is not permitted to perform this action`
      );
      return;
    }

    next();
  };
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser?.isPlatformSuperAdmin) {
    sendError(res, 403, 'SUPER_ADMIN_REQUIRED', 'Platform Super Admin privileges are required');
    return;
  }
  next();
}
