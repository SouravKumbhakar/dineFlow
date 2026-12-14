import { describe, expect, it } from 'vitest';
import {
  buildDefaultRequiredCustomizations,
  getDiningPeriod,
  isBiryaniItem,
  isCoffeeItem,
  resolveBiryaniPairings,
  resolveCoffeePairings,
  selectLandingSpecialsCarousel,
  sortCategoriesByPeriod,
  sortItemsByPeriod,
  type MenuCategoryDto,
  type MenuItemDto,
} from '../index.ts';

function makeCategory(slug: string, name: string, sortOrder: number): MenuCategoryDto {
  return {
    id: `cat-${slug}`,
    restaurantId: 'rest-1',
    name,
    slug,
    description: null,
    sortOrder,
    isActive: true,
  };
}

function makeItem(
  partial: Partial<MenuItemDto> & Pick<MenuItemDto, 'id' | 'name' | 'categorySlug'>
): MenuItemDto {
  return {
    restaurantId: 'rest-1',
    categoryId: `cat-${partial.categorySlug}`,
    categoryName: partial.categorySlug,
    description: null,
    pricePaise: 25000,
    imageUrl: null,
    dietaryType: 'NON_VEG',
    isAvailable: true,
    isFeatured: false,
    isArchived: false,
    prepTimeMinutes: 15,
    customizations: [],
    ...partial,
  };
}

describe('Time-of-day dining preference & pairing pipeline', () => {
  it('classifies morning, lunch, evening, and night hours accurately', () => {
    expect(getDiningPeriod(new Date(2026, 11, 10, 8, 15))).toBe('morning');
    expect(getDiningPeriod(new Date(2026, 11, 10, 13, 0))).toBe('lunch');
    expect(getDiningPeriod(new Date(2026, 11, 10, 17, 45))).toBe('evening');
    expect(getDiningPeriod(new Date(2026, 11, 10, 21, 0))).toBe('night');
    expect(getDiningPeriod(new Date(2026, 11, 10, 1, 30))).toBe('night');
  });

  it('orders categories and dishes dynamically for Morning, Lunch, Evening, and Night', () => {
    const categories = [
      makeCategory('biryani', 'Biryani', 1),
      makeCategory('coffee', 'Coffee & Cafe', 2),
      makeCategory('beverages', 'Beverages', 3),
      makeCategory('combos', 'Combos', 4),
      makeCategory('main-course', 'Main Course', 5),
    ];

    const items: MenuItemDto[] = [
      makeItem({ id: '1', name: 'Mutton Biryani Solo', categorySlug: 'biryani', isFeatured: true }),
      makeItem({ id: '2', name: 'Cold Coffee', categorySlug: 'coffee', isFeatured: true, dietaryType: 'VEG' }),
      makeItem({ id: '3', name: 'Mutton Kosha', categorySlug: 'main-course', isFeatured: true }),
      makeItem({ id: '4', name: 'Chicken Kosha + Basanti Pulav Combo', categorySlug: 'combos', isFeatured: true }),
      makeItem({ id: '5', name: 'Jashn-E-Bengal Spl Mocktail', categorySlug: 'beverages', isFeatured: true, dietaryType: 'VEGAN' }),
    ];

    // Morning & Evening -> Coffee & Beverages at the top
    expect(sortCategoriesByPeriod(categories, 'morning')[0].slug).toBe('coffee');
    expect(sortCategoriesByPeriod(categories, 'morning')[1].slug).toBe('beverages');
    expect(sortItemsByPeriod(items, 'evening')[0].name).toBe('Cold Coffee');
    expect(sortItemsByPeriod(items, 'evening')[1].name).toBe('Jashn-E-Bengal Spl Mocktail');

    // Lunch -> Biryani & Combos at the top
    expect(sortCategoriesByPeriod(categories, 'lunch')[0].slug).toBe('biryani');
    expect(sortCategoriesByPeriod(categories, 'lunch')[1].slug).toBe('combos');
    expect(sortItemsByPeriod(items, 'lunch')[0].name).toBe('Mutton Biryani Solo');
    expect(sortItemsByPeriod(items, 'lunch')[1].name).toBe('Chicken Kosha + Basanti Pulav Combo');

    // Night -> Main Course dinner dishes & Biryani at the top
    expect(sortCategoriesByPeriod(categories, 'night')[0].slug).toBe('main-course');
    expect(sortCategoriesByPeriod(categories, 'night')[1].slug).toBe('biryani');
    expect(sortItemsByPeriod(items, 'night')[0].name).toBe('Mutton Kosha');
    expect(sortItemsByPeriod(items, 'night')[1].name).toBe('Mutton Biryani Solo');
  });

  it('detects Biryani & Coffee items while treating standalone Biryani add-ons cleanly', () => {
    expect(isBiryaniItem(makeItem({ id: 'b1', name: 'Chicken Biryani Solo', categorySlug: 'biryani' }))).toBe(true);
    expect(isBiryaniItem(makeItem({ id: 'b2', name: 'Extra Mutton (Biryani Add-On)', categorySlug: 'biryani' }))).toBe(false);
    expect(isCoffeeItem(makeItem({ id: 'c1', name: 'Cold Coffee', categorySlug: 'coffee' }))).toBe(true);
    expect(isCoffeeItem(makeItem({ id: 'c2', name: 'Roasted Hazelnut Latte', categorySlug: 'beverages' }))).toBe(true);
  });

  it('resolves Biryani pairings (raita, salted onion, desserts, drinks) and Coffee pairings cleanly', () => {
    const catalog: MenuItemDto[] = [
      makeItem({ id: 'raita', name: 'Vegetable Raita', categorySlug: 'salad-raita', pricePaise: 8000 }),
      makeItem({ id: 'onion', name: 'Onion Salad', categorySlug: 'salad-raita', pricePaise: 6000 }),
      makeItem({ id: 'phirni', name: 'Phirni', categorySlug: 'desserts', pricePaise: 8000 }),
      makeItem({ id: 'kulfi', name: 'Kesar Pista Kulfi', categorySlug: 'desserts', pricePaise: 10000 }),
      makeItem({ id: 'caramel', name: 'Caramel Custard', categorySlug: 'desserts', pricePaise: 15000 }),
      makeItem({ id: 'masala-drink', name: 'Masala Cold Drinks', categorySlug: 'beverages', pricePaise: 10000 }),
      makeItem({
        id: 'lime-soda',
        name: 'Fresh Lime Soda',
        categorySlug: 'beverages',
        pricePaise: 8000,
        customizations: [
          {
            name: 'Preparation Style',
            required: true,
            maxSelect: 1,
            options: [{ id: 'mixed', label: 'Sweet & Salt (Mixed)', priceDeltaPaise: 0 }],
          },
        ],
      }),
      makeItem({ id: 'cheese-ball', name: 'Corn Cheese Ball', categorySlug: 'starters', pricePaise: 25000 }),
      makeItem({ id: 'sold-out-lassi', name: 'Mango Lassi', categorySlug: 'beverages', isAvailable: false }),
    ];

    const biryaniPairings = resolveBiryaniPairings(catalog);
    expect(biryaniPairings.raitaAndOnion.map((i) => i.name)).toEqual([
      'Vegetable Raita',
      'Onion Salad',
    ]);
    expect(biryaniPairings.desserts.map((i) => i.name)).toContain('Phirni');
    expect(biryaniPairings.drinks.map((i) => i.name)).toContain('Masala Cold Drinks');
    expect(biryaniPairings.drinks.map((i) => i.name)).not.toContain('Mango Lassi');

    const coffeePairings = resolveCoffeePairings(catalog);
    expect(coffeePairings.desserts.map((i) => i.name)).toContain('Caramel Custard');
    expect(coffeePairings.bites.map((i) => i.name)).toContain('Corn Cheese Ball');

    // Ensure required customization defaults are extracted cleanly for companion items
    const limeDefaults = buildDefaultRequiredCustomizations(catalog.find((i) => i.id === 'lime-soda')!);
    expect(limeDefaults).toEqual([{ groupName: 'Preparation Style', optionIds: ['mixed'] }]);
  });

  it('builds a balanced rotating specials showcase for landing page', () => {
    const items: MenuItemDto[] = [
      makeItem({ id: 'b-mutton', name: 'Mutton Biryani Solo', categorySlug: 'biryani', isFeatured: true }),
      makeItem({ id: 'b-chicken', name: 'Chicken Biryani Solo', categorySlug: 'biryani', isFeatured: true }),
      makeItem({ id: 'c-cold', name: 'Cold Coffee', categorySlug: 'coffee', isFeatured: true }),
      makeItem({ id: 'm-kosha', name: 'Mutton Kosha', categorySlug: 'main-course', isFeatured: true }),
      makeItem({ id: 'combo-1', name: 'Chicken Kosha + Basanti Pulav Combo', categorySlug: 'combos', isFeatured: true }),
    ];

    const specials = selectLandingSpecialsCarousel(items, 'morning', 5);
    expect(specials).toHaveLength(5);
    expect(specials[0].categorySlug).toBe('coffee');
    expect(specials.some((i) => i.categorySlug === 'biryani')).toBe(true);
  });
});
