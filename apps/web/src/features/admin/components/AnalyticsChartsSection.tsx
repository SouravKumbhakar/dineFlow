import { useState } from 'react';
import { formatPaiseToINR, type AdminAnalyticsResponseDto } from '@dineflow/shared';
import { BarChart3, Clock, Flame, XCircle } from 'lucide-react';

type RevenueGranularity = 'daily' | 'weekly' | 'monthly';

interface AnalyticsChartsSectionProps {
  analytics: AdminAnalyticsResponseDto;
}

export function AnalyticsChartsSection({ analytics }: AnalyticsChartsSectionProps) {
  const [granularity, setGranularity] = useState<RevenueGranularity>('daily');

  const series =
    granularity === 'daily'
      ? analytics.dailySales
      : granularity === 'weekly'
        ? analytics.weeklySales
        : analytics.monthlySales;

  const maxRevenue = Math.max(1, ...series.map((p) => p.revenuePaise));
  const peakMaxOrders = Math.max(1, ...analytics.peakOrderingHours.map((h) => h.ordersCount));
  const topPeakHour = [...analytics.peakOrderingHours].sort(
    (a, b) => b.ordersCount - a.ordersCount
  )[0];

  return (
    <div className="space-y-6">
      {/* Revenue Trend + Peak Ordering Hours */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#F28C28]" />
              <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                Sales &amp; Revenue Trend
              </h2>
            </div>
            <div className="inline-flex rounded-lg border border-white/10 bg-[#120D0A] p-1">
              {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGranularity(mode)}
                  className={`min-h-[32px] rounded-md px-3 text-xs font-semibold capitalize transition-colors ${
                    granularity === mode
                      ? 'bg-[#F28C28] text-[#140D08]'
                      : 'text-[#B8A898] hover:text-[#FAF4EA]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {series.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-white/10 px-4 py-10 text-center text-xs text-[#8D7D6D]">
              No completed or active revenue points recorded for this period yet.
            </div>
          ) : (
            <div className="mt-6">
              <div className="flex h-48 items-end gap-1.5 overflow-x-auto pb-2">
                {series.map((point) => {
                  const pct =
                    point.revenuePaise > 0
                      ? Math.max(8, Math.round((point.revenuePaise / maxRevenue) * 100))
                      : 3;
                  return (
                    <div
                      key={point.bucketKey}
                      className="group flex min-w-[34px] flex-1 flex-col items-center justify-end gap-1.5"
                      title={`${point.label}: ${formatPaiseToINR(point.revenuePaise)} · ${point.ordersCount} orders`}
                    >
                      <span className="text-[10px] font-mono tabular-nums text-[#B8A898] opacity-0 transition-opacity group-hover:opacity-100">
                        {point.ordersCount}
                      </span>
                      <div className="flex h-36 w-full items-end">
                        <div
                          className={`w-full rounded-t transition-all ${
                            point.revenuePaise > 0
                              ? 'bg-[#F28C28] group-hover:bg-[#F59E0B]'
                              : 'bg-white/10'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="max-w-full truncate text-[10px] tabular-nums text-[#8D7D6D]">
                        {point.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 overflow-x-auto border-t border-white/10 pt-4">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[#8D7D6D]">
                      <th className="py-2 font-medium">Period</th>
                      <th className="py-2 text-right font-medium">Orders</th>
                      <th className="py-2 text-right font-medium">Tips</th>
                      <th className="py-2 text-right font-medium">Gross Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {series.slice(-7).map((point) => (
                      <tr key={point.bucketKey} className="hover:bg-white/[0.02]">
                        <td className="py-2 text-[#E7DCCD]">{point.label}</td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#C8B9A6]">
                          {point.ordersCount}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#C8B9A6]">
                          {formatPaiseToINR(point.tipsPaise)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#FAF4EA]">
                          {formatPaiseToINR(point.revenuePaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Peak Ordering Hours */}
        <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#F28C28]" />
              <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                Peak Ordering Hours
              </h2>
            </div>
            {topPeakHour && topPeakHour.ordersCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#F28C28]">
                Peak: {topPeakHour.label} ({topPeakHour.ordersCount})
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-[#8D7D6D]">
            Order distribution across 24 hours (excludes cancelled orders).
          </p>

          <div className="mt-5 grid grid-cols-12 gap-1.5">
            {analytics.peakOrderingHours.map((slot) => {
              const intensity =
                slot.ordersCount === 0
                  ? 'bg-[#120D0A] text-[#6B5D50]'
                  : slot.ordersCount / peakMaxOrders >= 0.7
                    ? 'bg-[#F28C28] text-[#140D08] font-semibold'
                    : slot.ordersCount / peakMaxOrders >= 0.35
                      ? 'bg-[#F28C28]/45 text-[#FAF4EA]'
                      : 'bg-[#F28C28]/20 text-[#E7DCCD]';
              return (
                <div
                  key={slot.hour}
                  title={`${slot.label}: ${slot.ordersCount} orders · ${formatPaiseToINR(slot.revenuePaise)}`}
                  className={`flex flex-col items-center justify-center rounded-md border border-white/8 py-2.5 text-center ${intensity}`}
                >
                  <span className="font-mono text-[10px] tabular-nums">
                    {String(slot.hour).padStart(2, '0')}
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] tabular-nums">
                    {slot.ordersCount}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Best-Selling Dishes + Cancelled Orders */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#F28C28]" />
            <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
              Best-Selling Dishes
            </h2>
          </div>

          {analytics.bestSellingDishes.length === 0 ? (
            <p className="mt-4 text-xs text-[#8D7D6D]">
              No dish sales recorded yet. Orders placed via QR tables will populate this leaderboard.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#8D7D6D]">
                    <th className="py-2 font-medium">#</th>
                    <th className="py-2 font-medium">Dish Name</th>
                    <th className="py-2 text-right font-medium">Units Sold</th>
                    <th className="py-2 text-right font-medium">Orders</th>
                    <th className="py-2 text-right font-medium">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {analytics.bestSellingDishes.map((dish, idx) => (
                    <tr key={`${dish.menuItemId}-${idx}`} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 font-mono tabular-nums text-[#8D7D6D]">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 font-medium text-[#FAF4EA]">{dish.itemName}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#F28C28]">
                        {dish.quantitySold}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#B8A898]">
                        {dish.ordersCount}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#FAF4EA]">
                        {formatPaiseToINR(dish.revenuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <XCircle className="h-4 w-4 text-red-400" />
              <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                Cancelled Orders
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-red-300">
              {analytics.overview.cancelledOrdersCount} total
            </span>
          </div>

          {analytics.recentCancelledOrders.length === 0 ? (
            <p className="mt-4 text-xs text-[#8D7D6D]">
              Zero cancelled orders recorded for this restaurant.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-white/8">
              {analytics.recentCancelledOrders.map((order) => (
                <div key={order.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#FAF4EA]">
                      {order.orderNumber}
                      {order.tableNumber ? ` · T${order.tableNumber}` : ''}
                    </p>
                    <p className="mt-0.5 truncate text-[#B8A898]">
                      {order.cancellationReason || 'No reason specified'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums text-red-300">
                    {formatPaiseToINR(order.totalPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
