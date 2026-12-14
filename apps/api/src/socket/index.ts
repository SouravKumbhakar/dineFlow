import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { isAllowedRequestOrigin } from '../config/cors.ts';
import { getAllowedOrigins } from '../config/env.ts';
import { AuthService } from '../modules/auth/auth.service.ts';
import { TablesRepository } from '../modules/tables/tables.repository.ts';

let ioInstance: SocketIOServer | null = null;
const tablesRepo = new TablesRepository();
const authService = new AuthService();

export function getTenantRoom(
  restaurantId: string,
  channel: 'manager' | 'kitchen' | 'waiter' | 'table',
  suffix?: string
): string {
  return suffix
    ? `restaurant:${restaurantId}:${channel}:${suffix}`
    : `restaurant:${restaurantId}:${channel}`;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = getAllowedOrigins();

  ioInstance = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: (req, callback) => {
      const origin = req.headers.origin;
      if (!isAllowedRequestOrigin(origin, req.headers, allowedOrigins)) {
        callback(new Error('Origin not allowed by Socket.IO CORS'));
        return;
      }
      callback(null, {
        origin: origin || true,
        credentials: true,
      });
    },
  });

  ioInstance.on('connection', (socket) => {
    socket.on('ping:health', (ack?: (payload: { ok: boolean; timestamp: string }) => void) => {
      if (typeof ack === 'function') {
        ack({ ok: true, timestamp: new Date().toISOString() });
      }
    });

    socket.on(
      'join:table-session',
      async (
        payload: { sessionToken?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          const token = typeof payload?.sessionToken === 'string' ? payload.sessionToken.trim() : '';
          if (token.length < 8) {
            ack?.({ ok: false, error: 'Invalid session token' });
            return;
          }
          const matched = await tablesRepo.findSessionRoomByToken(token);
          if (!matched) {
            ack?.({ ok: false, error: 'Table session not found' });
            return;
          }
          await socket.join(getTenantRoom(matched.restaurantId, 'table', matched.sessionId));
          ack?.({ ok: true });
        } catch {
          ack?.({ ok: false, error: 'Unable to join table session room' });
        }
      }
    );

    socket.on(
      'join:staff-room',
      async (
        payload: { token?: string; restaurantId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          const token = typeof payload?.token === 'string' ? payload.token.trim() : '';
          if (!token) {
            ack?.({ ok: false, error: 'Authentication token required' });
            return;
          }
          const decoded = await adminAuth.verifyIdToken(token);
          if (!decoded.email) {
            ack?.({ ok: false, error: 'Verified email required' });
            return;
          }

          const synced = await authService.authenticateAndSync({
            uid: decoded.uid,
            email: decoded.email,
            displayName: typeof decoded.name === 'string' ? decoded.name : null,
            avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
          });

          const targetRestaurantId =
            typeof payload?.restaurantId === 'string' && payload.restaurantId.trim()
              ? payload.restaurantId.trim()
              : synced.memberships[0]?.restaurantId;

          const membership = synced.memberships.find(
            (m) => m.restaurantId === targetRestaurantId && m.isActive
          );
          if (!membership) {
            ack?.({ ok: false, error: 'No active restaurant membership found' });
            return;
          }

          if (['OWNER', 'ADMIN', 'MANAGER'].includes(membership.role)) {
            await socket.join(getTenantRoom(membership.restaurantId, 'manager'));
            await socket.join(getTenantRoom(membership.restaurantId, 'kitchen'));
          } else if (membership.role === 'KITCHEN') {
            await socket.join(getTenantRoom(membership.restaurantId, 'kitchen'));
          } else if (membership.role === 'WAITER' || membership.role === 'DELIVERY') {
            await socket.join(getTenantRoom(membership.restaurantId, 'waiter', synced.user.id));
          } else {
            ack?.({ ok: false, error: 'Staff role required' });
            return;
          }

          ack?.({ ok: true });
        } catch {
          ack?.({ ok: false, error: 'Unable to authenticate staff socket room' });
        }
      }
    );
  });

  return ioInstance;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}
