import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPaiseToINR,
  sortCategoriesByPeriod,
  sortItemsByPeriod,
  type DietaryType,
  type MenuCategoryDto,
  type MenuItemDto,
  type QrTableSessionResolutionDto,
} from '@dineflow/shared';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Users,
  Utensils,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FoodDoodlePattern } from '@web/components/background/FoodDoodlePattern.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { CategoryTileBar } from '@web/components/menu/CategoryTileBar.tsx';
import {
  DiningPeriodBanner,
  useLiveDiningPeriod,
} from '@web/components/menu/DiningPeriodBanner.tsx';
import { DishCard } from '@web/components/menu/DishCard.tsx';
import { DishDetailSheet } from '@web/components/menu/DishDetailSheet.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { BookingConfirmedTransition } from '@web/features/ordering/components/BookingConfirmedTransition.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { saveOrderSessionContext, useCart } from '../context/CartContext.tsx';

const dietaryFilters: Array<{ value: '' | DietaryType; label: string }> = [
  { value: '', label: 'All Diets' },
  { value: 'VEG', label: 'Veg' },
  { value: 'NON_VEG', label: 'Non-Veg' },
  { value: 'VEGAN', label: 'Vegan' },
];

function getBookingStorageKey(sessionToken: string, tableToken: string): string {
  return `dineflow_table_confirmed_${sessionToken}_${tableToken}`;
}

function readBookingConfirmed(sessionToken: string, tableToken: string): boolean {
  try {
    return sessionStorage.getItem(getBookingStorageKey(sessionToken, tableToken)) === 'confirmed';
  } catch {
    return false;
  }
}

function writeBookingConfirmed(sessionToken: string, tableToken: string): void {
  try {
    sessionStorage.setItem(getBookingStorageKey(sessionToken, tableToken), 'confirmed');
  } catch {
    // Ignore storage unavailability in restricted mobile contexts
  }
}

export function TableOrderingPage() {
  const { slug = 'royal-bistro', tableToken = '' } = useParams<{
    slug: string;
    tableToken: string;
  }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dietaryType, setDietaryType] = useState<'' | DietaryType>('');
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [activeDish, setActiveDish] = useState<MenuItemDto | null>(null);

  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [showBookingSuccess, setShowBookingSuccess] = useState(false);
  const [guestCount, setGuestCount] = useState(2);
  const [guestName, setGuestName] = useState('');

  const cart = useCart();

  const {
    data: tableSession,
    isLoading: sessionLoading,
    error: sessionError,
  } = useQuery({
    queryKey: ['qr-table-session', slug, tableToken],
    enabled: Boolean(slug && tableToken),
    retry: false,
    queryFn: () =>
      apiRequest<QrTableSessionResolutionDto>(
        `/tables/qr/${encodeURIComponent(slug)}/${encodeURIComponent(tableToken)}`
      ),
  });

  useEffect(() => {
    if (!tableSession || !tableToken) return;
    const clampedGuests = Math.max(
      1,
      Math.min(tableSession.table.capacity, tableSession.session.guestCount || 2)
    );
    setGuestCount(clampedGuests);
    setBookingConfirmed(readBookingConfirmed(tableSession.session.sessionToken, tableToken));
  }, [tableSession, tableToken]);

  useEffect(() => {
    if (tableSession && tableToken && bookingConfirmed) {
      cart.bindTableSession({
        slug,
        tableToken,
        restaurant: tableSession.restaurant,
        table: tableSession.table,
        sessionToken: tableSession.session.sessionToken,
      });
    }
  }, [bookingConfirmed, cart.bindTableSession, slug, tableSession, tableToken]);

  const confirmBookingMut = useMutation({
    mutationFn: () =>
      apiRequest<QrTableSessionResolutionDto>(
        `/tables/qr/${encodeURIComponent(slug)}/${encodeURIComponent(tableToken)}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({
            guestCount,
            guestName: guestName.trim() || undefined,
          }),
        }
      ),
    onSuccess: (confirmed) => {
      queryClient.setQueryData(['qr-table-session', slug, tableToken], confirmed);
      writeBookingConfirmed(confirmed.session.sessionToken, tableToken);
      cart.bindTableSession({
        slug,
        tableToken,
        restaurant: confirmed.restaurant,
        table: confirmed.table,
        sessionToken: confirmed.session.sessionToken,
      });
      setBookingConfirmed(true);
      setShowBookingSuccess(true);
    },
  });

  const { activePeriod, isAuto, setPeriodSelection } = useLiveDiningPeriod();

  const { data: categories = [] } = useQuery({
    queryKey: ['table-categories', slug],
    enabled: Boolean(tableSession && bookingConfirmed),
    queryFn: () =>
      apiRequest<MenuCategoryDto[]>(`/menu/categories?restaurantSlug=${encodeURIComponent(slug)}`),
  });

  const { data: allCatalogItems = [], isLoading: itemsLoading } = useQuery({
    queryKey: ['table-menu-items-catalog', slug],
    enabled: Boolean(tableSession && bookingConfirmed),
    queryFn: () => {
      const params = new URLSearchParams({
        restaurantSlug: slug,
        sort: 'featured',
        limit: '250',
      });
      return apiRequest<MenuItemDto[]>(`/menu/items?${params.toString()}`);
    },
  });

  const orderedCategories = useMemo(
    () => sortCategoriesByPeriod(categories, activePeriod),
    [categories, activePeriod]
  );

  const items = useMemo(() => {
    const filtered = allCatalogItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categorySlug !== selectedCategory) return false;
      if (dietaryType && item.dietaryType !== dietaryType) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description?.toLowerCase().includes(q) ?? false) ||
          item.categoryName.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return sortItemsByPeriod(filtered, activePeriod);
  }, [allCatalogItems, selectedCategory, dietaryType, searchTerm, activePeriod]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (sessionLoading) {
    return (
      <div className="relative min-h-screen bg-[#141513] text-[#F6F2EA]">
        <ParallaxBackdrop />
        <SiteHeader />
        <main className="relative z-10 mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-8 text-center text-sm text-[#A8A49B]">
            Validating table QR code and preparing your dining table...
          </div>
        </main>
      </div>
    );
  }

  if (sessionError || !tableSession) {
    return (
      <div className="relative min-h-screen bg-[#141513] text-[#F6F2EA]">
        <ParallaxBackdrop />
        <SiteHeader />
        <main className="relative z-10 mx-auto max-w-xl px-4 py-16 sm:px-6">
          <div className="rounded-3xl border border-red-400/30 bg-[#1C1D1A] p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-300">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-serif text-3xl font-semibold text-[#F6F2EA]">
              Table QR Not Recognized
            </h1>
            <p className="mt-2 text-sm text-[#A8A49B]">
              {sessionError instanceof Error
                ? sessionError.message
                : 'This table QR code appears invalid or expired. Please scan the standee at your table or ask our host.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/menu"
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#F6F2EA] px-6 py-2.5 text-sm font-semibold text-[#141513]"
              >
                Browse Public Menu
              </Link>
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center rounded-full border border-[#F6F2EA]/16 px-6 py-2.5 text-sm font-medium text-[#E7E2D8]"
              >
                Return Home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const { restaurant, table, session, activeOrders } = tableSession;
  const latestOrder = activeOrders[0] ?? null;

  // STEP 1: Confirm Table Booking Form
  if (!bookingConfirmed) {
    const presetCount = Math.min(table.capacity, 8);
    const guestOptions = Array.from({ length: presetCount }, (_, index) => index + 1);

    return (
      <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
        <FoodDoodlePattern opacity={0.06} />
        <ParallaxBackdrop />
        <SiteHeader restaurantName={restaurant.name} />

        <main className="relative z-10 mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-12">
          <section className="rounded-3xl border border-[#EB8A32]/35 bg-[#1C1D1A] p-6 shadow-2xl sm:p-8">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#EB8A32]">
              <Utensils className="h-4 w-4" />
              <span>Table Check-In · {restaurant.name}</span>
            </div>

            <h1 className="mt-3 font-serif text-3xl font-semibold text-[#F6F2EA] sm:text-4xl">
              Confirm Table {table.tableNumber}
            </h1>
            <p className="mt-1.5 text-sm text-[#A8A49B]">
              {table.label
                ? `${table.label} · Confirm your seats to unlock live kitchen ordering.`
                : 'Confirm your party size below to check in and browse tonight’s menu.'}
            </p>

            {/* Table Summary Strip */}
            <div className="mt-6 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-[#F6F2EA]/10 bg-[#141513] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#8F8B82]">Table</p>
                <p className="mt-1 font-mono text-base font-semibold text-[#F6F2EA]">
                  {table.tableNumber}
                </p>
              </div>
              <div className="rounded-2xl border border-[#F6F2EA]/10 bg-[#141513] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#8F8B82]">Seats</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#F6F2EA]">
                  Up to {table.capacity}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <p className="text-[11px] uppercase tracking-wider text-emerald-300/80">Status</p>
                <p className="mt-1 text-sm font-semibold text-emerald-300">Ready</p>
              </div>
            </div>

            {/* Guest Count Selection */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                confirmBookingMut.mutate();
              }}
              className="mt-6 space-y-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E7E2D8]">
                    <Users className="h-3.5 w-3.5 text-[#EB8A32]" />
                    <span>Number of Guests</span>
                  </label>
                  <span className="text-xs font-mono tabular-nums text-[#A8A49B]">
                    {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'}
                  </span>
                </div>

                {table.capacity <= 8 ? (
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {guestOptions.map((count) => {
                      const selected = guestCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setGuestCount(count)}
                          className={`min-h-[44px] rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                            selected
                              ? 'border-[#F6F2EA] bg-[#F6F2EA] text-[#141513]'
                              : 'border-[#F6F2EA]/12 bg-[#141513] text-[#F6F2EA] hover:border-[#EB8A32]/60'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#F6F2EA]/12 bg-[#141513] p-2">
                    <button
                      type="button"
                      onClick={() => setGuestCount((prev) => Math.max(1, prev - 1))}
                      aria-label="Decrease guest count"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#F6F2EA]/12 bg-[#1C1D1A] text-[#F6F2EA] hover:border-[#EB8A32]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-mono text-xl font-semibold tabular-nums text-[#F6F2EA]">
                      {guestCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGuestCount((prev) => Math.min(table.capacity, prev + 1))}
                      aria-label="Increase guest count"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#F6F2EA]/12 bg-[#1C1D1A] text-[#F6F2EA] hover:border-[#EB8A32]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="booking-guest-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#E7E2D8]"
                >
                  Your Name (Optional)
                </label>
                <input
                  id="booking-guest-name"
                  type="text"
                  maxLength={80}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter your name for table service"
                  className="mt-2 min-h-[44px] w-full rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-sm text-[#F6F2EA] placeholder:text-[#7E7A72] focus:border-[#EB8A32] focus:outline-none"
                />
              </div>

              {confirmBookingMut.error && (
                <div className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                  {confirmBookingMut.error instanceof Error
                    ? confirmBookingMut.error.message
                    : 'Unable to confirm table booking. Please try again.'}
                </div>
              )}

              <button
                type="submit"
                disabled={confirmBookingMut.isPending}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#F6F2EA] px-6 py-3 text-sm font-semibold text-[#141513] shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-colors hover:bg-[#EB8A32] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {confirmBookingMut.isPending
                    ? 'Confirming Table...'
                    : `Confirm Table ${table.tableNumber}`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {latestOrder && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F2EA]/10 pt-4 text-xs text-[#A8A49B]">
                <span>
                  Active order on Table {table.tableNumber}:{' '}
                  <strong className="text-[#F6F2EA]">{latestOrder.orderNumber}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const currentPath = `/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(tableToken)}`;
                    saveOrderSessionContext(latestOrder.id, session.sessionToken, currentPath);
                    navigate(`/orders/${latestOrder.id}`, {
                      state: {
                        sessionToken: session.sessionToken,
                        returnPath: currentPath,
                      },
                    });
                  }}
                  className="min-h-[36px] font-semibold text-[#EB8A32] underline underline-offset-4 whitespace-nowrap"
                >
                  Track Active Order
                </button>
              </div>
            )}
          </section>
        </main>
      </div>
    );
  }

  // STEP 2: Classy "Thank You for Booking" Animated Transition before entering the Menu
  if (showBookingSuccess) {
    return (
      <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
        <FoodDoodlePattern opacity={0.07} />
        <ParallaxBackdrop />
        <SiteHeader restaurantName={restaurant.name} />

        <main className="relative z-10 mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
          <BookingConfirmedTransition
            tableNumber={table.tableNumber}
            guestCount={session.guestCount}
            guestName={guestName.trim() || undefined}
            restaurantName={restaurant.name}
            onContinueToMenu={() => setShowBookingSuccess(false)}
          />
        </main>
      </div>
    );
  }

  // STEP 3: Confirmed Table Live Food Menu
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] pb-28 text-[#F6F2EA]">
      <ParallaxBackdrop />
      <SiteHeader restaurantName={restaurant.name} />

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Table Session Header Card */}
        <section className="rounded-3xl border border-[#EB8A32]/30 bg-[#1C1D1A] p-5 shadow-xl sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#EB8A32]">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Table Booking Confirmed</span>
                <span aria-hidden="true">&middot;</span>
                <span>{restaurant.name}</span>
              </div>
              <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#F6F2EA] sm:text-4xl">
                Table {table.tableNumber}
                {table.label ? (
                  <span className="ml-2 text-lg font-normal text-[#A8A49B] sm:text-xl">
                    · {table.label}
                  </span>
                ) : null}
              </h1>
              <p className="mt-1 text-xs text-[#A8A49B] sm:text-sm">
                Checked in for{' '}
                <strong className="tabular-nums text-[#F6F2EA]">
                  {session.guestCount} {session.guestCount === 1 ? 'Guest' : 'Guests'}
                </strong>{' '}
                (up to {table.capacity} seats) · Orders fire straight to the kitchen.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setBookingConfirmed(false)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#F6F2EA]/16 bg-[#141513] px-4 py-2 text-xs font-medium text-[#E7E2D8] hover:border-[#EB8A32] whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5 text-[#EB8A32]" />
                <span>Edit Guests</span>
              </button>

              {latestOrder && (
                <button
                  type="button"
                  onClick={() => {
                    const currentPath = `/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(tableToken)}`;
                    saveOrderSessionContext(latestOrder.id, session.sessionToken, currentPath);
                    navigate(`/orders/${latestOrder.id}`, {
                      state: {
                        sessionToken: session.sessionToken,
                        returnPath: currentPath,
                      },
                    });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#F6F2EA]/16 bg-[#141513] px-4 py-2 text-xs font-semibold text-[#F6F2EA] hover:border-[#EB8A32] whitespace-nowrap"
                >
                  <Receipt className="h-4 w-4 text-[#EB8A32]" />
                  <span>
                    Active Session ({activeOrders.length}{' '}
                    {activeOrders.length === 1 ? 'Order' : 'Orders'})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => cart.setCartOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F6F2EA] px-5 py-2 text-xs font-semibold text-[#141513] shadow-[0_6px_20px_rgba(0,0,0,0.35)] hover:bg-[#EB8A32] whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Cart ({cart.itemCount})</span>
                {cart.subtotalPaise > 0 && (
                  <span className="tabular-nums">&middot; {formatPaiseToINR(cart.subtotalPaise)}</span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Time-of-Day Preference Bar */}
        <section className="mt-6">
          <DiningPeriodBanner
            period={activePeriod}
            isAuto={isAuto}
            onChangePeriod={setPeriodSelection}
            compact
          />
        </section>

        {/* Search, Dietary Filter & Categories */}
        <section className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 items-center gap-3 rounded-2xl border border-[#F6F2EA]/12 bg-[#1C1D1A] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-[#A8A49B]" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search dishes for your table..."
                className="w-full bg-transparent text-sm text-[#F6F2EA] placeholder:text-[#7E7A72] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-1">
              {dietaryFilters.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => setDietaryType(f.value)}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    dietaryType === f.value
                      ? 'bg-[#F6F2EA] text-[#141513]'
                      : 'text-[#A8A49B] hover:text-[#F6F2EA]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <CategoryTileBar
            categories={orderedCategories}
            selectedSlug={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </section>

        {/* Active Session Recent Orders Strip */}
        {activeOrders.length > 0 && (
          <section className="mt-6 rounded-2xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#E7E2D8]">
                <Clock className="h-4 w-4 text-[#EB8A32]" />
                <span>
                  Recent kitchen order: <strong>{activeOrders[0].orderNumber}</strong> · Status:{' '}
                  <span className="text-[#EB8A32]">{activeOrders[0].status}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const currentPath = `/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(tableToken)}`;
                  saveOrderSessionContext(activeOrders[0].id, session.sessionToken, currentPath);
                  navigate(`/orders/${activeOrders[0].id}`, {
                    state: {
                      sessionToken: session.sessionToken,
                      returnPath: currentPath,
                    },
                  });
                }}
                className="min-h-[36px] text-xs font-semibold text-[#EB8A32] underline underline-offset-4 whitespace-nowrap"
              >
                Track Live Status
              </button>
            </div>
          </section>
        )}

        {/* Dish Grid */}
        {itemsLoading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((slot) => (
              <div
                key={slot}
                className="h-72 animate-pulse rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A]/70"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-10 text-center text-sm text-[#A8A49B]">
            No dishes match your current selection.
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <DishCard
                key={item.id}
                item={item}
                isFavorite={Boolean(favorites[item.id])}
                onToggleFavorite={toggleFavorite}
                onSelect={setActiveDish}
              />
            ))}
          </div>
        )}
      </main>

      <DishDetailSheet
        item={activeDish}
        catalogItems={allCatalogItems}
        isFavorite={activeDish ? Boolean(favorites[activeDish.id]) : false}
        onToggleFavorite={toggleFavorite}
        onClose={() => setActiveDish(null)}
        onAddToCart={cart.addItem}
        onAddItemsToCart={cart.addItems}
      />
    </div>
  );
}
