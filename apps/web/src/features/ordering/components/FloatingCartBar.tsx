import { formatPaiseToINR } from '@dineflow/shared';
import { ChevronUp, ShoppingBag } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useCart } from '../context/CartContext.tsx';

const HIDDEN_PREFIXES = ['/admin', '/manager', '/kitchen', '/waiter', '/login', '/orders'];

export function FloatingCartBar() {
  const { pathname } = useLocation();
  const { itemCount, subtotalPaise, activeTable, cartOpen, setCartOpen } = useCart();

  const isHiddenRoute = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (isHiddenRoute || cartOpen || itemCount === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-40 px-4"
      role="region"
      aria-label="Quick cart preview"
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-[#F6F2EA]/16 bg-[#1C1D1A]/95 px-4 py-3 text-[#F6F2EA] shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EB8A32]/15 text-[#EB8A32]">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#A8A49B]">
              {itemCount} {itemCount === 1 ? 'dish' : 'dishes'}
              {activeTable ? ` · Table ${activeTable.table.tableNumber}` : ' · Cart'}
            </p>
            <p className="text-sm font-semibold tabular-nums text-[#F6F2EA]">
              {formatPaiseToINR(subtotalPaise)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#F6F2EA] px-4 py-2 text-xs font-semibold text-[#141513] shadow-[0_4px_16px_rgba(0,0,0,0.35)] transition-colors hover:bg-[#EB8A32] whitespace-nowrap"
        >
          <span>View Cart</span>
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
