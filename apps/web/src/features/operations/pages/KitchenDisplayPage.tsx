import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MenuItemDto, OperationalOrderDto, OrderStatus } from '@dineflow/shared';
import { AlertTriangle, ChefHat, Clock, Flame, CheckCircle2 } from 'lucide-react';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { StaffWorkspaceNav } from '../components/StaffWorkspaceNav.tsx';
import { useOperationsSocket } from '../hooks/useOperationsSocket.ts';

export function KitchenDisplayPage() {
  const qc = useQueryClient();
  const { idToken, activeMembership } = useAuth();
  const restaurantId = activeMembership?.restaurantId;
  const [feedback, setFeedback] = useState<string | null>(null);
  const [soldOutItemId, setSoldOutItemId] = useState('');

  useOperationsSocket(idToken, restaurantId);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['ops-orders', restaurantId, 'kitchen'],
    enabled: Boolean(idToken && restaurantId),
    refetchInterval: 10_000,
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
      apiRequest<MenuItemDto[]>('/menu/admin/items', {
        token: idToken!,
        restaurantId,
      }),
  });

  const availableItems = useMemo(
    () => menuItems.filter((item) => !item.isArchived && item.isAvailable),
    [menuItems]
  );

  const transitionMut = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiRequest<OperationalOrderDto>(`/operations/orders/${orderId}/status`, {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ status }),
      }),
    onSuccess: (updated) => {
      setFeedback(`Ticket ${updated.orderNumber} moved to ${updated.status}.`);
      void qc.invalidateQueries({ queryKey: ['ops-orders', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Unable to update ticket'),
  });

  const markUnavailableMut = useMutation({
    mutationFn: (menuItemId: string) =>
      apiRequest<{ id: string; name: string }>('/operations/menu-items/unavailable', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ menuItemId, reason: 'Marked unavailable by Kitchen' }),
      }),
    onSuccess: (res) => {
      setSoldOutItemId('');
      setFeedback(`${res.name} marked as Sold Out.`);
      void qc.invalidateQueries({ queryKey: ['admin-items', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['public-menu'] });
    },
  });

  const confirmedTickets = orders.filter((o) => o.status === 'CONFIRMED');
  const preparingTickets = orders.filter((o) => o.status === 'PREPARING');
  const readyTickets = orders.filter((o) => o.status === 'READY' || o.status === 'ASSIGNED');

  const columns: Array<{
    title: string;
    subtitle: string;
    tickets: OperationalOrderDto[];
    nextStatus?: OrderStatus;
    actionLabel?: string;
    accent: string;
  }> = [
    {
      title: 'Confirmed Queue',
      subtitle: 'Ready to fire on hearth',
      tickets: confirmedTickets,
      nextStatus: 'PREPARING',
      actionLabel: 'Start Preparing',
      accent: 'border-[#F28C28]/40',
    },
    {
      title: 'Preparing Now',
      subtitle: 'In active kitchen prep',
      tickets: preparingTickets,
      nextStatus: 'READY',
      actionLabel: 'Mark Ready',
      accent: 'border-amber-400/50',
    },
    {
      title: 'Ready at Pass',
      subtitle: 'Awaiting waiter pickup',
      tickets: readyTickets,
      accent: 'border-emerald-500/40',
    },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <SiteHeader restaurantName={activeMembership?.restaurantName ?? 'Royal Bistro'} />
      <StaffWorkspaceNav />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
              Kitchen Display System (KDS)
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FAF4EA] sm:text-4xl">
              Live Kitchen Pass
            </h1>
          </div>

          {availableItems.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={soldOutItemId}
                onChange={(e) => setSoldOutItemId(e.target.value)}
                aria-label="Mark dish sold out"
                className="min-h-[40px] rounded-xl border border-white/12 bg-[#1A1410] px-3 py-2 text-xs text-[#FAF4EA]"
              >
                <option value="">Mark dish unavailable (86)...</option>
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
                className="min-h-[40px] rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-200 disabled:opacity-40 whitespace-nowrap"
              >
                Mark Sold Out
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
          <p className="mt-8 text-sm text-[#B8A898]">Loading kitchen tickets...</p>
        ) : (
          <div className="mt-7 grid gap-6 lg:grid-cols-3">
            {columns.map((col) => (
              <section
                key={col.title}
                className="rounded-2xl border border-white/10 bg-[#17120E]/90 p-4"
              >
                <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                      {col.title}
                    </h2>
                    <p className="text-xs text-[#8D7D6D]">{col.subtitle}</p>
                  </div>
                  <span className="flex h-7 min-w-[28px] items-center justify-center rounded-full bg-white/10 px-2 text-xs font-bold tabular-nums text-[#FAF4EA]">
                    {col.tickets.length}
                  </span>
                </div>

                {col.tickets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 py-10 text-center text-xs text-[#8D7D6D]">
                    <ChefHat className="mx-auto mb-2 h-5 w-5 opacity-60" />
                    No tickets here
                  </div>
                ) : (
                  <div className="space-y-3">
                    {col.tickets.map((ticket) => (
                      <article
                        key={ticket.id}
                        className={`rounded-xl border bg-[#1F1812] p-4 ${col.accent}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[#F28C28]">
                              {ticket.tableNumber ? `Table ${ticket.tableNumber}` : ticket.orderType}
                            </p>
                            <h3 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                              {ticket.orderNumber}
                            </h3>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold tabular-nums ${
                              ticket.isDelayed
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-white/5 text-[#D4C3B0]'
                            }`}
                          >
                            {ticket.isDelayed ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {ticket.elapsedMinutes}m
                          </span>
                        </div>

                        <ul className="mt-3 space-y-2 border-t border-white/10 pt-3 text-sm">
                          {ticket.items.map((item) => (
                            <li key={item.id}>
                              <p className="font-medium text-[#FAF4EA]">
                                <span className="mr-1.5 tabular-nums text-[#F28C28]">
                                  {item.quantity}x
                                </span>
                                {item.itemNameSnapshot}
                              </p>
                              {item.customizationsSnapshot.length > 0 && (
                                <p className="text-xs text-[#B8A898]">
                                  {item.customizationsSnapshot
                                    .map((c) => c.optionLabel)
                                    .join(' · ')}
                                </p>
                              )}
                              {item.specialInstructions && (
                                <p className="text-xs italic text-amber-300">
                                  {item.specialInstructions}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>

                        {ticket.specialInstructions && (
                          <div className="mt-3 rounded-lg bg-[#140F0B] px-3 py-2 text-xs italic text-amber-200">
                            Table Note: {ticket.specialInstructions}
                          </div>
                        )}

                        {col.nextStatus && col.actionLabel && (
                          <button
                            type="button"
                            disabled={transitionMut.isPending}
                            onClick={() =>
                              transitionMut.mutate({
                                orderId: ticket.id,
                                status: col.nextStatus!,
                              })
                            }
                            className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#F28C28] px-4 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B]"
                          >
                            {col.nextStatus === 'PREPARING' ? (
                              <Flame className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>{col.actionLabel}</span>
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
