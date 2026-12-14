import { useState } from 'react';
import {
  DEFAULT_RESTAURANT,
  calculateOrderTotals,
  formatPaiseToINR,
  type CreateOrderResultDto,
  type QrTableSessionResolutionDto,
} from '@dineflow/shared';
import { Minus, Plus, QrCode, ShoppingBag, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '@web/lib/api-client.ts';
import { saveOrderSessionContext, useCart } from '../context/CartContext.tsx';

function extractTableTokenInput(raw: string): { slug: string; token: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/r\/([^/]+)\/t\/([^/?#]+)/i);
  if (match) {
    return { slug: decodeURIComponent(match[1]), token: decodeURIComponent(match[2]) };
  }
  return { slug: DEFAULT_RESTAURANT.slug, token: trimmed };
}

export function GlobalCartDrawer() {
  const navigate = useNavigate();
  const {
    items,
    tipPaise,
    orderNote,
    idempotencyKey,
    activeTable,
    cartOpen,
    subtotalPaise,
    setCartOpen,
    bindTableSession,
    updateQuantity,
    removeItem,
    setTipPaise,
    setOrderNote,
    clearCart,
  } = useCart();

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [customTipRupees, setCustomTipRupees] = useState('');
  const [manualTableInput, setManualTableInput] = useState('');
  const [connectingTable, setConnectingTable] = useState(false);

  if (!cartOpen) return null;

  const taxRateBps = activeTable?.restaurant.taxRateBps ?? DEFAULT_RESTAURANT.taxRateBps;
  const serviceChargeBps =
    activeTable?.restaurant.serviceChargeBps ?? DEFAULT_RESTAURANT.serviceChargeBps;
  const restaurantName = activeTable?.restaurant.name ?? DEFAULT_RESTAURANT.name;
  const restaurantSlug = activeTable?.slug ?? DEFAULT_RESTAURANT.slug;

  const totals = calculateOrderTotals(subtotalPaise, taxRateBps, serviceChargeBps, tipPaise);

  const tipPresets = [
    { label: 'No Tip', value: 0 },
    { label: '5%', value: Math.round(subtotalPaise * 0.05) },
    { label: '10%', value: Math.round(subtotalPaise * 0.1) },
  ];

  const handleConnectTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const { slug, token } = extractTableTokenInput(manualTableInput);
    if (!token || connectingTable) return;
    setConnectingTable(true);
    setErrorMessage(null);
    try {
      const resolved = await apiRequest<QrTableSessionResolutionDto>(
        `/tables/qr/${encodeURIComponent(slug)}/${encodeURIComponent(token)}`
      );
      bindTableSession({
        slug,
        tableToken: token,
        restaurant: resolved.restaurant,
        table: resolved.table,
        sessionToken: resolved.session.sessionToken,
      });
      setManualTableInput('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not verify that table QR code. Please scan the standee at your table.'
      );
    } finally {
      setConnectingTable(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0 || submitting) return;
    if (!activeTable) {
      setErrorMessage('Please scan or enter your Table QR code above before placing an order.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await apiRequest<CreateOrderResultDto>('/orders', {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({
          restaurantSlug,
          tableToken: activeTable.tableToken,
          sessionToken: activeTable.sessionToken,
          tipPaise,
          specialInstructions: orderNote.trim() || undefined,
          items: items.map((line) => ({
            menuItemId: line.menuItem.id,
            quantity: line.quantity,
            selectedCustomizations: line.selectedCustomizations,
            specialInstructions: line.specialInstructions || undefined,
          })),
        }),
      });

      const returnPath = `/r/${encodeURIComponent(activeTable.slug)}/t/${encodeURIComponent(
        activeTable.tableToken
      )}`;
      saveOrderSessionContext(result.order.id, result.sessionToken, returnPath);
      clearCart();
      setCartOpen(false);
      navigate(`/orders/${result.order.id}`, {
        state: {
          sessionToken: result.sessionToken,
          returnPath,
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to submit order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Your dining cart"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#16110D] text-[#FAF4EA] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F28C28]">
              {restaurantName}
              {activeTable ? ` · Table ${activeTable.table.tableNumber}` : ' · Order Preview'}
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#FAF4EA]">
              Your Cart
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#221A14] text-[#FAF4EA] hover:border-[#F28C28]/50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!activeTable && items.length > 0 && (
            <form
              onSubmit={(e) => void handleConnectTable(e)}
              className="rounded-2xl border border-[#F28C28]/35 bg-[#231911] p-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F28C28]">
                <QrCode className="h-4 w-4" />
                <span>Connect Your Table to Order</span>
              </div>
              <p className="mt-1 text-xs text-[#C8B9A6]">
                Scan your table QR standee with your camera, or paste your table QR code/link
                below.
              </p>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={manualTableInput}
                  onChange={(e) => setManualTableInput(e.target.value)}
                  placeholder="Paste table link or token..."
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] placeholder:text-[#8D7D6D] focus:border-[#F28C28] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={connectingTable || !manualTableInput.trim()}
                  className="shrink-0 rounded-xl bg-[#F28C28] px-3.5 py-2 text-xs font-semibold text-[#140D08] disabled:opacity-50"
                >
                  {connectingTable ? 'Checking...' : 'Connect'}
                </button>
              </div>
            </form>
          )}

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#221A14] text-[#F28C28]">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="mt-4 font-serif text-xl text-[#FAF4EA]">Your cart is empty</p>
              <p className="mt-1 max-w-xs text-xs text-[#B8A898]">
                Select any dish from the menu, customize your portion or spice level, and add it to
                your order.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {items.map((line) => (
                  <div
                    key={line.lineKey}
                    className="rounded-2xl border border-white/10 bg-[#1D1611] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-lg font-semibold text-[#FAF4EA]">
                          {line.menuItem.name}
                        </h3>
                        {line.selectedOptionLabels.length > 0 && (
                          <p className="mt-0.5 text-xs text-[#B8A898]">
                            {line.selectedOptionLabels.join(' · ')}
                          </p>
                        )}
                        {line.specialInstructions && (
                          <p className="mt-1 text-xs italic text-[#D4C3B0]">
                            Note: {line.specialInstructions}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(line.lineKey)}
                        aria-label={`Remove ${line.menuItem.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9D8D7D] hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2 rounded-full border border-white/15 bg-[#251D17] px-2 py-1">
                        <button
                          type="button"
                          onClick={() => updateQuantity(line.lineKey, -1)}
                          aria-label={`Decrease quantity of ${line.menuItem.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#FAF4EA] hover:bg-white/10"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold tabular-nums text-[#FAF4EA]">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(line.lineKey, 1)}
                          aria-label={`Increase quantity of ${line.menuItem.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#FAF4EA] hover:bg-white/10"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="text-sm font-semibold tabular-nums text-[#F28C28]">
                        {formatPaiseToINR(line.unitTotalPaise * line.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Note */}
              <div className="pt-2">
                <label htmlFor="global-order-note" className="block text-xs font-medium text-[#D4C3B0]">
                  Table Kitchen Note (optional)
                </label>
                <textarea
                  id="global-order-note"
                  rows={2}
                  maxLength={500}
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Allergies, starter pacing, or dining preferences..."
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3.5 py-2 text-sm text-[#FAF4EA] placeholder:text-[#8D7D6D] focus:border-[#F28C28] focus:outline-none"
                />
              </div>

              {/* Staff Tip */}
              <div className="rounded-2xl border border-white/10 bg-[#1D1611] p-4">
                <p className="text-xs font-semibold text-[#FAF4EA]">Hospitality Tip (Optional)</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {tipPresets.map((preset) => {
                    const active = tipPaise === preset.value && !customTipRupees;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setCustomTipRupees('');
                          setTipPaise(preset.value);
                        }}
                        className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#F28C28] bg-[#F28C28] text-[#140D08]'
                            : 'border-white/12 bg-[#140F0B] text-[#E7DCCD] hover:border-white/25'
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
                        setTipPaise(Math.round(num * 100));
                      } else if (!val) {
                        setTipPaise(0);
                      }
                    }}
                    placeholder="0"
                    className="w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-xs tabular-nums text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Totals & Submit */}
        {items.length > 0 && (
          <div className="border-t border-white/10 bg-[#1B140F] px-5 py-4 space-y-3">
            {errorMessage && (
              <div className="rounded-xl border border-red-400/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                {errorMessage}
              </div>
            )}

            <div className="space-y-1.5 text-xs text-[#B8A898]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#FAF4EA]">
                  {formatPaiseToINR(totals.subtotalPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST ({(taxRateBps / 100).toFixed(1)}%)</span>
                <span className="tabular-nums text-[#FAF4EA]">
                  {formatPaiseToINR(totals.taxPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Service Charge ({(serviceChargeBps / 100).toFixed(1)}%)</span>
                <span className="tabular-nums text-[#FAF4EA]">
                  {formatPaiseToINR(totals.serviceChargePaise)}
                </span>
              </div>
              {totals.tipPaise > 0 && (
                <div className="flex justify-between">
                  <span>Staff Tip</span>
                  <span className="tabular-nums text-[#FAF4EA]">
                    {formatPaiseToINR(totals.tipPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-semibold text-[#FAF4EA]">
                <span>Total (Server Verified)</span>
                <span className="tabular-nums text-[#F28C28]">
                  {formatPaiseToINR(totals.totalPaise)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || !activeTable}
              onClick={() => void handlePlaceOrder()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#F28C28] px-6 py-3 text-sm font-semibold text-[#140D08] shadow-[0_6px_24px_rgba(242,140,40,0.35)] transition-colors hover:bg-[#F59E0B] disabled:opacity-45"
            >
              <span>
                {!activeTable
                  ? 'Connect Table QR Above to Order'
                  : submitting
                    ? 'Sending to Kitchen...'
                    : 'Place Table Order'}
              </span>
              <span className="tabular-nums">&middot; {formatPaiseToINR(totals.totalPaise)}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
