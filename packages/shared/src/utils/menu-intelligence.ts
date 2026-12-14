import type { MenuCategoryDto, MenuItemDto } from '../schemas/menu.ts';

export type DiningPeriod = 'morning' | 'lunch' | 'evening' | 'night';

export interface DiningPeriodMetadata {
  period: DiningPeriod;
  label: string;
  timeRangeLabel: string;
  headline: string;
  subtitle: string;
  accentCue: string;
  priorityCategorySlugs: string[];
}

export const DINING_PERIOD_CONFIG: Record<DiningPeriod, DiningPeriodMetadata> = {
  morning: {
    period: 'morning',
    label: 'Morning',
    timeRangeLabel: '6:00 AM – 11:30 AM',
    headline: 'Morning Coffee & Drinks',
    subtitle:
      'Fresh espresso pours, chilled cold coffee, and bright citrus drinks open the day at top priority.',
    accentCue: 'Morning Brew & Refreshers',
    priorityCategorySlugs: [
      'coffee',
      'beverages',
      'desserts',
      'starters',
      'biryani',
      'combos',
      'salad-raita',
      'soups',
      'main-course',
      'rice-noodles',
      'roti-papad',
    ],
  },
  lunch: {
    period: 'lunch',
    label: 'Lunch',
    timeRangeLabel: '11:30 AM – 4:00 PM',
    headline: 'Midday Dum Biryani & Combos',
    subtitle:
      'Royal dum biryanis with raita & salted onion, Basanti Pulav combos, and digestive coolers headline lunch.',
    accentCue: 'Lunch Biryani & Combos',
    priorityCategorySlugs: [
      'biryani',
      'combos',
      'main-course',
      'rice-noodles',
      'salad-raita',
      'roti-papad',
      'beverages',
      'starters',
      'soups',
      'coffee',
      'desserts',
    ],
  },
  evening: {
    period: 'evening',
    label: 'Evening',
    timeRangeLabel: '4:00 PM – 7:30 PM',
    headline: 'Evening Coffee, Drinks & Kebabs',
    subtitle:
      'Velvet lattes, cold brews, spiced mocktails, iced teas, and charcoal starters lead golden hour.',
    accentCue: 'Evening Cafe & Coolers',
    priorityCategorySlugs: [
      'coffee',
      'beverages',
      'starters',
      'soups',
      'biryani',
      'desserts',
      'combos',
      'main-course',
      'rice-noodles',
      'salad-raita',
      'roti-papad',
    ],
  },
  night: {
    period: 'night',
    label: 'Night',
    timeRangeLabel: '7:30 PM – Late Night',
    headline: 'Dinner Mains, Tandoor & Dum Biryani',
    subtitle:
      'Mughlai & Chinese gravies, tandoori kebabs, artisanal rotis, and aromatic dum biryani lead tonight’s dinner.',
    accentCue: 'Dinner Service',
    priorityCategorySlugs: [
      'main-course',
      'biryani',
      'starters',
      'roti-papad',
      'rice-noodles',
      'combos',
      'soups',
      'salad-raita',
      'desserts',
      'beverages',
      'coffee',
    ],
  },
};

export const ALL_DINING_PERIODS: DiningPeriod[] = ['morning', 'lunch', 'evening', 'night'];

export function getDiningPeriod(date: Date = new Date()): DiningPeriod {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= 360 && minutes < 690) return 'morning'; // 06:00 - 11:29
  if (minutes >= 690 && minutes < 960) return 'lunch'; // 11:30 - 15:59
  if (minutes >= 960 && minutes < 1170) return 'evening'; // 16:00 - 19:29
  return 'night'; // 19:30 - 05:59
}

export function getDiningPeriodMetadata(period: DiningPeriod): DiningPeriodMetadata {
  return DINING_PERIOD_CONFIG[period];
}

function getCategoryRank(slug: string, prioritySlugs: string[]): number {
  const idx = prioritySlugs.indexOf(slug);
  return idx === -1 ? prioritySlugs.length + 1 : idx;
}

export function sortCategoriesByPeriod(
  categories: MenuCategoryDto[],
  period: DiningPeriod
): MenuCategoryDto[] {
  const prioritySlugs = DINING_PERIOD_CONFIG[period].priorityCategorySlugs;
  return [...categories].sort((a, b) => {
    const rankDiff =
      getCategoryRank(a.slug, prioritySlugs) - getCategoryRank(b.slug, prioritySlugs);
    if (rankDiff !== 0) return rankDiff;
    return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  });
}

export function sortItemsByPeriod(items: MenuItemDto[], period: DiningPeriod): MenuItemDto[] {
  const prioritySlugs = DINING_PERIOD_CONFIG[period].priorityCategorySlugs;
  return [...items].sort((a, b) => {
    const rankDiff =
      getCategoryRank(a.categorySlug, prioritySlugs) -
      getCategoryRank(b.categorySlug, prioritySlugs);
    if (rankDiff !== 0) return rankDiff;
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function selectTimePriorityDishes(
  items: MenuItemDto[],
  period: DiningPeriod,
  limit = 6
): MenuItemDto[] {
  const available = items.filter((item) => item.isAvailable && !item.isArchived);
  const sorted = sortItemsByPeriod(available, period);
  const topSlugs = new Set(DINING_PERIOD_CONFIG[period].priorityCategorySlugs.slice(0, 3));
  const preferred = sorted.filter((item) => topSlugs.has(item.categorySlug));
  const result: MenuItemDto[] = [];
  const seen = new Set<string>();

  for (const item of [...preferred, ...sorted]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

export function selectLandingSpecialsCarousel(
  items: MenuItemDto[],
  period: DiningPeriod,
  limit = 6
): MenuItemDto[] {
  const active = items.filter((item) => item.isAvailable && !item.isArchived);
  if (active.length === 0) return [];

  const sortedByPeriod = sortItemsByPeriod(active, period);
  const picks: MenuItemDto[] = [];
  const usedIds = new Set<string>();

  const pushFirstMatch = (predicate: (item: MenuItemDto) => boolean) => {
    const match = sortedByPeriod.find((i) => !usedIds.has(i.id) && predicate(i));
    if (match) {
      usedIds.add(match.id);
      picks.push(match);
    }
  };

  // Ensure time-preferred dish leads the rotating specials first
  pushFirstMatch((i) => i.isFeatured);
  // Guarantee showcase representation for Royal Biryani, Coffee Bar, Dinner Mains & Combos
  pushFirstMatch((i) => isBiryaniItem(i) && /mutton/i.test(i.name));
  pushFirstMatch((i) => isCoffeeItem(i));
  pushFirstMatch((i) => isBiryaniItem(i) && /chicken/i.test(i.name));
  pushFirstMatch((i) => i.categorySlug === 'main-course' && i.isFeatured);
  pushFirstMatch((i) => i.categorySlug === 'combos' && i.isFeatured);
  pushFirstMatch((i) => i.categorySlug === 'beverages' && i.isFeatured);

  for (const item of sortedByPeriod) {
    if (picks.length >= limit) break;
    if (!usedIds.has(item.id)) {
      usedIds.add(item.id);
      picks.push(item);
    }
  }

  return picks.slice(0, limit);
}

export function isBiryaniItem(item: Pick<MenuItemDto, 'categorySlug' | 'name'>): boolean {
  const lowerName = item.name.toLowerCase();
  if (lowerName.startsWith('extra chicken') || lowerName.startsWith('extra mutton')) {
    return false;
  }
  return item.categorySlug === 'biryani' || lowerName.includes('biryani');
}

export function isCoffeeItem(item: Pick<MenuItemDto, 'categorySlug' | 'name'>): boolean {
  if (item.categorySlug === 'coffee') return true;
  return /\bcoffee\b|espresso|cappuccino|latte|mocha|kaapi/i.test(item.name);
}

export interface BiryaniPairingGroups {
  raitaAndOnion: MenuItemDto[];
  desserts: MenuItemDto[];
  drinks: MenuItemDto[];
}

export interface CoffeePairingGroups {
  desserts: MenuItemDto[];
  bites: MenuItemDto[];
  drinks: MenuItemDto[];
}

function pickByNamePriority(
  items: MenuItemDto[],
  namePatterns: RegExp[],
  fallbackCategorySlugs: string[],
  maxItems: number
): MenuItemDto[] {
  const available = items.filter((i) => i.isAvailable && !i.isArchived);
  const selected: MenuItemDto[] = [];
  const seen = new Set<string>();

  for (const pattern of namePatterns) {
    const found = available.find((i) => !seen.has(i.id) && pattern.test(i.name));
    if (found) {
      seen.add(found.id);
      selected.push(found);
      if (selected.length >= maxItems) return selected;
    }
  }

  for (const item of available) {
    if (fallbackCategorySlugs.includes(item.categorySlug) && !seen.has(item.id)) {
      seen.add(item.id);
      selected.push(item);
      if (selected.length >= maxItems) return selected;
    }
  }

  return selected;
}

export function resolveBiryaniPairings(catalogItems: MenuItemDto[]): BiryaniPairingGroups {
  return {
    raitaAndOnion: pickByNamePriority(
      catalogItems,
      [
        /vegetable raita/i,
        /onion salad/i,
        /pineapple raita/i,
        /green salad/i,
        /tomato kherjur chatni/i,
      ],
      ['salad-raita'],
      4
    ),
    desserts: pickByNamePriority(
      catalogItems,
      [
        /phirni/i,
        /kesar pista kulfi/i,
        /gulab jamun/i,
        /malai kulfi/i,
        /nolengur ice cream/i,
      ],
      ['desserts'],
      4
    ),
    drinks: pickByNamePriority(
      catalogItems,
      [
        /masala cold drinks/i,
        /fresh lime soda/i,
        /jashn-e-bengal spl lassi/i,
        /classic lassi/i,
        /mango lassi/i,
        /mint mojito/i,
        /lemon iced tea/i,
      ],
      ['beverages'],
      4
    ),
  };
}

export function resolveCoffeePairings(catalogItems: MenuItemDto[]): CoffeePairingGroups {
  return {
    desserts: pickByNamePriority(
      catalogItems,
      [
        /caramel custard/i,
        /chocolate kulfi/i,
        /cookies & cream ice cream/i,
        /gulab jamun/i,
      ],
      ['desserts'],
      4
    ),
    bites: pickByNamePriority(
      catalogItems,
      [
        /corn cheese ball/i,
        /peri peri french fry/i,
        /french fry/i,
        /honey chilli potato/i,
      ],
      ['starters'],
      4
    ),
    drinks: pickByNamePriority(
      catalogItems,
      [/oreo blast/i, /peach iced tea/i, /chocolate lassi/i, /lemon iced tea/i],
      ['beverages'],
      3
    ),
  };
}

export function buildDefaultRequiredCustomizations(item: MenuItemDto): Array<{
  groupName: string;
  optionIds: string[];
}> {
  const result: Array<{ groupName: string; optionIds: string[] }> = [];
  for (const group of item.customizations) {
    if (group.required && group.options.length > 0) {
      result.push({
        groupName: group.name,
        optionIds: [group.options[0].id],
      });
    }
  }
  return result;
}

