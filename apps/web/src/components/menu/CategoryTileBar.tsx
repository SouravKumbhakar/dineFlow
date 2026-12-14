import {
  Coffee,
  Flame,
  IceCream,
  Salad,
  Soup,
  Sparkles,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react';
import type { MenuCategoryDto } from '@dineflow/shared';

interface CategoryTileBarProps {
  categories: MenuCategoryDto[];
  selectedSlug: string;
  onSelect: (slug: string) => void;
}

function getCategoryIcon(slug: string) {
  switch (slug) {
    case 'biryani':
      return Wheat;
    case 'coffee':
      return Coffee;
    case 'beverages':
      return Coffee;
    case 'combos':
      return Sparkles;
    case 'starters':
      return Flame;
    case 'main-course':
      return Soup;
    case 'soups':
      return Soup;
    case 'rice-noodles':
      return UtensilsCrossed;
    case 'roti-papad':
      return Wheat;
    case 'salad-raita':
      return Salad;
    case 'desserts':
      return IceCream;
    default:
      return UtensilsCrossed;
  }
}

export function CategoryTileBar({ categories, selectedSlug, onSelect }: CategoryTileBarProps) {
  const tiles = [
    { id: 'all', slug: 'all', name: 'All' },
    ...categories.map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
  ];

  return (
    <div
      className="flex items-center gap-3 overflow-x-auto pb-2"
      role="tablist"
      aria-label="Menu categories"
    >
      {tiles.map((cat) => {
        const Icon = getCategoryIcon(cat.slug);
        const isActive = selectedSlug === cat.slug;
        return (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(cat.slug)}
            className={`flex min-w-[84px] shrink-0 flex-col items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium transition-all duration-200 whitespace-nowrap ${
              isActive
                ? 'border-[#EB8A32] bg-[#252622] text-[#F6F2EA] shadow-[0_0_24px_rgba(235,138,50,0.2)]'
                : 'border-[#F6F2EA]/10 bg-[#1C1D1A]/90 text-[#A8A49B] hover:border-[#F6F2EA]/25 hover:text-[#F6F2EA]'
            }`}
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                isActive ? 'bg-[#EB8A32]/20 text-[#EB8A32]' : 'bg-white/5 text-[#D8D3C9]'
              }`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="whitespace-nowrap">{cat.name}</span>
          </button>
        );
      })}
    </div>
  );
}
