import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_RESTAURANT,
  formatPaiseToINR,
  isBiryaniItem,
  isCoffeeItem,
  selectLandingSpecialsCarousel,
  selectTimePriorityDishes,
  sortCategoriesByPeriod,
  type MenuCategoryDto,
  type MenuItemDto,
} from '@dineflow/shared';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Flame,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { FoodDoodlePattern } from '@web/components/background/FoodDoodlePattern.tsx';
import { VintageIntroOverlay } from '@web/components/intro/VintageIntroOverlay.tsx';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { CategoryTileBar } from '@web/components/menu/CategoryTileBar.tsx';
import {
  DiningPeriodBanner,
  useLiveDiningPeriod,
} from '@web/components/menu/DiningPeriodBanner.tsx';
import { DishArtwork } from '@web/components/menu/DishArtwork.tsx';
import { DishCard } from '@web/components/menu/DishCard.tsx';
import { DishDetailSheet } from '@web/components/menu/DishDetailSheet.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { useCart } from '@web/features/ordering/context/CartContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';

interface PublicRestaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  openingHours?: Record<string, string> | null;
}

export function HomePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { addItem, addItems } = useCart();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [activeDish, setActiveDish] = useState<MenuItemDto | null>(null);

  const { activePeriod, isAuto, setPeriodSelection } = useLiveDiningPeriod();
  const [specialIndex, setSpecialIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  const { data: restaurant } = useQuery({
    queryKey: ['public-restaurant', DEFAULT_RESTAURANT.slug],
    queryFn: () => apiRequest<PublicRestaurant>(`/restaurants/${DEFAULT_RESTAURANT.slug}`),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['public-categories', DEFAULT_RESTAURANT.slug],
    queryFn: () =>
      apiRequest<MenuCategoryDto[]>(
        `/menu/categories?restaurantSlug=${DEFAULT_RESTAURANT.slug}`
      ),
  });

  const { data: allItems = [], isLoading: itemsLoading } = useQuery({
    queryKey: ['public-items-catalog', DEFAULT_RESTAURANT.slug],
    queryFn: () => {
      const params = new URLSearchParams({
        restaurantSlug: DEFAULT_RESTAURANT.slug,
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

  // Auto-rotating special dishes shown exclusively on the landing showcase on a time interval
  const rotatingSpecials = useMemo(
    () => selectLandingSpecialsCarousel(allItems, activePeriod, 6),
    [allItems, activePeriod]
  );

  useEffect(() => {
    setSpecialIndex(0);
  }, [activePeriod, rotatingSpecials.length]);

  useEffect(() => {
    if (rotatingSpecials.length <= 1 || carouselPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setSpecialIndex((prev) => (prev + 1) % rotatingSpecials.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [rotatingSpecials.length, carouselPaused, prefersReducedMotion]);

  const activeSpecialDish =
    rotatingSpecials[specialIndex % Math.max(1, rotatingSpecials.length)] ?? allItems[0] ?? null;

  // Priority dishes ordered by current time window (Morning/Evening -> Coffee & Drinks; Lunch -> Biryani & Combos; Night -> Dinner)
  const prioritizedDishes = useMemo(() => {
    const filtered = allItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categorySlug !== selectedCategory) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
    return selectTimePriorityDishes(filtered, activePeriod, 6);
  }, [allItems, selectedCategory, searchTerm, activePeriod]);

  // Dedicated Royal Biryani Collection
  const biryaniDishes = useMemo(() => {
    return allItems
      .filter((item) => isBiryaniItem(item) && item.isAvailable && !item.isArchived)
      .slice(0, 6);
  }, [allItems]);

  // Dedicated Artisan Coffee & Cooler Lounge
  const coffeeAndDrinks = useMemo(() => {
    const coffees = allItems.filter(
      (item) => isCoffeeItem(item) && item.isAvailable && !item.isArchived
    );
    const mocktails = allItems.filter(
      (item) =>
        item.categorySlug === 'beverages' &&
        item.isFeatured &&
        item.isAvailable &&
        !item.isArchived
    );
    return [...coffees.slice(0, 4), ...mocktails.slice(0, 2)].slice(0, 6);
  }, [allItems]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/menu?search=${encodeURIComponent(searchTerm.trim())}`);
    } else {
      navigate('/menu');
    }
  };

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterDone(true);
    setNewsletterEmail('');
  };

  const restaurantName = restaurant?.name ?? DEFAULT_RESTAURANT.name;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
      <VintageIntroOverlay restaurantName={restaurantName} />
      <ParallaxBackdrop />
      <SiteHeader restaurantName={restaurantName} />

      <main className="relative z-10">
        {/* BAND 1: Editorial Matte Charcoal Hero + Time-Interval Rotating Specials Showcase */}
        <section className="relative overflow-hidden bg-[#141513] pb-14 pt-8 sm:pb-20 sm:pt-12 lg:pt-16">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            {/* Left Editorial Content */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="min-w-0 lg:col-span-6"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#EB8A32]">
                Charcoal &amp; Copper Kitchen · {restaurantName}
              </p>

              <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.06] tracking-tight text-[#F6F2EA] sm:text-6xl text-balance">
                Savor the <span className="text-[#EB8A32]">Royal Flame</span>
              </h1>

              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#A8A49B]">
                {restaurant?.description ??
                  'Slow-cooked Bengal dum biryanis, artisan cold coffee, charcoal-seared kebabs, and fresh spices served table-side.'}
              </p>

              {/* Editorial Bordered Search Input */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-7 flex max-w-md items-center gap-3 rounded-full border border-[#F6F2EA]/18 bg-[#1B1C19] px-4 py-2 transition-colors focus-within:border-[#EB8A32]"
              >
                <Search className="h-4 w-4 shrink-0 text-[#A8A49B]" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search biryani, coffee, kebabs, or mocktails..."
                  className="w-full bg-transparent text-sm text-[#F6F2EA] placeholder:text-[#7E7A72] focus:outline-none"
                />
                <Link
                  to="/menu"
                  aria-label="Open menu filters"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#262824] text-[#F6F2EA] transition-colors hover:bg-[#EB8A32] hover:text-[#141513]"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </Link>
              </form>

              {/* Primary Ivory Action */}
              <div className="mt-7 flex flex-wrap items-center gap-5">
                <Link
                  to="/menu"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#F6F2EA] px-7 py-2.5 text-sm font-semibold text-[#141513] shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EB8A32] whitespace-nowrap"
                >
                  <span>Explore Full Menu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    const firstBiryani = biryaniDishes[0];
                    if (firstBiryani) setActiveDish(firstBiryani);
                    else navigate('/menu?category=biryani');
                  }}
                  className="text-sm font-medium text-[#D8D3C9] underline underline-offset-8 decoration-[#F6F2EA]/25 transition-colors hover:text-[#EB8A32] hover:decoration-[#EB8A32] whitespace-nowrap"
                >
                  Customize Dum Biryani
                </button>
              </div>

              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#F6F2EA]/10 pt-5 text-xs text-[#8F8B82]">
                <span>Open Daily · {restaurant?.openingHours?.mon_thu ?? '08:00 AM – 11:30 PM'}</span>
                <span>{restaurant?.address ?? 'Connaught Place, New Delhi'}</span>
              </div>
            </motion.div>

            {/* Right Showcase: Auto-Rotating Special Items Carousel (Time-Interval Crossfade) */}
            <div
              className="lg:col-span-6"
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={() => (activeSpecialDish ? setActiveDish(activeSpecialDish) : navigate('/menu'))}
                  aria-label={
                    activeSpecialDish
                      ? `Customize special dish ${activeSpecialDish.name}`
                      : 'Explore chef specials'
                  }
                  className="group relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB8A32] rounded-2xl"
                >
                  <div className="relative h-72 w-full overflow-hidden rounded-2xl sm:h-96">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeSpecialDish?.id ?? 'fallback-special'}
                        initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.02 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full w-full"
                      >
                        <DishArtwork
                          name={activeSpecialDish?.name ?? 'Mutton Biryani Solo'}
                          categorySlug={activeSpecialDish?.categorySlug ?? 'biryani'}
                          dietaryType={activeSpecialDish?.dietaryType ?? 'NON_VEG'}
                          imageUrl={activeSpecialDish?.imageUrl}
                          variant="smoky-hero"
                          blendHex="#141513"
                          className="h-full w-full"
                        />
                      </motion.div>
                    </AnimatePresence>

                    {/* Editorial Special Dish Caption tucked cleanly into lower smoke */}
                    {activeSpecialDish && (
                      <div className="pointer-events-none absolute inset-x-5 bottom-4 z-30 flex items-end justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#EB8A32]">
                            Chef&apos;s Special · {activeSpecialDish.categoryName}
                          </p>
                          <p className="mt-0.5 truncate font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
                            {activeSpecialDish.name}
                          </p>
                          {activeSpecialDish.description && (
                            <p className="mt-1 line-clamp-1 max-w-sm text-xs text-[#D8D3C9]">
                              {activeSpecialDish.description}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-base font-semibold tabular-nums text-[#F6F2EA] sm:text-lg">
                          {formatPaiseToINR(activeSpecialDish.pricePaise)}
                        </span>
                      </div>
                    )}
                  </div>
                </button>

                {/* Carousel Step & Prev/Next Controls */}
                {rotatingSpecials.length > 1 && (
                  <div className="mt-3 flex items-center justify-between gap-3 px-1">
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Special dishes">
                      {rotatingSpecials.map((special, idx) => {
                        const active = idx === specialIndex;
                        return (
                          <button
                            key={special.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-label={`Show special ${special.name}`}
                            onClick={() => setSpecialIndex(idx)}
                            className={`h-2 rounded-full transition-all duration-300 ${
                              active
                                ? 'w-7 bg-[#EB8A32]'
                                : 'w-2 bg-[#F6F2EA]/25 hover:bg-[#F6F2EA]/50'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Previous special"
                        onClick={() =>
                          setSpecialIndex(
                            (prev) => (prev - 1 + rotatingSpecials.length) % rotatingSpecials.length
                          )
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F6F2EA]/14 bg-[#1C1D1A] text-[#E7E2D8] transition-colors hover:border-[#EB8A32] hover:text-[#EB8A32]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next special"
                        onClick={() =>
                          setSpecialIndex((prev) => (prev + 1) % rotatingSpecials.length)
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F6F2EA]/14 bg-[#1C1D1A] text-[#E7E2D8] transition-colors hover:border-[#EB8A32] hover:text-[#EB8A32]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Time-Prioritized Category Bar */}
          <div className="mx-auto mt-10 max-w-6xl px-4 sm:px-6">
            <CategoryTileBar
              categories={orderedCategories}
              selectedSlug={selectedCategory}
              onSelect={setSelectedCategory}
            />
          </div>
        </section>

        {/* BAND 2: Time-of-Day Top Preferences with Food Doodle Pattern */}
        <section className="relative overflow-hidden border-y border-[#F6F2EA]/8 bg-[#1C1D1A] py-14 sm:py-20">
          <FoodDoodlePattern opacity={0.075} />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            <DiningPeriodBanner
              period={activePeriod}
              isAuto={isAuto}
              onChangePeriod={setPeriodSelection}
            />

            <div className="mt-8 flex items-center justify-between gap-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A8A49B]">
                Recommended Right Now ({prioritizedDishes.length})
              </p>
              <Link
                to="/menu"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#EB8A32] hover:underline whitespace-nowrap"
              >
                <span>Open Full Menu</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {itemsLoading ? (
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-80 animate-pulse rounded-2xl border border-[#F6F2EA]/10 bg-[#232522]/70"
                  />
                ))}
              </div>
            ) : prioritizedDishes.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#F6F2EA]/10 bg-[#141513]/70 p-8 text-center text-sm text-[#A8A49B]">
                No dishes match your active category or search filter.
              </div>
            ) : (
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {prioritizedDishes.map((item, idx) => (
                  <motion.div
                    key={item.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{
                      duration: 0.42,
                      delay: Math.min(idx * 0.05, 0.2),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  >
                    <DishCard
                      item={item}
                      isFavorite={Boolean(favorites[item.id])}
                      onToggleFavorite={toggleFavorite}
                      onSelect={setActiveDish}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* BAND 3: Dedicated Special Section — Royal Bengal Dum Biryani */}
        <section className="relative overflow-hidden bg-[#141513] py-16 sm:py-22">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col items-start justify-between gap-4 border-b border-[#F6F2EA]/10 pb-6 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#EB8A32]">
                  <Flame className="h-4 w-4" />
                  <span>Signature Handi Section</span>
                </div>
                <h2 className="mt-2 font-serif text-4xl font-semibold text-[#F6F2EA] sm:text-5xl">
                  Royal Dum Biryani
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A8A49B]">
                  Solo, Duet, Family, and Party handis layered with aged basmati, golden potato,
                  masala egg, and Veg Raita — customize with extra mutton, salted onion, desserts &amp;
                  digestive drinks.
                </p>
              </div>
              <Link
                to="/menu?category=biryani"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#F6F2EA]/18 bg-[#1C1D1A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F6F2EA] transition-colors hover:border-[#EB8A32] hover:text-[#EB8A32] whitespace-nowrap"
              >
                <span>All Biryanis ({biryaniDishes.length}+)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {biryaniDishes.map((biryani) => (
                <DishCard
                  key={biryani.id}
                  item={biryani}
                  isFavorite={Boolean(favorites[biryani.id])}
                  onToggleFavorite={toggleFavorite}
                  onSelect={setActiveDish}
                />
              ))}
            </div>
          </div>
        </section>

        {/* BAND 4: Dedicated Special Section — Artisan Coffee & Drinks Lounge */}
        <section className="relative overflow-hidden border-y border-[#F6F2EA]/8 bg-[#1C1D1A] py-16 sm:py-22">
          <FoodDoodlePattern opacity={0.07} />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col items-start justify-between gap-4 border-b border-[#F6F2EA]/10 pb-6 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#EB8A32]">
                  <Coffee className="h-4 w-4" />
                  <span>Morning &amp; Evening Barista Bar</span>
                </div>
                <h2 className="mt-2 font-serif text-4xl font-semibold text-[#F6F2EA] sm:text-5xl">
                  Artisan Coffee &amp; Coolers
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A8A49B]">
                  Choose chilled or steaming pours, dairy or oat milk, roasted syrups, and espresso
                  boosts — or unwind with Gondhoraj mocktails and chilled shakes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/menu?category=coffee"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F6F2EA] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#141513] transition-colors hover:bg-[#EB8A32] whitespace-nowrap"
                >
                  <span>Customize Coffee</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/menu?category=beverages"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#F6F2EA]/18 bg-[#141513] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F6F2EA] transition-colors hover:border-[#EB8A32] hover:text-[#EB8A32] whitespace-nowrap"
                >
                  <span>All Drinks &amp; Lassi</span>
                </Link>
              </div>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {coffeeAndDrinks.map((drink) => (
                <DishCard
                  key={drink.id}
                  item={drink}
                  isFavorite={Boolean(favorites[drink.id])}
                  onToggleFavorite={toggleFavorite}
                  onSelect={setActiveDish}
                />
              ))}
            </div>
          </div>
        </section>

        {/* BAND 5: Quiet Editorial Culinary Quote & Seasonal Invitations */}
        <section className="relative overflow-hidden bg-[#141513] py-16 sm:py-22">
          <div className="mx-auto max-w-3xl px-6 text-center">
            <blockquote className="font-serif text-2xl font-medium italic leading-relaxed text-[#F6F2EA] sm:text-4xl">
              &ldquo;Fire, patience, and whole hand-pounded spices turn every evening meal into a
              lingering memory around the table.&rdquo;
            </blockquote>
            <p className="mt-4 text-xs font-semibold tracking-[0.2em] uppercase text-[#EB8A32]">
              {restaurantName} · Charcoal &amp; Heritage Kitchen
            </p>

            <div className="mx-auto mt-14 max-w-xl border-t border-[#F6F2EA]/10 pt-12">
              <h2 className="font-serif text-3xl font-semibold text-[#F6F2EA] sm:text-4xl">
                Seasonal Invitations
              </h2>
              <p className="mt-2 text-sm text-[#A8A49B]">
                Receive tasting announcements and special dining evenings at {restaurantName}.
              </p>

              {newsletterDone ? (
                <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-5 py-3 text-sm text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>You&apos;re on the guest list for seasonal menus.</span>
                </div>
              ) : (
                <form
                  onSubmit={handleNewsletterSubmit}
                  className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:rounded-full sm:border sm:border-[#F6F2EA]/16 sm:bg-[#F6F2EA] sm:p-1.5"
                >
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Your Email"
                    className="min-h-[44px] w-full rounded-full bg-[#F6F2EA] px-5 text-sm text-[#141513] placeholder:text-[#6B675E] focus:outline-none sm:bg-transparent"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-full bg-[#141513] px-7 py-2 text-xs font-semibold uppercase tracking-wider text-[#F6F2EA] transition-colors hover:bg-[#EB8A32] hover:text-[#141513] whitespace-nowrap shrink-0"
                  >
                    Subscribe
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter
        restaurantName={restaurantName}
        address={restaurant?.address}
        phone={restaurant?.phone}
        email={restaurant?.email}
      />

      <DishDetailSheet
        item={activeDish}
        catalogItems={allItems}
        isFavorite={activeDish ? Boolean(favorites[activeDish.id]) : false}
        onToggleFavorite={toggleFavorite}
        onClose={() => setActiveDish(null)}
        onAddToCart={addItem}
        onAddItemsToCart={addItems}
      />
    </div>
  );
}
