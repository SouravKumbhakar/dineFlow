import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  type MenuItemDto,
  type OperationalOrderDto,
  type OrderStatus,
} from '@dineflow/shared';
import { CheckCircle2, Clock, ConciergeBell } from 'lucide-react';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { StaffWorkspaceNav } from '../components/StaffWorkspaceNav.tsx';
import { useOperationsSocket } from '../hooks/useOperationsSocket.ts';

export function WaiterDashboardPage() {
  const qc = useQueryClient();
  const { idToken, activeMembership } = useAuth();
  const restaurantId = activeMembership?.restaurantId;
  const [feedback, setFeedback] = useState<string | null>(null);
  const [soldOutItemId, setSoldOutItemId] = useState('');

  useOperationsSocket(idToken, restaurantId);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['ops-orders', restaurantId, 'waiter'],
    enabled: Boolean(idToken && restaurantId),
    refetchInterval: 12_000,
    queryFn: () =>
      apiRequest<OperationalOrderDto[]>('/operations/orders?scope=active', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['admin-items', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<MenuItemDto[]>('/menu/items?limit=100', {
        token: idToken!,
        restaurantId,
      }),
  });

  const availableItems = useMemo(
    () => menuItems.filter((item) => !item.isArchived && item.isAvailable),
    [menuItems]
  );

  const statusMut = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiRequest<OperationalOrderDto>(`/operations/orders/${orderId}/status`, {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ status }),
      }),
    onSuccess: (updated) => {
      setFeedback(`Order ${updated.orderNumber} updated to ${updated.status}.`);
      void qc.invalidateQueries({ queryKey: ['ops-orders', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Status update failed'),
  });

  const markUnavailableMut = useMutation({
    mutationFn: (menuItemId: string) =>
      apiRequest<{ id: string; name: string }>('/operations/menu-items/unavailable', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ menuItemId, reason: 'Reported unavailable by Waiter' }),
      }),
    onSuccess: (res) => {
      setSoldOutItemId('');
      setFeedback(`${res.name} flagged unavailable.`);
      void qc.invalidateQueries({ queryKey: ['admin-items', restaurantId] });
    },
  });

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <SiteHeader restaurantName={activeMembership?.restaurantName ?? 'Royal Bistro'} />
      <StaffWorkspaceNav />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
              {activeMembership?.restaurantName} · Table Service
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FAF4EA] sm:text-4xl">
              Assigned Service Queue
            </h1>
            <p className="mt-1 text-xs text-[#B8A898]">
              Showing orders assigned to you for floor delivery and table service.
            </p>
          </div>

          {availableItems.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={soldOutItemId}
                onChange={(e) => setSoldOutItemId(e.target.value)}
                aria-label="Report unavailable dish"
                className="min-h-[40px] rounded-xl border border-white/12 bg-[#1A1410] px-3 py-2 text-xs text-[#FAF4EA]"
              >
                <option value="">Report unavailable item...</option>
                {availableItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!soldOutItemId || markUnavailableMut.isPending}
                onClick={() => soldOutItemId && markUnavailableMut.mutate(soldOutItemId)}
                className="min-h-[40px] rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 disabled:opacity-40 whitespace-nowrap"
              >
                Flag Unavailable
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="mt-5 flex items-center justify-between rounded-xl border border-[#F28C28]/40 bg-[#261A10] px-4 py-3 text-sm text-[#FAF4EA]">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs text-[#B8A898] hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {isLoading ? (
          <p className="mt-8 text-sm text-[#B8A898]">Loading assigned service orders...</p>
        ) : orders.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#1B1510]/80 p-12 text-center">
            <ConciergeBell className="mx-auto h-8 w-8 text-[#F28C28]/70" />
            <p className="mt-3 font-serif text-xl text-[#FAF4EA]">No orders assigned yet</p>
            <p className="mt-1 text-xs text-[#B8A898]">
              When the manager assigns a table order to you, it will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {orders.map((order) => (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#1B1510]/85 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F28C28]">
                        {order.tableNumber ? `Table ${order.tableNumber}` : order.orderType}
                        {order.tableLabel ? ` · ${order.tableLabel}` : ''}
                      </p>
                      <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#FAF4EA]">
                        {order.orderNumber}
                      </h2>
                    </div>

                    <span className="rounded-lg border border-[#F28C28]/40 bg-[#F28C28]/15 px-2.5 py-1 text-xs font-semibold text-[#F28C28]">
                      {order.status}
                    </span>
                  </div>

                  <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-sm">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-3">
                        <span className="text-[#FAF4EA]">
                          <strong className="mr-1.5 tabular-nums text-[#F28C28]">
                            {item.quantity}x
                          </strong>
                          {item.itemNameSnapshot}
                        </span>
                        <span className="tabular-nums text-[#B8A898]">
                          {formatPaiseToINR(item.lineTotalPaise)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-3 flex items-center gap-1.5 text-xs text-[#8D7D6D]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{order.elapsedMinutes} mins since order placed</span>
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
                  {(order.status === 'READY' || order.status === 'ASSIGNED') && (
                    <button
                      type="button"
                      disabled={statusMut.isPending}
                      onClick={() => statusMut.mutate({ orderId: order.id, status: 'SERVED' })}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#F28C28] px-4 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Served at Table
                    </button>
                  )}

                  {order.status === 'SERVED' && (
                    <button
                      type="button"
                      disabled={statusMut.isPending}
                      onClick={() => statusMut.mutate({ orderId: order.id, status: 'COMPLETED' })}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#0F1710]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete Service
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
