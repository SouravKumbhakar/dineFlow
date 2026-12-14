import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  STAFF_ROLES,
  type AdminAnalyticsResponseDto,
  type AdminDiningTableDto,
  type OperationalOrderDto,
  type PaymentRecordDto,
  type RestaurantSettingsDto,
  type StaffMemberDto,
  type UserRole,
} from '@dineflow/shared';
import {
  BarChart3,
  Download,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { StaffWorkspaceNav } from '@web/features/operations/components/StaffWorkspaceNav.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import {
  getPublicAppOrigin,
  isPrivateDevPreviewOrigin,
  loadSavedPublicQrOrigin,
  savePublicQrOrigin,
} from '@web/lib/public-url.ts';
import { AnalyticsChartsSection } from '../components/AnalyticsChartsSection.tsx';
import { TableQrStandeeCard } from '../components/TableQrStandeeCard.tsx';

type AdminTab = 'analytics' | 'tables' | 'staff' | 'ledger' | 'settings';

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const escaped = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${escaped.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const csvContent = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AdminDashboardPage() {
  const qc = useQueryClient();
  const { idToken, activeMembership } = useAuth();
  const restaurantId = activeMembership?.restaurantId;
  const restaurantSlug = activeMembership?.restaurantSlug ?? 'royal-bistro';
  const currentRole = activeMembership?.role;
  const canEditAdminConfig = currentRole === 'OWNER' || currentRole === 'ADMIN';
  const isOwner = currentRole === 'OWNER';

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [daysWindow, setDaysWindow] = useState<number>(14);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Tables form state
  const [newTableNumber, setNewTableNumber] = useState('');
  const [newTableLabel, setNewTableLabel] = useState('');
  const [newTableCapacity, setNewTableCapacity] = useState('4');
  const [publicQrOriginInput, setPublicQrOriginInput] = useState(() =>
    loadSavedPublicQrOrigin() || getPublicAppOrigin()
  );
  const resolvedPublicQrOrigin = getPublicAppOrigin(publicQrOriginInput);

  // Staff form state
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('WAITER');
  const [staffSearch, setStaffSearch] = useState('');

  // Ledger state
  const [ledgerMode, setLedgerMode] = useState<'orders' | 'payments'>('orders');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Restaurant settings form state
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    tagline: '',
    description: '',
    address: '',
    phone: '',
    email: '',
    taxPercent: '5.00',
    servicePercent: '5.00',
    weekdayHours: '',
    weekendHours: '',
  });

  const {
    data: analytics,
    isLoading: analyticsLoading,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: ['admin-analytics', restaurantId, daysWindow],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<AdminAnalyticsResponseDto>(`/admin/analytics?days=${daysWindow}`, {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: tables = [], isLoading: tablesLoading } = useQuery({
    queryKey: ['admin-tables', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<AdminDiningTableDto[]>('/tables/admin', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: staffMembers = [], isLoading: staffLoading } = useQuery({
    queryKey: ['admin-staff', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<StaffMemberDto[]>('/staff', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: ordersLedger = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['admin-orders-ledger', restaurantId],
    enabled: Boolean(idToken && restaurantId && activeTab === 'ledger'),
    queryFn: () =>
      apiRequest<OperationalOrderDto[]>('/operations/orders?scope=all', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: paymentsLedger = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ['admin-payments-ledger', restaurantId],
    enabled: Boolean(idToken && restaurantId && activeTab === 'ledger'),
    queryFn: () =>
      apiRequest<PaymentRecordDto[]>('/payments/admin', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: restaurantSettings, isLoading: settingsLoading } = useQuery({
    queryKey: ['admin-restaurant-settings', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<RestaurantSettingsDto>('/restaurants/current', {
        token: idToken!,
        restaurantId,
      }),
  });

  useEffect(() => {
    if (!restaurantSettings) return;
    setSettingsForm({
      name: restaurantSettings.name ?? '',
      tagline: restaurantSettings.tagline ?? '',
      description: restaurantSettings.description ?? '',
      address: restaurantSettings.address ?? '',
      phone: restaurantSettings.phone ?? '',
      email: restaurantSettings.email ?? '',
      taxPercent: ((restaurantSettings.taxRateBps ?? 500) / 100).toFixed(2),
      servicePercent: ((restaurantSettings.serviceChargeBps ?? 500) / 100).toFixed(2),
      weekdayHours: restaurantSettings.openingHours?.['Mon-Fri'] ?? '12:00 PM - 11:00 PM',
      weekendHours: restaurantSettings.openingHours?.['Sat-Sun'] ?? '12:00 PM - 11:30 PM',
    });
  }, [restaurantSettings]);

  const createTableMut = useMutation({
    mutationFn: () =>
      apiRequest<AdminDiningTableDto>('/tables/admin', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({
          tableNumber: newTableNumber.trim(),
          label: newTableLabel.trim() || null,
          capacity: Math.max(1, Math.min(30, Number(newTableCapacity) || 4)),
          isActive: true,
        }),
      }),
    onSuccess: (created) => {
      setNewTableNumber('');
      setNewTableLabel('');
      setNewTableCapacity('4');
      setFeedback(`Dining Table ${created.tableNumber} added with a live QR standee.`);
      void qc.invalidateQueries({ queryKey: ['admin-tables', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to create table'),
  });

  const updateTableMut = useMutation({
    mutationFn: ({
      tableId,
      payload,
    }: {
      tableId: string;
      payload: { label?: string | null; capacity?: number; isActive?: boolean };
    }) =>
      apiRequest<AdminDiningTableDto>(`/tables/${tableId}`, {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated) => {
      setFeedback(`Updated Table ${updated.tableNumber}.`);
      void qc.invalidateQueries({ queryKey: ['admin-tables', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to update table'),
  });

  const rotateTokenMut = useMutation({
    mutationFn: (tableId: string) =>
      apiRequest<AdminDiningTableDto>(`/tables/${tableId}/rotate-token`, {
        method: 'POST',
        token: idToken!,
        restaurantId,
      }),
    onSuccess: (updated) => {
      setFeedback(`Rotated QR token for Table ${updated.tableNumber}. Previous standee links are revoked.`);
      void qc.invalidateQueries({ queryKey: ['admin-tables', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to rotate QR token'),
  });

  const assignStaffMut = useMutation({
    mutationFn: () =>
      apiRequest<StaffMemberDto>('/staff', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({
          email: staffEmail.trim(),
          displayName: staffName.trim() || undefined,
          role: staffRole,
        }),
      }),
    onSuccess: (member) => {
      setStaffEmail('');
      setStaffName('');
      setFeedback(`Assigned ${member.email} as ${member.role}.`);
      void qc.invalidateQueries({ queryKey: ['admin-staff', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to assign staff'),
  });

  const updateStaffMut = useMutation({
    mutationFn: ({
      membershipId,
      role,
      isActive,
    }: {
      membershipId: string;
      role?: UserRole;
      isActive?: boolean;
    }) =>
      apiRequest(`/staff/${membershipId}`, {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ role, isActive }),
      }),
    onSuccess: () => {
      setFeedback('Staff membership updated.');
      void qc.invalidateQueries({ queryKey: ['admin-staff', restaurantId] });
    },
    onError: (err) =>
      setFeedback(err instanceof Error ? err.message : 'Failed to update staff membership'),
  });

  const updateSettingsMut = useMutation({
    mutationFn: () => {
      const taxRateBps = Math.max(0, Math.min(3000, Math.round(Number(settingsForm.taxPercent) * 100)));
      const serviceChargeBps = Math.max(
        0,
        Math.min(3000, Math.round(Number(settingsForm.servicePercent) * 100))
      );

      return apiRequest<RestaurantSettingsDto>('/restaurants/current', {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({
          name: settingsForm.name.trim(),
          tagline: settingsForm.tagline.trim() || null,
          description: settingsForm.description.trim() || null,
          address: settingsForm.address.trim() || null,
          phone: settingsForm.phone.trim() || null,
          email: settingsForm.email.trim() || null,
          taxRateBps,
          serviceChargeBps,
          openingHours: {
            'Mon-Fri': settingsForm.weekdayHours.trim() || '12:00 PM - 11:00 PM',
            'Sat-Sun': settingsForm.weekendHours.trim() || '12:00 PM - 11:30 PM',
          },
        }),
      });
    },
    onSuccess: (updated) => {
      setFeedback(`Saved settings for ${updated.name}.`);
      void qc.invalidateQueries({ queryKey: ['admin-restaurant-settings', restaurantId] });
      void qc.invalidateQueries({ queryKey: ['public-restaurant'] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to save settings'),
  });

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staffMembers;
    return staffMembers.filter(
      (s) =>
        s.email.toLowerCase().includes(q) ||
        (s.displayName ?? '').toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
    );
  }, [staffMembers, staffSearch]);

  const filteredOrders = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return ordersLedger;
    return ordersLedger.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        (o.tableNumber ?? '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        o.paymentStatus.toLowerCase().includes(q)
    );
  }, [ordersLedger, ledgerSearch]);

  const filteredPayments = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return paymentsLedger;
    return paymentsLedger.filter(
      (p) =>
        p.orderNumber.toLowerCase().includes(q) ||
        (p.razorpayPaymentId ?? '').toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q)
    );
  }, [paymentsLedger, ledgerSearch]);

  const assignableRoles = STAFF_ROLES.filter((role) => isOwner || role !== 'OWNER');

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'tables', label: 'Tables & QR', icon: QrCode },
    { id: 'staff', label: 'Staff & Roles', icon: Users },
    { id: 'ledger', label: 'Orders & Payments', icon: Receipt },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <SiteHeader restaurantName={activeMembership?.restaurantName ?? 'Royal Bistro'} />
      <StaffWorkspaceNav />

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:py-8">
        {/* Left Navigation Sidebar */}
        <aside className="w-full shrink-0 lg:w-60">
          <div className="rounded-xl border border-white/10 bg-[#18130F] p-3">
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8D7D6D]">
              Admin Console
            </p>
            <nav aria-label="Admin sections" className="flex gap-1.5 overflow-x-auto lg:flex-col">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F28C28] text-[#140D08]'
                        : 'text-[#C8B9A6] hover:bg-white/5 hover:text-[#FAF4EA]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 space-y-6">
          {/* Top Bar */}
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium text-[#B8A898]">
                Admin / {activeMembership?.restaurantName ?? 'Royal Bistro'} /{' '}
                <span className="text-[#F28C28]">
                  {navItems.find((i) => i.id === activeTab)?.label}
                </span>
              </p>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FAF4EA]">
                {activeTab === 'analytics' && 'Business Analytics & Revenue'}
                {activeTab === 'tables' && 'Dining Tables & QR Codes'}
                {activeTab === 'staff' && 'Staff & Role Access'}
                {activeTab === 'ledger' && 'Order & Payment History'}
                {activeTab === 'settings' && 'Restaurant Settings'}
              </h1>
            </div>

            {activeTab === 'analytics' && (
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Analytics date range"
                  value={daysWindow}
                  onChange={(e) => setDaysWindow(Number(e.target.value))}
                  className="min-h-[40px] rounded-lg border border-white/12 bg-[#18130F] px-3 py-2 text-xs font-medium text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                >
                  <option value={14}>Last 14 Days</option>
                  <option value={30}>Last 30 Days</option>
                  <option value={60}>Last 60 Days</option>
                </select>
                <button
                  type="button"
                  onClick={() => void refetchAnalytics()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#18130F] px-3.5 py-2 text-xs font-semibold text-[#FAF4EA] hover:border-[#F28C28] whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>
            )}
          </div>

          {feedback && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F28C28]/40 bg-[#261A10] px-4 py-3 text-xs text-[#FAF4EA]">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="shrink-0 font-semibold text-[#F28C28] hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: ANALYTICS */}
          {activeTab === 'analytics' && (
            <>
              {analyticsLoading || !analytics ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-white/10 bg-[#18130F]"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {/* 5 Primary KPIs */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="rounded-xl border border-white/10 bg-[#18130F] p-4">
                      <p className="text-xs text-[#8D7D6D]">Today&apos;s Sales</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F28C28]">
                        {formatPaiseToINR(analytics.overview.todaySalesPaise)}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#B8A898]">
                        {analytics.overview.todayOrdersCount} orders today
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#18130F] p-4">
                      <p className="text-xs text-[#8D7D6D]">Total Orders</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#FAF4EA]">
                        {analytics.overview.totalOrdersCount}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#B8A898]">
                        {formatPaiseToINR(analytics.overview.totalRevenuePaise)} gross
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#18130F] p-4">
                      <p className="text-xs text-[#8D7D6D]">Active Tables</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
                        {analytics.overview.activeTablesCount}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#B8A898]">
                        Open QR dining sessions
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#18130F] p-4">
                      <p className="text-xs text-[#8D7D6D]">Pending Orders</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-400">
                        {analytics.overview.pendingOrdersCount}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#B8A898]">
                        In kitchen / service queue
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#18130F] p-4">
                      <p className="text-xs text-[#8D7D6D]">Avg Order Value</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#FAF4EA]">
                        {formatPaiseToINR(analytics.overview.averageOrderValuePaise)}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#B8A898]">
                        Tips: {formatPaiseToINR(analytics.overview.totalTipsPaise)}
                      </p>
                    </div>
                  </div>

                  {/* Settlement & Tips Strip */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#140F0B] px-4 py-3 text-xs">
                      <span className="text-[#8D7D6D]">Captured Online Revenue</span>
                      <span className="font-mono font-semibold tabular-nums text-emerald-400">
                        {formatPaiseToINR(analytics.overview.paidRevenuePaise)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#140F0B] px-4 py-3 text-xs">
                      <span className="text-[#8D7D6D]">Hospitality Tips Collected</span>
                      <span className="font-mono font-semibold tabular-nums text-[#F28C28]">
                        {formatPaiseToINR(analytics.overview.totalTipsPaise)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#140F0B] px-4 py-3 text-xs">
                      <span className="text-[#8D7D6D]">Refunded / Cancelled</span>
                      <span className="font-mono font-semibold tabular-nums text-red-300">
                        {formatPaiseToINR(analytics.overview.refundedPaise)} /{' '}
                        {analytics.overview.cancelledOrdersCount}
                      </span>
                    </div>
                  </div>

                  <AnalyticsChartsSection analytics={analytics} />
                </>
              )}
            </>
          )}

          {/* TAB 2: TABLES & QR CODES */}
          {activeTab === 'tables' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-white/10 bg-[#18130F] p-5">
                <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                  Add Dining Table
                </h2>
                <p className="mt-1 text-xs text-[#8D7D6D]">
                  Creates a new table with an unguessable 192-bit QR token ready to print or test.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newTableNumber.trim()) createTableMut.mutate();
                  }}
                  className="mt-4 grid gap-3 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={newTableNumber}
                    onChange={(e) => setNewTableNumber(e.target.value)}
                    placeholder="Table # (e.g. 11)"
                    className="min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={newTableLabel}
                    onChange={(e) => setNewTableLabel(e.target.value)}
                    placeholder="Label (e.g. Terrace Booth)"
                    className="min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none sm:col-span-2"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={newTableCapacity}
                      onChange={(e) => setNewTableCapacity(e.target.value)}
                      aria-label="Seats capacity"
                      className="w-20 min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs tabular-nums text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={createTableMut.isPending}
                      className="inline-flex flex-1 min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[#F28C28] px-4 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B] whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Add Table
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-white/10 bg-[#18130F] p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                      Public App URL for Scannable QR Codes
                    </h2>
                    <p className="mt-1 text-xs text-[#8D7D6D]">
                      {isPrivateDevPreviewOrigin()
                        ? 'Private dev preview detected — QR codes automatically target your public published URL so guests never hit login prompts on mobile.'
                        : 'QR codes encode this public origin so guests can scan and confirm their table from any mobile device.'}
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    savePublicQrOrigin(publicQrOriginInput);
                    const updated = getPublicAppOrigin(publicQrOriginInput);
                    setPublicQrOriginInput(updated);
                    setFeedback(`Updated QR standee target domain to ${updated}`);
                  }}
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="url"
                    value={publicQrOriginInput}
                    onChange={(e) => setPublicQrOriginInput(e.target.value)}
                    placeholder="https://ais-pre-..."
                    className="min-h-[44px] flex-1 rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-lg border border-[#F28C28]/40 bg-[#261A10] px-4 py-2 text-xs font-semibold text-[#F28C28] hover:bg-[#F28C28] hover:text-[#140D08] whitespace-nowrap"
                    >
                      Save QR URL
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        savePublicQrOrigin('');
                        const autoOrigin = getPublicAppOrigin();
                        setPublicQrOriginInput(autoOrigin);
                        setFeedback(`Reset QR standee URL to auto-detected public origin: ${autoOrigin}`);
                      }}
                      className="min-h-[44px] rounded-lg border border-white/12 px-3 py-2 text-xs text-[#B8A898] hover:text-[#FAF4EA] whitespace-nowrap"
                    >
                      Auto
                    </button>
                  </div>
                </form>
              </section>

              {tablesLoading ? (
                <p className="text-xs text-[#B8A898]">Loading dining tables...</p>
              ) : tables.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 bg-[#18130F] p-8 text-center text-xs text-[#8D7D6D]">
                  No dining tables found. Add your first table above to generate a scannable QR
                  menu code.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {tables.map((t) => (
                    <TableQrStandeeCard
                      key={t.id}
                      table={t}
                      restaurantSlug={restaurantSlug}
                      publicOrigin={resolvedPublicQrOrigin}
                      isBusy={updateTableMut.isPending || rotateTokenMut.isPending}
                      onCopyLink={(url, tableNumber) => {
                        void navigator.clipboard?.writeText(url);
                        setFeedback(`Copied public QR ordering link for Table ${tableNumber}.`);
                      }}
                      onRotateToken={(tableId) => rotateTokenMut.mutate(tableId)}
                      onUpdateTable={(tableId, payload) =>
                        updateTableMut.mutate({ tableId, payload })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: STAFF & ROLES */}
          {activeTab === 'staff' && (
            <div className="space-y-6">
              {canEditAdminConfig ? (
                <section className="rounded-xl border border-white/10 bg-[#18130F] p-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#F28C28]" />
                    <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                      Add or Invite Staff Member
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#8D7D6D]">
                    Assign Google sign-in email addresses to tenant-scoped staff roles.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (staffEmail.trim()) assignStaffMut.mutate();
                    }}
                    className="mt-4 grid gap-3 sm:grid-cols-4"
                  >
                    <input
                      type="email"
                      required
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="staff@royalbistro.com"
                      className="min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Display Name (optional)"
                      className="min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <select
                        value={staffRole}
                        onChange={(e) => setStaffRole(e.target.value as UserRole)}
                        className="flex-1 min-h-[42px] rounded-lg border border-white/12 bg-[#120D0A] px-2.5 py-2 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={assignStaffMut.isPending}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#F28C28] px-4 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B] whitespace-nowrap"
                      >
                        Assign
                      </button>
                    </div>
                  </form>
                </section>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#18130F] px-4 py-3 text-xs text-[#B8A898]">
                  Viewing staff directory in read-only mode. Only restaurant OWNER or ADMIN accounts
                  can invite or modify staff roles.
                </div>
              )}

              <section className="rounded-xl border border-white/10 bg-[#18130F] p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <h2 className="font-serif text-xl font-semibold text-[#FAF4EA]">
                    Team Directory ({filteredStaff.length})
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8D7D6D]" />
                    <input
                      type="text"
                      value={staffSearch}
                      onChange={(e) => setStaffSearch(e.target.value)}
                      placeholder="Filter by name, email, role..."
                      className="min-h-[38px] w-full rounded-lg border border-white/12 bg-[#120D0A] pl-8 pr-3 py-1.5 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                    />
                  </div>
                </div>

                {staffLoading ? (
                  <p className="mt-4 text-xs text-[#B8A898]">Loading staff directory...</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#8D7D6D]">
                          <th className="py-2.5 font-medium">Staff Member</th>
                          <th className="py-2.5 font-medium">Role</th>
                          <th className="py-2.5 font-medium">Status</th>
                          <th className="py-2.5 text-right font-medium">Added</th>
                          {canEditAdminConfig && <th className="py-2.5 text-right font-medium">Access</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {filteredStaff.map((member) => {
                          const canModifyRow =
                            canEditAdminConfig && (isOwner || member.role !== 'OWNER');
                          return (
                            <tr key={member.membershipId} className="hover:bg-white/[0.02]">
                              <td className="py-3">
                                <p className="font-medium text-[#FAF4EA]">
                                  {member.displayName || member.email.split('@')[0]}
                                </p>
                                <p className="text-[#8D7D6D]">{member.email}</p>
                              </td>
                              <td className="py-3">
                                {canModifyRow ? (
                                  <select
                                    aria-label={`Role for ${member.email}`}
                                    value={member.role}
                                    disabled={updateStaffMut.isPending}
                                    onChange={(e) =>
                                      updateStaffMut.mutate({
                                        membershipId: member.membershipId,
                                        role: e.target.value as UserRole,
                                      })
                                    }
                                    className="rounded-md border border-white/12 bg-[#120D0A] px-2 py-1 text-xs font-medium text-[#FAF4EA]"
                                  >
                                    {assignableRoles.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="font-semibold text-[#F28C28]">{member.role}</span>
                                )}
                              </td>
                              <td className="py-3">
                                <span
                                  className={`font-semibold ${
                                    member.isActive ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {member.isActive ? 'Active' : 'Suspended'}
                                </span>
                              </td>
                              <td className="py-3 text-right font-mono tabular-nums text-[#8D7D6D]">
                                {new Date(member.createdAt).toLocaleDateString('en-IN')}
                              </td>
                              {canEditAdminConfig && (
                                <td className="py-3 text-right">
                                  {canModifyRow && (
                                    <button
                                      type="button"
                                      disabled={updateStaffMut.isPending}
                                      onClick={() =>
                                        updateStaffMut.mutate({
                                          membershipId: member.membershipId,
                                          isActive: !member.isActive,
                                        })
                                      }
                                      className="rounded-lg border border-white/12 px-2.5 py-1 text-xs text-[#E7DCCD] hover:border-[#F28C28]"
                                    >
                                      {member.isActive ? 'Deactivate' : 'Activate'}
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: ORDERS & PAYMENTS LEDGER */}
          {activeTab === 'ledger' && (
            <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="inline-flex rounded-lg border border-white/10 bg-[#120D0A] p-1">
                  <button
                    type="button"
                    onClick={() => setLedgerMode('orders')}
                    className={`min-h-[34px] rounded-md px-3.5 text-xs font-semibold ${
                      ledgerMode === 'orders'
                        ? 'bg-[#F28C28] text-[#140D08]'
                        : 'text-[#B8A898] hover:text-[#FAF4EA]'
                    }`}
                  >
                    Order History
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerMode('payments')}
                    className={`min-h-[34px] rounded-md px-3.5 text-xs font-semibold ${
                      ledgerMode === 'payments'
                        ? 'bg-[#F28C28] text-[#140D08]'
                        : 'text-[#B8A898] hover:text-[#FAF4EA]'
                    }`}
                  >
                    Payment History
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8D7D6D]" />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Search order # or status..."
                      className="min-h-[38px] w-full rounded-lg border border-white/12 bg-[#120D0A] pl-8 pr-3 py-1.5 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (ledgerMode === 'orders') {
                        downloadCsv(
                          `${restaurantSlug}-orders.csv`,
                          ['Order #', 'Table', 'Status', 'Payment Status', 'Tip (INR)', 'Total (INR)', 'Created At'],
                          filteredOrders.map((o) => [
                            o.orderNumber,
                            o.tableNumber ?? '-',
                            o.status,
                            o.paymentStatus,
                            (o.tipPaise / 100).toFixed(2),
                            (o.totalPaise / 100).toFixed(2),
                            o.createdAt,
                          ])
                        );
                      } else {
                        downloadCsv(
                          `${restaurantSlug}-payments.csv`,
                          ['Order #', 'Table', 'Provider', 'Payment ID', 'Status', 'Amount (INR)', 'Refunded (INR)', 'Paid At'],
                          filteredPayments.map((p) => [
                            p.orderNumber,
                            p.tableNumber ?? '-',
                            p.provider,
                            p.razorpayPaymentId ?? '-',
                            p.status,
                            (p.amountPaise / 100).toFixed(2),
                            (p.refundedPaise / 100).toFixed(2),
                            p.paidAt ?? p.createdAt,
                          ])
                        );
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#120D0A] px-3 py-1.5 text-xs font-semibold text-[#FAF4EA] hover:border-[#F28C28] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              {ledgerMode === 'orders' ? (
                ordersLoading ? (
                  <p className="text-xs text-[#B8A898]">Loading orders...</p>
                ) : filteredOrders.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#8D7D6D]">No orders match your filter.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#8D7D6D]">
                          <th className="py-2.5 font-medium">Order #</th>
                          <th className="py-2.5 font-medium">Table</th>
                          <th className="py-2.5 font-medium">Status</th>
                          <th className="py-2.5 font-medium">Payment</th>
                          <th className="py-2.5 text-right font-medium">Tip</th>
                          <th className="py-2.5 text-right font-medium">Total</th>
                          <th className="py-2.5 text-right font-medium">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {filteredOrders.map((order) => (
                          <tr key={order.id} className="hover:bg-white/[0.02]">
                            <td className="py-2.5 font-mono font-semibold text-[#FAF4EA]">
                              {order.orderNumber}
                            </td>
                            <td className="py-2.5 font-mono tabular-nums text-[#C8B9A6]">
                              {order.tableNumber ? `T${order.tableNumber}` : '-'}
                            </td>
                            <td className="py-2.5 text-[#F28C28]">{order.status}</td>
                            <td className="py-2.5 text-[#C8B9A6]">{order.paymentStatus}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-[#B8A898]">
                              {formatPaiseToINR(order.tipPaise)}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#FAF4EA]">
                              {formatPaiseToINR(order.totalPaise)}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-[#8D7D6D]">
                              {new Date(order.createdAt).toLocaleString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : paymentsLoading ? (
                <p className="text-xs text-[#B8A898]">Loading payment ledger...</p>
              ) : filteredPayments.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D7D6D]">No payments match your filter.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[#8D7D6D]">
                        <th className="py-2.5 font-medium">Order #</th>
                        <th className="py-2.5 font-medium">Razorpay Payment ID</th>
                        <th className="py-2.5 font-medium">Status</th>
                        <th className="py-2.5 text-right font-medium">Amount</th>
                        <th className="py-2.5 text-right font-medium">Refunded</th>
                        <th className="py-2.5 text-right font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {filteredPayments.map((payment) => (
                        <tr key={payment.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 font-mono font-semibold text-[#FAF4EA]">
                            {payment.orderNumber}
                            {payment.tableNumber ? ` · T${payment.tableNumber}` : ''}
                          </td>
                          <td className="py-2.5 font-mono text-[#B8A898]">
                            {payment.razorpayPaymentId || payment.razorpayOrderId || '-'}
                          </td>
                          <td className="py-2.5 font-semibold text-[#F28C28]">{payment.status}</td>
                          <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#FAF4EA]">
                            {formatPaiseToINR(payment.amountPaise)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-red-300">
                            {formatPaiseToINR(payment.refundedPaise)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#8D7D6D]">
                            {new Date(payment.paidAt ?? payment.createdAt).toLocaleString('en-IN', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* TAB 5: RESTAURANT SETTINGS */}
          {activeTab === 'settings' && (
            <section className="rounded-xl border border-white/10 bg-[#18130F] p-5 sm:p-6">
              {settingsLoading ? (
                <p className="text-xs text-[#B8A898]">Loading restaurant settings...</p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (canEditAdminConfig) updateSettingsMut.mutate();
                  }}
                  className="space-y-5"
                >
                  {!canEditAdminConfig && (
                    <div className="rounded-lg border border-white/10 bg-[#120D0A] px-3.5 py-2.5 text-xs text-[#B8A898]">
                      Read-only settings view. Only OWNER or ADMIN roles may modify restaurant tax
                      rates and profile details.
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Restaurant Name</label>
                      <input
                        type="text"
                        required
                        disabled={!canEditAdminConfig}
                        value={settingsForm.name}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, name: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Tagline</label>
                      <input
                        type="text"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.tagline}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, tagline: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#C8B9A6]">Brand Description</label>
                      <textarea
                        rows={3}
                        disabled={!canEditAdminConfig}
                        value={settingsForm.description}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, description: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Contact Phone</label>
                      <input
                        type="text"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.phone}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, phone: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Contact Email</label>
                      <input
                        type="email"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.email}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, email: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#C8B9A6]">Address</label>
                      <input
                        type="text"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.address}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, address: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">GST / Tax Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="30"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.taxPercent}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, taxPercent: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 font-mono text-sm tabular-nums text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Service Charge (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="30"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.servicePercent}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, servicePercent: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 font-mono text-sm tabular-nums text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Weekday Hours (Mon–Fri)</label>
                      <input
                        type="text"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.weekdayHours}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, weekdayHours: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#C8B9A6]">Weekend Hours (Sat–Sun)</label>
                      <input
                        type="text"
                        disabled={!canEditAdminConfig}
                        value={settingsForm.weekendHours}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, weekendHours: e.target.value }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA] disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {canEditAdminConfig && (
                    <div className="flex justify-end border-t border-white/10 pt-4">
                      <button
                        type="submit"
                        disabled={updateSettingsMut.isPending}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F28C28] px-5 py-2 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B]"
                      >
                        {updateSettingsMut.isPending ? 'Saving Settings...' : 'Save Settings'}
                      </button>
                    </div>
                  )}
                </form>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
