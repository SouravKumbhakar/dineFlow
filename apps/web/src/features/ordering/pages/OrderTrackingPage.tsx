import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  type OrderDto,
  type OrderStatus,
  type TableSessionOrdersDto,
} from '@dineflow/shared';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  PlusCircle,
  Receipt,
  Utensils,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { OrderPaymentPanel } from '@web/features/payments/components/OrderPaymentPanel.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { loadOrderSessionContext, saveOrderSessionContext } from '../context/CartContext.tsx';

const TRACKING_STEPS: Array<{ status: OrderStatus; label: string; caption: string }> = [
  { status: 'PENDING', label: 'Received', caption: 'Sent to table queue' },
  { status: 'CONFIRMED', label: 'Confirmed', caption: 'Manager approved' },
  { status: 'PREPARING', label: 'Preparing', caption: 'Cooking in kitchen' },
  { status: 'READY', label: 'Ready', caption: 'Ready at pass' },
  { status: 'SERVED', label: 'Served', caption: 'Delivered to table' },
  { status: 'COMPLETED', label: 'Completed', caption: 'Dining course closed' },
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'ASSIGNED') return 3;
  const idx = TRACKING_STEPS.findIndex((step) => step.status === status);
  return idx >= 0 ? idx : 0;
}

export function OrderTrackingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { idToken } = useAuth();

  const routeState = (location.state as { sessionToken?: string; returnPath?: string } | null) ?? null;
  const stored = loadOrderSessionContext(id);
  const sessionToken = routeState?.sessionToken ?? stored.sessionToken ?? undefined;
  const returnPath = routeState?.returnPath ?? stored.returnPath ?? '/menu';

  useEffect(() => {
    if (id && sessionToken) {
      saveOrderSessionContext(id, sessionToken, returnPath);
    }
  }, [id, sessionToken, returnPath]);

  const {
    data: order,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['track-order', id, sessionToken ?? 'staff'],
    enabled: Boolean(id),
    refetchInterval: 15_000,
    retry: false,
    queryFn: () =>
      apiRequest<OrderDto>(`/orders/${encodeURIComponent(id)}`, {
        sessionToken,
        token: idToken ?? undefined,
      }),
  });

  const { data: sessionOrdersData } = useQuery({
    queryKey: ['table-session-orders', sessionToken],
    enabled: Boolean(sessionToken),
    refetchInterval: 15_000,
    queryFn: () =>
      apiRequest<TableSessionOrdersDto>(
        `/orders/session/${encodeURIComponent(sessionToken!)}`
      ),
  });

  useEffect(() => {
    if (!sessionToken) return;
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      socket.emit('join:table-session', { sessionToken });
    });

    const handleRefresh = () => {
      void qc.invalidateQueries({ queryKey: ['track-order', id] });
      void qc.invalidateQueries({ queryKey: ['order-payments', id] });
      void qc.invalidateQueries({ queryKey: ['table-session-orders', sessionToken] });
    };

    socket.on('order:created', handleRefresh);
    socket.on('order:status-updated', handleRefresh);
    socket.on('payment:updated', handleRefresh);

    return () => {
      socket.disconnect();
    };
  }, [id, qc, sessionToken]);

  const currentStep = order ? getStepIndex(order.status) : 0;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <ParallaxBackdrop />
      <SiteHeader restaurantName={order?.restaurantName ?? 'Royal Bistro'} />

      <main className="relative z-10 mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={returnPath}
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-medium text-[#D4C3B0] hover:text-[#F28C28]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{returnPath.startsWith('/r/') ? 'Back to Table Menu' : 'Browse Menu'}</span>
          </Link>

          {returnPath.startsWith('/r/') && (
            <Link
              to={returnPath}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#F28C28] px-4 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B] whitespace-nowrap"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Order More Items</span>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#1B1510]/85 p-8 text-center text-sm text-[#B8A898]">
            Loading live order status...
          </div>
        ) : error || !order ? (
          <div className="mt-8 rounded-3xl border border-red-400/30 bg-[#1B1410]/90 p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-300" />
            <h1 className="mt-3 font-serif text-3xl font-semibold text-[#FAF4EA]">
              Order Not Accessible
            </h1>
            <p className="mt-2 text-sm text-[#B8A898]">
              {error instanceof Error
                ? error.message
                : 'Scan your table QR code to view orders for your active dining session.'}
            </p>
            <Link
              to="/menu"
              className="mt-6 inline-flex rounded-full bg-[#F28C28] px-6 py-2.5 text-sm font-semibold text-[#140D08]"
            >
              Return to Menu
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Order Summary Banner */}
            <section className="rounded-3xl border border-white/12 bg-[#1B1510]/90 p-5 backdrop-blur-xl sm:p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
                    {order.restaurantName}
                    {order.tableNumber ? ` · Table ${order.tableNumber}` : ''}
                  </p>
                  <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#FAF4EA] sm:text-4xl">
                    Order {order.orderNumber}
                  </h1>
                  <p className="mt-1 text-xs text-[#B8A898]">
                    Placed {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {order.tableLabel ? ` · ${order.tableLabel}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#F28C28]/40 bg-[#F28C28]/15 px-3 py-1.5 text-xs font-semibold text-[#F28C28]">
                    {order.status}
                  </span>
                  <span className="rounded-lg border border-white/15 bg-[#120D0A] px-3 py-1.5 text-xs font-medium text-[#E7DCCD]">
                    Payment: {order.paymentStatus}
                  </span>
                </div>
              </div>

              {/* Status Stepper */}
              {order.status === 'CANCELLED' ? (
                <div className="mt-6 rounded-2xl border border-red-400/35 bg-red-500/10 p-4 text-sm text-red-200">
                  This order has been cancelled. Please speak with our table host for assistance.
                </div>
              ) : (
                <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {TRACKING_STEPS.map((step, idx) => {
                    const reached = idx <= currentStep;
                    const active = idx === currentStep;
                    return (
                      <div
                        key={step.status}
                        className={`rounded-2xl border p-3 transition-colors ${
                          active
                            ? 'border-[#F28C28] bg-[#291C12]'
                            : reached
                              ? 'border-emerald-500/35 bg-emerald-500/10'
                              : 'border-white/10 bg-[#140F0B]/70 opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {reached ? (
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 ${
                                active ? 'text-[#F28C28]' : 'text-emerald-400'
                              }`}
                            />
                          ) : (
                            <Clock className="h-4 w-4 shrink-0 text-[#8D7D6D]" />
                          )}
                          <span className="text-[#FAF4EA]">{step.label}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#B8A898]">{step.caption}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Itemized Receipt Snapshot */}
            <section className="rounded-3xl border border-white/12 bg-[#1B1510]/85 p-5 sm:p-7">
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 text-[#F28C28]" />
                <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
                  Ordered Courses
                </h2>
              </div>

              <div className="mt-4 divide-y divide-white/10">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#FAF4EA]">
                        <span className="mr-2 tabular-nums text-[#F28C28]">
                          {item.quantity}x
                        </span>
                        {item.itemNameSnapshot}
                      </p>
                      {item.customizationsSnapshot.length > 0 && (
                        <p className="mt-0.5 text-xs text-[#B8A898]">
                          {item.customizationsSnapshot
                            .map((c) => `${c.groupName}: ${c.optionLabel}`)
                            .join(' · ')}
                        </p>
                      )}
                      {item.specialInstructions && (
                        <p className="mt-0.5 text-xs italic text-[#D4C3B0]">
                          Note: {item.specialInstructions}
                        </p>
                      )}
                    </div>

                    <span className="shrink-0 text-sm font-semibold tabular-nums text-[#FAF4EA]">
                      {formatPaiseToINR(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>

              {order.specialInstructions && (
                <div className="mt-3 rounded-xl border border-white/10 bg-[#130E0B] px-4 py-3 text-xs text-[#D4C3B0]">
                  <strong>Table Note:</strong> {order.specialInstructions}
                </div>
              )}

              <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm text-[#B8A898]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-[#FAF4EA]">
                    {formatPaiseToINR(order.subtotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>GST</span>
                  <span className="tabular-nums text-[#FAF4EA]">
                    {formatPaiseToINR(order.taxPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Service Charge</span>
                  <span className="tabular-nums text-[#FAF4EA]">
                    {formatPaiseToINR(order.serviceChargePaise)}
                  </span>
                </div>
                {order.tipPaise > 0 && (
                  <div className="flex justify-between">
                    <span>Hospitality Tip</span>
                    <span className="tabular-nums text-[#FAF4EA]">
                      {formatPaiseToINR(order.tipPaise)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-white/10 pt-2.5 text-base font-semibold text-[#FAF4EA]">
                  <span>Total</span>
                  <span className="tabular-nums text-[#F28C28]">
                    {formatPaiseToINR(order.totalPaise)}
                  </span>
                </div>
              </div>
            </section>

            {/* Payment & Bill Settlement */}
            <OrderPaymentPanel order={order} sessionToken={sessionToken} idToken={idToken} />

            {/* Other Orders in the Same Active Table Session */}
            {sessionOrdersData && sessionOrdersData.orders.length > 1 && (
              <section className="rounded-3xl border border-white/12 bg-[#1B1510]/85 p-5 sm:p-7">
                <div className="flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-[#F28C28]" />
                  <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
                    All Orders This Session ({sessionOrdersData.orders.length})
                  </h2>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {sessionOrdersData.orders.map((sessionOrder) => {
                    const isCurrent = sessionOrder.id === order.id;
                    return (
                      <button
                        key={sessionOrder.id}
                        type="button"
                        onClick={() => {
                          if (!isCurrent) {
                            navigate(`/orders/${sessionOrder.id}`, {
                              state: { sessionToken, returnPath },
                            });
                          }
                        }}
                        className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
                          isCurrent
                            ? 'border-[#F28C28] bg-[#261A11]'
                            : 'border-white/10 bg-[#140F0B] hover:border-white/25'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#FAF4EA]">
                            {sessionOrder.orderNumber}
                          </p>
                          <p className="mt-0.5 text-xs text-[#B8A898]">
                            <Utensils className="mr-1 inline h-3 w-3" />
                            {sessionOrder.items.length}{' '}
                            {sessionOrder.items.length === 1 ? 'course' : 'courses'} ·{' '}
                            {sessionOrder.status}
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[#F28C28]">
                          {formatPaiseToINR(sessionOrder.totalPaise)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <SiteFooter restaurantName={order?.restaurantName ?? 'Royal Bistro'} />
    </div>
  );
}
