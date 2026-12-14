import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  type ActiveTableSessionDto,
  type OperationalOrderDto,
  type OperationalStaffMemberDto,
  type OrderStatus,
  type PaymentRecordDto,
} from '@dineflow/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  RotateCcw,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { StaffWorkspaceNav } from '../components/StaffWorkspaceNav.tsx';
import { useOperationsSocket } from '../hooks/useOperationsSocket.ts';

export function ManagerDashboardPage() {
  const qc = useQueryClient();
  const { idToken, activeMembership } = useAuth();
  const restaurantId = activeMembership?.restaurantId;

  const [tab, setTab] = useState<'orders' | 'sessions' | 'payments'>('orders');
  const [scope, setScope] = useState<'active' | 'completed'>('active');
  const [selectedWaiterByOrder, setSelectedWaiterByOrder] = useState<Record<string, string>>({});
  const [refundTarget, setRefundTarget] = useState<PaymentRecordDto | null>(null);
  const [refundRupees, setRefundRupees] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useOperationsSocket(idToken, restaurantId);

  const { data: orders = [], isLoading: ordersLoading, refetch } = useQuery({
    queryKey: ['ops-orders', restaurantId, 'manager', scope],
    enabled: Boolean(idToken && restaurantId),
    refetchInterval: 15_000,
    queryFn: () =>
      apiRequest<OperationalOrderDto[]>(`/operations/orders?scope=${scope}`, {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['ops-staff', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<OperationalStaffMemberDto[]>('/operations/staff', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['ops-sessions', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    refetchInterval: 15_000,
    queryFn: () =>
      apiRequest<ActiveTableSessionDto[]>('/operations/sessions', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: paymentsList = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ['ops-payments', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    refetchInterval: 15_000,
    queryFn: () =>
      apiRequest<PaymentRecordDto[]>('/payments/admin', {
        token: idToken!,
        restaurantId,
      }),
  });

  const waiters = useMemo(
    () =>
      staff.filter((s) => ['WAITER', 'DELIVERY', 'MANAGER', 'ADMIN', 'OWNER'].includes(s.role)),
    [staff]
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

  const assignMut = useMutation({
    mutationFn: ({ orderId, staffUserId }: { orderId: string; staffUserId: string }) =>
      apiRequest<OperationalOrderDto>(`/operations/orders/${orderId}/assign`, {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ staffUserId, assignmentRole: 'WAITER' }),
      }),
    onSuccess: (updated) => {
      setFeedback(`Assigned waiter to order ${updated.orderNumber}.`);
      void qc.invalidateQueries({ queryKey: ['ops-orders', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Assignment failed'),
  });

  const closeSessionMut = useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest(`/operations/sessions/${sessionId}/close`, {
        method: 'POST',
        token: idToken!,
        restaurantId,
      }),
    onSuccess: () => {
      setFeedback('Table session closed.');
      void qc.invalidateQueries({ queryKey: ['ops-sessions', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Unable to close session'),
  });

  const refundMut = useMutation({
    mutationFn: (params: { paymentId: string; amountPaise?: number; reason?: string }) =>
      apiRequest<PaymentRecordDto>(`/payments/${params.paymentId}/refund`, {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({
          ...(params.amountPaise ? { amountPaise: params.amountPaise } : {}),
          ...(params.reason ? { reason: params.reason } : {}),
        }),
      }),
    onSuccess: (updated) => {
      setRefundTarget(null);
      setRefundRupees('');
      setRefundReason('');
      setFeedback(`Refund processed for order ${updated.orderNumber} (${updated.status}).`);
      void qc.invalidateQueries({ queryKey: ['ops-payments', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['ops-orders', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Refund failed'),
  });

  const delayedCount = orders.filter((o) => o.isDelayed).length;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <SiteHeader restaurantName={activeMembership?.restaurantName ?? 'Royal Bistro'} />
      <StaffWorkspaceNav />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
              {activeMembership?.restaurantName} · Manager Operations
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FAF4EA] sm:text-4xl">
              Floor &amp; Order Dispatch
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'orders'
                  ? 'bg-[#F28C28] text-[#140D08]'
                  : 'border border-white/15 bg-[#1B1510] text-[#E7DCCD]'
              }`}
            >
              Orders ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('sessions')}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'sessions'
                  ? 'bg-[#F28C28] text-[#140D08]'
                  : 'border border-white/15 bg-[#1B1510] text-[#E7DCCD]'
              }`}
            >
              Active Tables ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'payments'
                  ? 'bg-[#F28C28] text-[#140D08]'
                  : 'border border-white/15 bg-[#1B1510] text-[#E7DCCD]'
              }`}
            >
              Payments ({paymentsList.length})
            </button>
            <button
              type="button"
              onClick={() => void refetch()}
              aria-label="Refresh floor board"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#1B1510] text-[#E7DCCD] hover:border-[#F28C28]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {delayedCount > 0 && (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>{delayedCount}</strong> active{' '}
              {delayedCount === 1 ? 'order has' : 'orders have'} exceeded 20 minutes elapsed time.
            </span>
          </div>
        )}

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

        {tab === 'orders' ? (
          <section className="mt-6">
            <div className="mb-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScope('active')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  scope === 'active'
                    ? 'bg-white/12 text-[#FAF4EA]'
                    : 'text-[#8D7D6D] hover:text-[#FAF4EA]'
                }`}
              >
                Active Queue
              </button>
              <button
                type="button"
                onClick={() => setScope('completed')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  scope === 'completed'
                    ? 'bg-white/12 text-[#FAF4EA]'
                    : 'text-[#8D7D6D] hover:text-[#FAF4EA]'
                }`}
              >
                Completed &amp; Cancelled
              </button>
            </div>

            {ordersLoading ? (
              <p className="text-sm text-[#B8A898]">Loading incoming orders...</p>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1B1510]/80 p-10 text-center text-sm text-[#B8A898]">
                No {scope} orders right now. New QR table orders appear here automatically.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {orders.map((order) => {
                  const activeAssignment = order.assignments.find((a) => a.status === 'ACTIVE');
                  const chosenWaiterId =
                    selectedWaiterByOrder[order.id] ?? activeAssignment?.staffUserId ?? waiters[0]?.userId ?? '';

                  return (
                    <article
                      key={order.id}
                      className={`flex flex-col justify-between rounded-2xl border p-5 ${
                        order.isDelayed
                          ? 'border-amber-500/50 bg-[#261910]/90'
                          : 'border-white/10 bg-[#1B1510]/85'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F28C28]">
                              {order.tableNumber ? `Table ${order.tableNumber}` : order.orderType}
                              {order.tableLabel ? ` · ${order.tableLabel}` : ''}
                            </p>
                            <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#FAF4EA]">
                              {order.orderNumber}
                            </h2>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#120D0A] px-2.5 py-1 text-xs tabular-nums text-[#D4C3B0]">
                              <Clock className="h-3 w-3 text-[#F28C28]" />
                              {order.elapsedMinutes}m
                            </span>
                            <span className="rounded-lg border border-[#F28C28]/40 bg-[#F28C28]/15 px-2.5 py-1 text-xs font-semibold text-[#F28C28]">
                              {order.status}
                            </span>
                          </div>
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
                              <span className="shrink-0 tabular-nums text-[#B8A898]">
                                {formatPaiseToINR(item.lineTotalPaise)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {order.specialInstructions && (
                          <p className="mt-3 rounded-xl bg-[#120D0A] px-3 py-2 text-xs italic text-[#D4C3B0]">
                            Note: {order.specialInstructions}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                        <div className="flex items-center justify-between text-xs text-[#B8A898]">
                          <span>
                            Total:{' '}
                            <strong className="tabular-nums text-[#FAF4EA]">
                              {formatPaiseToINR(order.totalPaise)}
                            </strong>{' '}
                            · Payment: {order.paymentStatus}
                          </span>
                          {activeAssignment && (
                            <span className="text-emerald-300">
                              <UserCheck className="mr-1 inline h-3.5 w-3.5" />
                              {activeAssignment.staffName ?? activeAssignment.staffEmail}
                            </span>
                          )}
                        </div>

                        {scope === 'active' && (
                          <>
                            {/* Waiter Assignment */}
                            {waiters.length > 0 && (
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <select
                                  value={chosenWaiterId}
                                  onChange={(e) =>
                                    setSelectedWaiterByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  aria-label={`Select waiter for ${order.orderNumber}`}
                                  className="min-h-[40px] flex-1 rounded-xl border border-white/12 bg-[#120D0A] px-3 py-1.5 text-xs text-[#FAF4EA]"
                                >
                                  {waiters.map((w) => (
                                    <option key={w.userId} value={w.userId}>
                                      {w.displayName ?? w.email} ({w.role})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={!chosenWaiterId || assignMut.isPending}
                                  onClick={() =>
                                    assignMut.mutate({
                                      orderId: order.id,
                                      staffUserId: chosenWaiterId,
                                    })
                                  }
                                  className="min-h-[40px] shrink-0 rounded-xl border border-[#F28C28]/40 bg-[#251A11] px-3.5 py-1.5 text-xs font-semibold text-[#F28C28] hover:bg-[#F28C28] hover:text-[#140D08] whitespace-nowrap"
                                >
                                  {activeAssignment ? 'Reassign Waiter' : 'Assign Waiter'}
                                </button>
                              </div>
                            )}

                            {/* Lifecycle Actions */}
                            <div className="flex flex-wrap gap-2">
                              {order.status === 'PENDING' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    statusMut.mutate({ orderId: order.id, status: 'CONFIRMED' })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#F28C28] px-4 py-1.5 text-xs font-semibold text-[#140D08]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Confirm to Kitchen
                                </button>
                              )}
                              {order.status === 'CONFIRMED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    statusMut.mutate({ orderId: order.id, status: 'PREPARING' })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#F28C28] px-4 py-1.5 text-xs font-semibold text-[#140D08]"
                                >
                                  Start Preparing
                                </button>
                              )}
                              {(order.status === 'READY' || order.status === 'ASSIGNED') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    statusMut.mutate({ orderId: order.id, status: 'SERVED' })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-[#0F1710]"
                                >
                                  Mark Served
                                </button>
                              )}
                              {order.status === 'SERVED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    statusMut.mutate({ orderId: order.id, status: 'COMPLETED' })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-[#0F1710]"
                                >
                                  Complete Order
                                </button>
                              )}
                              {['PENDING', 'CONFIRMED', 'PREPARING'].includes(order.status) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    statusMut.mutate({ orderId: order.id, status: 'CANCELLED' })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-red-400/35 px-3.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancel
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : tab === 'sessions' ? (
          <section className="mt-6">
            {sessionsLoading ? (
              <p className="text-sm text-[#B8A898]">Loading active table sessions...</p>
            ) : sessions.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1B1510]/80 p-10 text-center text-sm text-[#B8A898]">
                No active dining table sessions currently open.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#1B1510]/85 p-5"
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F28C28]">
                        Table {s.tableNumber}
                        {s.tableLabel ? ` · ${s.tableLabel}` : ''}
                      </p>
                      <p className="mt-2 flex items-center gap-2 text-sm text-[#E7DCCD]">
                        <Users className="h-4 w-4 text-[#B8A898]" />
                        <span>
                          {s.guestCount} guests · {s.orderCount}{' '}
                          {s.orderCount === 1 ? 'order' : 'orders'}
                        </span>
                      </p>
                      <p className="mt-1 text-base font-semibold tabular-nums text-[#FAF4EA]">
                        Running Bill: {formatPaiseToINR(s.totalAmountPaise)}
                      </p>
                      <p className="mt-1 text-xs text-[#8D7D6D]">
                        Started{' '}
                        {new Date(s.startedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={closeSessionMut.isPending}
                      onClick={() => closeSessionMut.mutate(s.id)}
                      className="mt-4 min-h-[40px] rounded-full border border-white/15 bg-[#120D0A] px-4 py-2 text-xs font-semibold text-[#E7DCCD] hover:border-[#F28C28] hover:text-[#F28C28]"
                    >
                      Close Table Session
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="mt-6">
            {paymentsLoading ? (
              <p className="text-sm text-[#B8A898]">Loading payment ledger...</p>
            ) : paymentsList.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1B1510]/80 p-10 text-center text-sm text-[#B8A898]">
                No payments recorded yet. Payments processed via Razorpay will appear here live.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {paymentsList.map((p) => {
                  const refundablePaise = Math.max(0, p.amountPaise - p.refundedPaise);
                  const canRefund =
                    (p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED') &&
                    refundablePaise > 0 &&
                    Boolean(p.razorpayPaymentId);

                  return (
                    <article
                      key={p.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#1B1510]/85 p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F28C28]">
                              {p.tableNumber ? `Table ${p.tableNumber}` : 'Order'} · {p.orderNumber}
                            </p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-[#FAF4EA]">
                              {formatPaiseToINR(p.amountPaise)}
                            </p>
                          </div>
                          <span
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                              p.status === 'PAID'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : p.status === 'FAILED'
                                  ? 'border-red-400/40 bg-red-500/15 text-red-200'
                                  : p.status === 'REFUNDED' || p.status === 'PARTIALLY_REFUNDED'
                                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                    : 'border-white/15 bg-[#120D0A] text-[#E7DCCD]'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-[#B8A898]">
                          {p.tipPaise > 0 && (
                            <p>Tip Included: {formatPaiseToINR(p.tipPaise)}</p>
                          )}
                          {p.refundedPaise > 0 && (
                            <p className="text-amber-300">
                              Refunded: {formatPaiseToINR(p.refundedPaise)}
                            </p>
                          )}
                          {p.razorpayPaymentId && (
                            <p className="font-mono text-[11px] text-[#8D7D6D]">
                              Payment ID: {p.razorpayPaymentId}
                            </p>
                          )}
                          {p.failureReason && (
                            <p className="text-red-300">Reason: {p.failureReason}</p>
                          )}
                          <p className="text-[11px] text-[#8D7D6D]">
                            {p.paidAt
                              ? `Paid ${new Date(p.paidAt).toLocaleString()}`
                              : `Initiated ${new Date(p.createdAt).toLocaleString()}`}
                          </p>
                        </div>
                      </div>

                      {canRefund && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTarget(p);
                            setRefundRupees((refundablePaise / 100).toFixed(2));
                            setRefundReason('');
                          }}
                          className="mt-4 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-amber-400/40 bg-[#251A11] px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-[#F28C28] hover:text-[#140D08]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Issue Refund (Max {formatPaiseToINR(refundablePaise)})</span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Refund Modal */}
        {refundTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const paise = Math.round(Number(refundRupees) * 100);
                if (!Number.isFinite(paise) || paise < 100) return;
                refundMut.mutate({
                  paymentId: refundTarget.id,
                  amountPaise: paise,
                  reason: refundReason.trim() || undefined,
                });
              }}
              className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#19130F] p-6"
            >
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#F28C28]" />
                <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
                  Refund {refundTarget.orderNumber}
                </h2>
              </div>
              <p className="text-xs text-[#B8A898]">
                Remaining refundable balance:{' '}
                <strong className="text-[#FAF4EA]">
                  {formatPaiseToINR(refundTarget.amountPaise - refundTarget.refundedPaise)}
                </strong>
              </p>

              <div>
                <label className="block text-xs text-[#D4C3B0]">Refund Amount (INR ₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={((refundTarget.amountPaise - refundTarget.refundedPaise) / 100).toFixed(2)}
                  required
                  value={refundRupees}
                  onChange={(e) => setRefundRupees(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm tabular-nums text-[#FAF4EA]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#D4C3B0]">Reason (optional)</label>
                <input
                  type="text"
                  maxLength={300}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Guest request, kitchen delay, or item unavailable"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-[#E7DCCD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refundMut.isPending}
                  className="rounded-full bg-[#F28C28] px-5 py-2 text-xs font-semibold text-[#140D08]"
                >
                  {refundMut.isPending ? 'Refunding...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
