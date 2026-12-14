import { NavLink } from 'react-router-dom';
import { BarChart3, ChefHat, ClipboardList, ConciergeBell, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';

export function StaffWorkspaceNav() {
  const { activeMembership } = useAuth();
  const role = activeMembership?.role;

  const links = [
    {
      to: '/admin',
      label: 'Admin Analytics',
      icon: BarChart3,
      roles: ['OWNER', 'ADMIN', 'MANAGER'],
    },
    {
      to: '/manager',
      label: 'Manager Desk',
      icon: ClipboardList,
      roles: ['OWNER', 'ADMIN', 'MANAGER'],
    },
    {
      to: '/kitchen',
      label: 'Kitchen KDS',
      icon: ChefHat,
      roles: ['OWNER', 'ADMIN', 'MANAGER', 'KITCHEN'],
    },
    {
      to: '/waiter',
      label: 'Waiter Service',
      icon: ConciergeBell,
      roles: ['OWNER', 'ADMIN', 'MANAGER', 'WAITER', 'DELIVERY'],
    },
    {
      to: '/admin/menu',
      label: 'Menu & QR',
      icon: UtensilsCrossed,
      roles: ['OWNER', 'ADMIN', 'MANAGER'],
    },
  ].filter((item) => role && item.roles.includes(role));

  if (links.length <= 1) return null;

  return (
    <nav
      aria-label="Staff workspaces"
      className="flex items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#140F0B]/90 px-4 py-2.5 sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-6xl items-center gap-2">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-[#F28C28] bg-[#F28C28]/15 text-[#F28C28]'
                    : 'border-white/10 bg-[#1B1510] text-[#C8B9A6] hover:border-white/25 hover:text-[#FAF4EA]'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
