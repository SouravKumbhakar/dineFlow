import { useQuery } from '@tanstack/react-query';
import { DEFAULT_RESTAURANT, type MenuItemDto } from '@dineflow/shared';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { DishArtwork } from '@web/components/menu/DishArtwork.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { apiRequest } from '@web/lib/api-client.ts';

const roomHighlights = [
  {
    title: 'The Grand Archway',
    subtitle: 'Hand-burnished brass lanterns & warm walnut paneling',
    slug: 'main-course',
  },
  {
    title: 'Private Courtyard',
    subtitle: 'Intimate eight-seat garden alcove for celebrations',
    slug: 'biryani',
  },
  {
    title: 'Charcoal Hearth Bar',
    subtitle: 'Open tandoor theatre and smoked botanical infusions',
    slug: 'beverages',
  },
];

export function GalleryPage() {
  const { data: items = [] } = useQuery({
    queryKey: ['gallery-items', DEFAULT_RESTAURANT.slug],
    queryFn: () =>
      apiRequest<MenuItemDto[]>(
        `/menu/items?restaurantSlug=${DEFAULT_RESTAURANT.slug}&featured=true&limit=6`
      ),
  });

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
      <ParallaxBackdrop />
      <SiteHeader restaurantName={DEFAULT_RESTAURANT.name} />

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#EB8A32]">
          Atmosphere &amp; Craft
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold text-[#F6F2EA] sm:text-5xl">
          Inside Royal Bistro
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A8A49B]">
          Moments from our candlelit dining rooms and signature courses crafted each evening.
        </p>

        <section className="mt-12 grid gap-6 md:grid-cols-3">
          {roomHighlights.map((room) => (
            <div
              key={room.title}
              className="group overflow-hidden rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A]"
            >
              <DishArtwork
                name={room.title}
                categorySlug={room.slug}
                dietaryType="VEG"
                className="h-52 w-full"
              />
              <div className="p-5">
                <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA]">
                  {room.title}
                </h2>
                <p className="mt-1 text-xs text-[#A8A49B]">{room.subtitle}</p>
              </div>
            </div>
          ))}
        </section>

        {items.length > 0 && (
          <section className="mt-14">
            <h2 className="font-serif text-3xl font-semibold text-[#F6F2EA]">
              From the Kitchen Pass
            </h2>
            <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group overflow-hidden rounded-2xl border border-[#F6F2EA]/10 bg-[#1C1D1A]"
                >
                  <div className="p-2 pb-0">
                    <DishArtwork
                      name={item.name}
                      categorySlug={item.categorySlug}
                      dietaryType={item.dietaryType}
                      imageUrl={item.imageUrl}
                      variant="smoky-box"
                      blendHex="#1C1D1A"
                      className="h-52 w-full rounded-xl"
                    />
                  </div>
                  <div className="p-5 pt-4">
                    <p className="text-xs uppercase tracking-wider text-[#EB8A32]">
                      {item.categoryName}
                    </p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-[#F6F2EA]">
                      {item.name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter restaurantName={DEFAULT_RESTAURANT.name} />
    </div>
  );
}
