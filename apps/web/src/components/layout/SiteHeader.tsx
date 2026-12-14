import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { useCart } from '@web/features/ordering/context/CartContext.tsx';

const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/menu', label: 'Menu' },
  { to: '/about', label: 'About' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/contact', label: 'Contact' },
];

export function SiteHeader({ restaurantName = 'Royal Bistro' }: { restaurantName?: string }) {
  const { session, activeMembership } = useAuth();
  const { itemCount, setCartOpen } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  const staffWorkspace = (() => {
    if (!activeMembership) return null;
    switch (activeMembership.role) {
      case 'KITCHEN':
        return { to: '/kitchen', label: 'Kitchen Board' };
      case 'WAITER':
        return { to: '/waiter', label: 'Waiter Desk' };
      case 'MANAGER':
        return { to: '/manager', label: 'Manager Desk' };
      case 'OWNER':
      case 'ADMIN':
        return { to: '/admin', label: 'Admin Desk' };
      default:
        return null;
    }
  })();

  return (
    <header className="sticky top-0 z-40 border-b border-[#F6F2EA]/10 bg-[#141513]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:gap-6 sm:px-6 sm:py-4">
        {/* Zone 1: Single-line brand wordmark */}
        <Link
          to="/"
          className="font-serif text-xl font-bold tracking-tight text-[#F6F2EA] whitespace-nowrap shrink-0 sm:text-2xl"
        >
          {restaurantName}
        </Link>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#B8B4AC]">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#F6F2EA] ${
                  isActive ? 'text-[#F6F2EA] underline decoration-[#EB8A32] decoration-2 underline-offset-8' : ''
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Navbar Cart button + 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open cart (${itemCount} items)`}
            className="relative inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#F6F2EA]/16 bg-[#1C1D1A] px-3.5 py-2 text-xs font-semibold text-[#F6F2EA] transition-colors hover:border-[#EB8A32]/65 hover:text-[#EB8A32] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-4 w-4 text-[#EB8A32]" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EB8A32] px-1.5 text-[11px] font-bold tabular-nums text-[#141513]">
              {itemCount}
            </span>
          </button>

          {staffWorkspace ? (
            <Link
              to={staffWorkspace.to}
              className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#F6F2EA] px-4 py-2 text-xs font-semibold text-[#141513] transition-colors hover:bg-[#EB8A32] whitespace-nowrap shrink-0"
            >
              {staffWorkspace.label}
            </Link>
          ) : (
            <Link
              to={session ? '/login' : '/menu'}
              className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#F6F2EA] px-4 py-2 text-xs font-semibold text-[#141513] transition-colors hover:bg-[#EB8A32] whitespace-nowrap shrink-0"
            >
              {session ? 'Account' : 'Order Now'}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#F6F2EA]/12 bg-[#1C1D1A] text-[#F6F2EA] md:hidden"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#F6F2EA]/10 bg-[#181917] px-4 py-4 sm:px-6 md:hidden">
          <nav className="flex flex-col gap-2 text-sm">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `min-h-[44px] flex items-center rounded-lg px-2 font-medium ${
                    isActive ? 'text-[#EB8A32] bg-white/5' : 'text-[#EAE5DC]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to={staffWorkspace ? staffWorkspace.to : '/login'}
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#F6F2EA] px-4 py-2.5 text-xs font-semibold text-[#141513]"
            >
              {staffWorkspace ? staffWorkspace.label : session ? 'Account' : 'Staff Sign In'}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
