import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  type CreatePaymentCheckoutDto,
  type OrderDto,
  type PaymentRecordDto,
  type VerifyPaymentResultDto,
} from '@dineflow/shared';
import { AlertCircle, CheckCircle2, CreditCard, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@web/lib/api-client.ts';
import { openRazorpayCheckout } from '../utils/razorpay-checkout.ts';

interface OrderPaymentPanelProps {
  order: OrderDto;
  sessionToken?: string;
  idToken?: string | null;
}

export function OrderPaymentPanel({ order, sessionToken, idToken }: OrderPaymentPanelProps) {
  const qc = useQueryClient();
  const [selectedTipPaise, setSelectedTipPaise] = useState<number>(order.tipPaise);
  const [customTipRupees, setCustomTipRupees] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const { data: orderPayments = [] } = useQuery({
    queryKey: ['order-payments', order.id, sessionToken ?? 'staff'],
    enabled: Boolean(order.id && (sessionToken || idToken)),
    refetchInterval: 15_000,
    queryFn: () =>
      apiRequest<PaymentRecordDto[]>(`/payments/order/${encodeURIComponent(order.id)}`, {
        sessionToken,
        token: idToken ?? undefined,
      }),
  });

  const isSettled =
    order.paymentStatus === 'PAID' ||
    order.paymentStatus === 'REFUNDED' ||
    order.paymentStatus === 'PARTIALLY_REFUNDED';

  const canPay = !isSettled && order.status !== 'CANCELLED';

  const baseWithoutTip = order.subtotalPaise + order.taxPaise + order.serviceChargePaise;
  const previewTotalPaise = baseWithoutTip + selectedTipPaise;

  const latestCompletedPayment = orderPayments.find(
    (p) => p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED' || p.status === 'REFUNDED'
  );
  const latestFailedPayment = orderPayments.find((p) => p.status === 'FAILED');

  const tipPresets = [
    { label: 'No Tip', value: 0 },
    { label: '5%', value: Math.round(order.subtotalPaise * 0.05) },
    { label: '10%', value: Math.round(order.subtotalPaise * 0.1) },
  ];

  const handlePayNow = async () => {
    if (!canPay || processing) return;
    setProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    let createdRazorpayOrderId: string | null = null;
    try {
      const checkout = await apiRequest<CreatePaymentCheckoutDto>('/payments/create', {
        method: 'POST',
        sessionToken,
        token: idToken ?? undefined,
        body: JSON.stringify({
          orderId: order.id,
          tipPaise: selectedTipPaise,
          sessionToken,
        }),
      });
      createdRazorpayOrderId = checkout.razorpayOrderId;

      const gatewayResponse = await openRazorpayCheckout(checkout);

      const verified = await apiRequest<VerifyPaymentResultDto>('/payments/verify', {
        method: 'POST',
        sessionToken,
        token: idToken ?? undefined,
        body: JSON.stringify({
          orderId: order.id,
          razorpayOrderId: gatewayResponse.razorpay_order_id,
          razorpayPaymentId: gatewayResponse.razorpay_payment_id,
          razorpaySignature: gatewayResponse.razorpay_signature,
          sessionToken,
        }),
      });

      setSuccessMessage(
        `Payment verified (${verified.payment.razorpayPaymentId ?? 'Confirmed'}). Thank you for dining with us!`
      );
      void qc.invalidateQueries({ queryKey: ['track-order', order.id] });
      void qc.invalidateQueries({ queryKey: ['order-payments', order.id] });
      if (sessionToken) {
        void qc.invalidateQueries({ queryKey: ['table-session-orders', sessionToken] });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment did not complete.';
      setErrorMessage(message);

      if (createdRazorpayOrderId) {
        await apiRequest('/payments/fail', {
          method: 'POST',
          sessionToken,
          token: idToken ?? undefined,
          body: JSON.stringify({
            orderId: order.id,
            razorpayOrderId: createdRazorpayOrderId,
            reason: message,
            sessionToken,
          }),
        }).catch(() => undefined);
        void qc.invalidateQueries({ queryKey: ['track-order', order.id] });
        void qc.invalidateQueries({ queryKey: ['order-payments', order.id] });
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <section className="rounded-3xl border border-white/12 bg-[#1B1510]/90 p-5 backdrop-blur-xl sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CreditCard className="h-5 w-5 text-[#F28C28]" />
          <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
            Bill Settlement &amp; Payment
          </h2>
        </div>
        <span
          className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
            order.paymentStatus === 'PAID'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : order.paymentStatus === 'FAILED'
                ? 'border-red-400/40 bg-red-500/15 text-red-200'
                : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'PARTIALLY_REFUNDED'
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  : 'border-white/15 bg-[#120D0A] text-[#E7DCCD]'
          }`}
        >
          {order.paymentStatus}
        </span>
      </div>

      {successMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-400/35 bg-red-500/10 p-4 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isSettled ? (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-emerald-500/25 bg-[#140F0B] p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-[#B8A898]">Settled Amount</span>
            <span className="font-semibold tabular-nums text-[#FAF4EA]">
              {formatPaiseToINR(latestCompletedPayment?.amountPaise ?? order.totalPaise)}
            </span>
          </div>
          {order.tipPaise > 0 && (
            <div className="flex items-center justify-between text-xs text-[#B8A898]">
              <span>Included Staff Tip</span>
              <span className="tabular-nums text-[#FAF4EA]">
                {formatPaiseToINR(order.tipPaise)}
              </span>
            </div>
          )}
          {latestCompletedPayment && latestCompletedPayment.refundedPaise > 0 && (
            <div className="flex items-center justify-between text-xs text-amber-300">
              <span>Refunded Amount</span>
              <span className="tabular-nums">
                {formatPaiseToINR(latestCompletedPayment.refundedPaise)}
              </span>
            </div>
          )}
          {latestCompletedPayment?.razorpayPaymentId && (
            <div className="flex items-center justify-between text-xs text-[#8D7D6D]">
              <span>Razorpay Ref</span>
              <span className="font-mono">{latestCompletedPayment.razorpayPaymentId}</span>
            </div>
          )}
          {latestCompletedPayment?.paidAt && (
            <div className="flex items-center justify-between text-xs text-[#8D7D6D]">
              <span>Paid At</span>
              <span>{new Date(latestCompletedPayment.paidAt).toLocaleString()}</span>
            </div>
          )}
        </div>
      ) : order.status === 'CANCELLED' ? (
        <p className="mt-3 text-xs text-[#B8A898]">
          Payment is disabled because this order was cancelled.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {order.paymentStatus === 'FAILED' && latestFailedPayment?.failureReason && (
            <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              Previous attempt failed: {latestFailedPayment.failureReason}. You can retry below.
            </div>
          )}

          {/* Optional Tip Selection */}
          <div className="rounded-2xl border border-white/10 bg-[#140F0B] p-4">
            <p className="text-xs font-semibold text-[#FAF4EA]">
              Hospitality Tip Before Checkout (Optional)
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {tipPresets.map((preset) => {
                const active = selectedTipPaise === preset.value && !customTipRupees;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setCustomTipRupees('');
                      setSelectedTipPaise(preset.value);
                    }}
                    className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#F28C28] bg-[#F28C28] text-[#140D08]'
                        : 'border-white/12 bg-[#1D1611] text-[#E7DCCD] hover:border-white/25'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-xs text-[#B8A898] whitespace-nowrap">Custom ₹</span>
              <input
                type="number"
                min="0"
                step="10"
                value={customTipRupees}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomTipRupees(val);
                  const num = Number(val);
                  if (Number.isFinite(num) && num >= 0) {
                    setSelectedTipPaise(Math.round(num * 100));
                  } else if (!val) {
                    setSelectedTipPaise(0);
                  }
                }}
                placeholder="0"
                className="w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-xs tabular-nums text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-[#B8A898]">
              <p>
                Payable Total:{' '}
                <strong className="text-base tabular-nums text-[#F28C28]">
                  {formatPaiseToINR(previewTotalPaise)}
                </strong>
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#8D7D6D]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Secured via Razorpay &amp; server-verified signature
              </p>
            </div>

            <button
              type="button"
              disabled={processing}
              onClick={() => void handlePayNow()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F28C28] px-6 py-3 text-sm font-semibold text-[#140D08] shadow-[0_6px_24px_rgba(242,140,40,0.35)] transition-colors hover:bg-[#F59E0B] disabled:opacity-50 whitespace-nowrap"
            >
              {order.paymentStatus === 'FAILED' ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              <span>
                {processing
                  ? 'Opening Razorpay...'
                  : order.paymentStatus === 'FAILED'
                    ? 'Retry Payment'
                    : 'Pay Now with Razorpay'}
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
