import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';

export function useOperationsSocket(idToken: string | null, restaurantId?: string) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!idToken || !restaurantId) return;

    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      socket.emit('join:staff-room', { token: idToken, restaurantId });
    });

    const refreshAll = () => {
      void qc.invalidateQueries({ queryKey: ['ops-orders', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['ops-sessions', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['ops-payments', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['admin-items', restaurantId] });
    };

    socket.on('order:created', refreshAll);
    socket.on('order:status-updated', refreshAll);
    socket.on('order:assigned', refreshAll);
    socket.on('table:session-closed', refreshAll);
    socket.on('menu:availability-changed', refreshAll);
    socket.on('payment:updated', refreshAll);

    return () => {
      socket.disconnect();
    };
  }, [idToken, qc, restaurantId]);
}
