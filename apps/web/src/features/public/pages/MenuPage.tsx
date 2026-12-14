import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_RESTAURANT,
  isBiryaniItem,
  isCoffeeItem,
  sortCategoriesByPeriod,
  sortItemsByPeriod,
  type DietaryType,
  type MenuCategoryDto,
  type MenuItemDto,
} from '@dineflow/shared';
import { Coffee, Flame, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FoodDoodlePattern } from '@web/components/background/FoodDoodlePattern.tsx';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { CategoryTileBar } from '@web/components/menu/CategoryTileBar.tsx';
import {
  DiningPeriodBanner,
  useLiveDiningPeriod,
} from '@web/components/menu/DiningPeriodBanner.tsx';
import { DishCard } from '@web/components/menu/DishCard.tsx';
import { DishDetailSheet } from '@web/components/menu/DishDetailSheet.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { useCart } from '@web/features/ordering/context/CartContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';

const dietaryFilters: Array<{ value: '' | DietaryType; label: string }> = [
  { value: '', label: 'All Diets' },
  { value: 'VEG', label: 'Veg' },
  { value: 'NON_VEG', label: 'Non-Veg' },
  { value: 'VEGAN', label: 'Vegan' },
  { value: 'EGG', label: 'Egg' },
];

export function MenuPage() {
  const { addItem, addItems } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get('category') || 'all'
  );
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [dietaryType, setDietaryType] = useState<'' | DietaryType>('');
  const [sortBy, setSortBy] = useState<'time_priority' | 'featured' | 'price_asc' | 'price_desc' | 'name'>(
    'time_priority'
  );
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [activeDish, setActiveDish] = useState<MenuItemDto | null>(null);

  const { activePeriod, isAuto, setPeriodSelection } = useLiveDiningPeriod();

  const { data: categories = [] } = useQuery({
    queryKey: ['public-categories', DEFAULT_RESTAURANT.slug],
    queryFn: () =>
      apiRequest<MenuCategoryDto[]>(
        `/menu/categories?restaurantSlug=${DEFAULT_RESTAURANT.slug}`
      ),
  });

  // Always fetch full active catalog so Biryani/Coffee combination builders have Raita, Salted Onion, Desserts, and Drinks
  const {
    data: allCatalogItems = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['public-menu-full-catalog', DEFAULT_RESTAURANT.slug],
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

  const visibleItems = useMemo(() => {
    const filtered = allCatalogItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categorySlug !== selectedCategory) return false;
      if (dietaryType && item.dietaryType !== dietaryType) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const nameMatch = item.name.toLowerCase().includes(q);
        const descMatch = item.description?.toLowerCase().includes(q) ?? false;
        const catMatch = item.categoryName.toLowerCase().includes(q);
        if (!nameMatch && !descMatch && !catMatch) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...filtered].sort((a, b) => a.pricePaise - b.pricePaise || a.name.localeCompare(b.name));
    }
    if (sortBy === 'price_desc') {
      return [...filtered].sort((a, b) => b.pricePaise - a.pricePaise || a.name.localeCompare(b.name));
    }
    if (sortBy === 'name') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'featured') {
      return [...filtered].sort((a, b) =>
        a.isFeatured !== b.isFeatured ? (a.isFeatured ? -1 : 1) : a.name.localeCompare(b.name)
      );
    }
    return sortItemsByPeriod(filtered, activePeriod);
  }, [allCatalogItems, selectedCategory, dietaryType, searchTerm, sortBy, activePeriod]);

  const showSpecialSpotlightSections =
    selectedCategory === 'all' && !searchTerm.trim() && !dietaryType && sortBy === 'time_priority';

  const biryaniSpecials = useMemo(
    () => visibleItems.filter((item) => isBiryaniItem(item)).slice(0, 6),
    [visibleItems]
  );

  const coffeeSpecials = useMemo(
    () => visibleItems.filter((item) => isCoffeeItem(item)).slice(0, 6),
    [visibleItems]
  );

  const handleCategoryChange = (slug: string) => {
    setSelectedCategory(slug);
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') next.delete('category');
    else next.set('category', slug);
    setSearchParams(next, { replace: true });
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
      <FoodDoodlePattern opacity={0.055} />
      <ParallaxBackdrop />
      <SiteHeader restaurantName={DEFAULT_RESTAURANT.name} />

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#EB8A32]">
            {DEFAULT_RESTAURANT.name} Kitchen
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#F6F2EA] sm:text-5xl">
            Curated Full Menu
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A8A49B]">
            Ordered automatically for the current dining hour. Click any Biryani or Coffee item to
            launch its dedicated customizer and meal combination builder.
          </p>
        </div>

        {/* Time-of-Day Dynamic Menu Window Banner */}
        <div className="mt-6">
          <DiningPeriodBanner
            period={activePeriod}
            isAuto={isAuto}
            onChangePeriod={setPeriodSelection}
            compact
          />
        </div>

        {/* Filter & Search Bar */}
        <div className="mt-6 space-y-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 items-center gap-3 rounded-2xl border border-[#F6F2EA]/12 bg-[#1C1D1A] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-[#A8A49B]" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search biryani, coffee, momo, tandoor, curries, or mocktails..."
                className="w-full bg-transparent text-sm text-[#F6F2EA] placeholder:text-[#7E7A72] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-1">
                {dietaryFilters.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => setDietaryType(f.value)}
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      dietaryType === f.value
                        ? 'bg-[#F6F2EA] text-[#141513]'
                        : 'text-[#A8A49B] hover:text-[#F6F2EA]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort menu items"
                className="min-h-[42px] rounded-xl border border-[#F6F2EA]/10 bg-[#1C1D1A] px-3 py-2 text-xs font-medium text-[#F6F2EA] focus:border-[#EB8A32] focus:outline-none"
              >
                <option value="time_priority">Time-of-Day Priority</option>
                <option value="featured">Featured First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="name">Alphabetical</option>
              </select>
            </div>
          </div>

          <CategoryTileBar
            categories={orderedCategories}
            selectedSlug={selectedCategory}
            onSelect={handleCategoryChange}
          />
        </div>

        {/* Special Quick Sections on All Menu */}
        {showSpecialSpotlightSections && !isLoading && (
          <div className="mt-10 space-y-12">
            {/* Special Coffee & Barista Section at Top for Morning & Evening */}
            {(activePeriod === 'morning' || activePeriod === 'evening') && coffeeSpecials.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-[#F6F2EA]/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Coffee className="h-4 w-4 text-[#EB8A32]" />
                    <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
                      Coffee &amp; Morning Barista Favorites
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCategoryChange('coffee')}
                    className="text-xs font-semibold uppercase tracking-wider text-[#EB8A32] hover:underline whitespace-nowrap"
                  >
                    Customize Coffee
                  </button>
                </div>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {coffeeSpecials.slice(0, 3).map((item) => (
                    <DishCard
                      key={`coffee-spot-${item.id}`}
                      item={item}
                      isFavorite={Boolean(favorites[item.id])}
                      onToggleFavorite={toggleFavorite}
                      onSelect={setActiveDish}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Dedicated Special Biryani Section */}
            {biryaniSpecials.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-[#F6F2EA]/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#EB8A32]" />
                    <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
                      Royal Dum Biryani Section
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCategoryChange('biryani')}
                    className="text-xs font-semibold uppercase tracking-wider text-[#EB8A32] hover:underline whitespace-nowrap"
                  >
                    View All Biryanis
                  </button>
                </div>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {biryaniSpecials.slice(0, 3).map((item) => (
                    <DishCard
                      key={`biryani-spot-${item.id}`}
                      item={item}
                      isFavorite={Boolean(favorites[item.id])}
                      onToggleFavorite={toggleFavorite}
                      onSelect={setActiveDish}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Full Ordered Dish Grid */}
        {error ? (
          <div className="mt-10 rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-red-200">
            Unable to load menu items right now. Please try again shortly.
          </div>
        ) : isLoading ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((slot) => (
              <div
                key={slot}
                className="h-72 animate-pulse rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A]/60"
              />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A]/80 p-10 text-center text-sm text-[#A8A49B]">
            No dishes found matching your filters.
          </div>
        ) : (
          <div className="mt-10">
            <div className="mb-5 flex items-center justify-between border-b border-[#F6F2EA]/10 pb-3">
              <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA]">
                {selectedCategory === 'all'
                  ? 'Complete Kitchen Selection'
                  : orderedCategories.find((c) => c.slug === selectedCategory)?.name ?? 'Dishes'}
              </h2>
              <span className="text-xs tabular-nums text-[#A8A49B]">
                {visibleItems.length} {visibleItems.length === 1 ? 'dish' : 'dishes'}
              </span>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => (
                <DishCard
                  key={item.id}
                  item={item}
                  isFavorite={Boolean(favorites[item.id])}
                  onToggleFavorite={toggleFavorite}
                  onSelect={setActiveDish}
                />
              ))}
            </div>
          </div>
        )}
      </main>

      <SiteFooter restaurantName={DEFAULT_RESTAURANT.name} />

      <DishDetailSheet
        item={activeDish}
        catalogItems={allCatalogItems}
        isFavorite={activeDish ? Boolean(favorites[activeDish.id]) : false}
        onToggleFavorite={toggleFavorite}
        onClose={() => setActiveDish(null)}
        onAddToCart={addItem}
        onAddItemsToCart={addItems}
      />
    </div>
  );
}
