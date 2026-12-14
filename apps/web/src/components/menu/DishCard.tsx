import { Heart, Plus } from 'lucide-react';
import { formatPaiseToINR, type MenuItemDto } from '@dineflow/shared';
import { DishArtwork } from './DishArtwork.tsx';

interface DishCardProps {
  item: MenuItemDto;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (item: MenuItemDto) => void;
}

function formatDietaryLabel(type: MenuItemDto['dietaryType']): string {
  switch (type) {
    case 'NON_VEG':
      return 'Non-Veg';
    case 'VEGAN':
      return 'Vegan';
    case 'EGG':
      return 'Contains Egg';
    default:
      return 'Veg';
  }
}

export function DishCard({ item, isFavorite, onToggleFavorite, onSelect }: DishCardProps) {
  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#F6F2EA]/10 bg-[#1C1D1A] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-[#EB8A32]/45 hover:shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
    >
      {/* Half-box rectangular photo container with smoky blurred edges */}
      <div className="relative h-48 w-full overflow-hidden p-2 pb-0">
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="block h-full w-full overflow-hidden rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB8A32]"
          aria-label={`View ${item.name}`}
        >
          <DishArtwork
            name={item.name}
            categorySlug={item.categorySlug}
            dietaryType={item.dietaryType}
            imageUrl={item.imageUrl}
            variant="smoky-box"
            blendHex="#1C1D1A"
            className="h-full w-full rounded-xl"
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleFavorite(item.id)}
          aria-label={isFavorite ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
          className="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#F6F2EA]/16 bg-[#141513]/80 transition-colors hover:border-[#EB8A32]/65"
        >
          <Heart
            className={`h-4 w-4 transition-colors ${
              isFavorite ? 'fill-[#D94E34] text-[#D94E34]' : 'text-[#E7E2D8]'
            }`}
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5 pt-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#A8A49B]">
            <span>{formatDietaryLabel(item.dietaryType)}</span>
            <span aria-hidden="true">&middot;</span>
            <span className="tabular-nums">{item.prepTimeMinutes} min</span>
            {!item.isAvailable && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="text-[#F87171]">Sold Out</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelect(item)}
            className="mt-1.5 block text-left font-serif text-2xl font-semibold leading-snug text-[#F6F2EA] transition-colors hover:text-[#EB8A32]"
          >
            {item.name}
          </button>

          {item.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#A8A49B]">
              {item.description}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between pt-2">
          <span className="text-base font-semibold tabular-nums text-[#F6F2EA]">
            {formatPaiseToINR(item.pricePaise)}
          </span>

          <button
            type="button"
            disabled={!item.isAvailable}
            onClick={() => onSelect(item)}
            aria-label={`Customize ${item.name}`}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F2EA] text-[#141513] shadow-[0_6px_18px_rgba(0,0,0,0.35)] transition-all hover:bg-[#EB8A32] hover:text-[#141513] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </article>
  );
}
