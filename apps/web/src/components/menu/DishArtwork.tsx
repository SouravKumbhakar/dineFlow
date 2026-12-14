import { useEffect, useState } from 'react';
import { Flame, UtensilsCrossed } from 'lucide-react';
import type { DietaryType } from '@dineflow/shared';

interface DishArtworkProps {
  name: string;
  categorySlug: string;
  dietaryType: DietaryType;
  imageUrl?: string | null;
  variant?: 'card' | 'smoky-box' | 'smoky-hero';
  blendHex?: string;
  className?: string;
}

type ImageLoadStage = 'direct' | 'proxy' | 'failed';

function normalizeDishImageUrl(rawUrl?: string | null): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith('/api/v1/menu/media/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/uploads/')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.pathname.startsWith('/api/v1/menu/media/') ||
      parsed.pathname.startsWith('/uploads/')
    ) {
      return parsed.pathname;
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

function getCategoryPalette(categorySlug: string) {
  switch (categorySlug) {
    case 'biryani':
      return {
        glow: 'radial-gradient(circle at 50% 44%, rgba(235,138,50,0.42), rgba(110,42,24,0.28) 52%, rgba(20,21,19,0.98) 86%)',
        accent: '#F59E0B',
        rim: '#D97706',
        bowl: '#2B221B',
      };
    case 'starters':
      return {
        glow: 'radial-gradient(circle at 50% 45%, rgba(217,78,52,0.42), rgba(105,40,18,0.24) 55%, rgba(20,21,19,0.98) 86%)',
        accent: '#FB923C',
        rim: '#D94E34',
        bowl: '#261E19',
      };
    case 'beverages':
      return {
        glow: 'radial-gradient(circle at 50% 42%, rgba(235,138,50,0.34), rgba(66,46,72,0.24) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#FDE68A',
        rim: '#EB8A32',
        bowl: '#221E26',
      };
    case 'desserts':
      return {
        glow: 'radial-gradient(circle at 50% 44%, rgba(245,158,11,0.44), rgba(140,68,14,0.25) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#FCD34D',
        rim: '#D97706',
        bowl: '#2A2118',
      };
    case 'coffee':
      return {
        glow: 'radial-gradient(circle at 50% 42%, rgba(217,119,6,0.42), rgba(78,44,24,0.34) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#F5B971',
        rim: '#9A5B25',
        bowl: '#241811',
      };
    case 'soups':
    case 'combos':
    case 'rice-noodles':
      return {
        glow: 'radial-gradient(circle at 50% 44%, rgba(235,138,50,0.38), rgba(102,48,22,0.28) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#FBBF24',
        rim: '#D97706',
        bowl: '#261E18',
      };
    case 'salad-raita':
      return {
        glow: 'radial-gradient(circle at 50% 44%, rgba(52,211,153,0.28), rgba(45,80,58,0.24) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#6EE7B7',
        rim: '#10B981',
        bowl: '#1B241E',
      };
    default:
      return {
        glow: 'radial-gradient(circle at 50% 44%, rgba(235,138,50,0.4), rgba(92,22,36,0.3) 54%, rgba(20,21,19,0.98) 86%)',
        accent: '#EB8A32',
        rim: '#C57024',
        bowl: '#27201C',
      };
  }
}

export function DishArtwork({
  name,
  categorySlug,
  dietaryType,
  imageUrl,
  variant = 'card',
  blendHex = '#141513',
  className = '',
}: DishArtworkProps) {
  const normalizedUrl = normalizeDishImageUrl(imageUrl);
  const isHttpExternal = Boolean(normalizedUrl && normalizedUrl.startsWith('http://'));
  const isHttpsExternal = Boolean(normalizedUrl && normalizedUrl.startsWith('https://'));

  const [stage, setStage] = useState<ImageLoadStage>(() =>
    isHttpExternal ? 'proxy' : 'direct'
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStage(normalizedUrl?.startsWith('http://') ? 'proxy' : 'direct');
    setLoaded(false);
  }, [normalizedUrl]);

  const palette = getCategoryPalette(categorySlug);

  const resolvedSrc =
    normalizedUrl && stage !== 'failed'
      ? stage === 'proxy' && (isHttpsExternal || isHttpExternal)
        ? `/api/v1/menu/image-proxy?url=${encodeURIComponent(normalizedUrl)}`
        : normalizedUrl
      : null;

  const isSmokyHero = variant === 'smoky-hero';
  const isSmokyBox = variant === 'smoky-box' || isSmokyHero;

  // Soft perimeter edge blur mask so the dish center remains crisp while edges melt smoothly
  const perimeterBlurMask =
    'radial-gradient(ellipse 76% 74% at 50% 48%, transparent 56%, rgba(0,0,0,0.65) 82%, #000000 100%)';

  if (resolvedSrc) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-[#161714] ${
          isSmokyHero
            ? 'shadow-[0_32px_70px_-15px_rgba(0,0,0,0.85),0_0_60px_rgba(235,138,50,0.1)]'
            : isSmokyBox
              ? 'shadow-[0_22px_50px_-12px_rgba(0,0,0,0.75)]'
              : ''
        } ${className}`}
      >
        {/* Subtle atmospheric smoky aura under/around box edges */}
        {isSmokyBox && (
          <div
            className="pointer-events-none absolute -inset-4 z-20 rounded-3xl animate-smoke-drift"
            style={{
              boxShadow: `inset 0 0 42px 18px ${blendHex}`,
            }}
            aria-hidden="true"
          />
        )}

        {/* Dish photograph with smooth reveal and hover zoom */}
        <img
          src={resolvedSrc}
          alt={name}
          loading={isSmokyHero ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (stage === 'direct' && (isHttpsExternal || isHttpExternal)) {
              setStage('proxy');
            } else {
              setStage('failed');
            }
          }}
          className={`h-full w-full object-cover transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
            loaded ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03]'
          } group-hover:scale-[1.06]`}
        />

        {/* Soft edge blur layer strictly around outer perimeter */}
        <div
          className="pointer-events-none absolute inset-0 backdrop-blur-[5px]"
          style={{
            WebkitMaskImage: perimeterBlurMask,
            maskImage: perimeterBlurMask,
          }}
          aria-hidden="true"
        />

        {/* Four-edge smoke & dark charcoal gradient melt */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isSmokyBox
              ? `radial-gradient(ellipse 88% 84% at 50% 48%, transparent 48%, ${blendHex}B8 82%, ${blendHex} 100%)`
              : `radial-gradient(ellipse 94% 92% at 50% 46%, transparent 52%, ${blendHex}A6 86%, ${blendHex}F2 100%)`,
          }}
          aria-hidden="true"
        />

        {/* Linear top/bottom edge smoke soften */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5"
          style={{
            background: `linear-gradient(to top, ${blendHex}E6 0%, ${blendHex}66 45%, transparent 100%)`,
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1/4"
          style={{
            background: `linear-gradient(to bottom, ${blendHex}99 0%, transparent 100%)`,
          }}
          aria-hidden="true"
        />

        {/* Subtle warm rising steam wisp for hero/editorial slots */}
        {isSmokyHero && (
          <>
            <div
              className="pointer-events-none absolute left-[24%] top-[18%] h-24 w-20 rounded-full bg-[#F6F2EA]/8 blur-2xl animate-steam-rise"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute right-[24%] top-[22%] h-28 w-24 rounded-full bg-[#EB8A32]/10 blur-2xl animate-steam-rise-delayed"
              aria-hidden="true"
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-2xl bg-[#161815] ${className}`}
      style={{ backgroundImage: palette.glow }}
      aria-label={name}
    >
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full max-h-48 select-none transition-transform duration-500 group-hover:scale-105"
        role="img"
        aria-label={`${name} culinary illustration`}
      >
        <defs>
          <radialGradient id={`plate-${categorySlug}`} cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor={palette.bowl} />
            <stop offset="75%" stopColor="#1B1C19" />
            <stop offset="100%" stopColor="#141513" />
          </radialGradient>
        </defs>

        <circle cx="48" cy="42" r="2.2" fill={palette.accent} opacity="0.55" />
        <circle cx="192" cy="36" r="1.8" fill={palette.accent} opacity="0.45" />
        <circle cx="176" cy="134" r="2.5" fill={palette.rim} opacity="0.4" />
        <circle cx="62" cy="138" r="1.6" fill={palette.accent} opacity="0.35" />

        <ellipse cx="120" cy="108" rx="84" ry="38" fill="#0B0C0A" opacity="0.6" />
        <ellipse
          cx="120"
          cy="102"
          rx="80"
          ry="34"
          fill={`url(#plate-${categorySlug})`}
          stroke={palette.rim}
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <ellipse
          cx="120"
          cy="100"
          rx="64"
          ry="25"
          fill="none"
          stroke={palette.accent}
          strokeOpacity="0.22"
          strokeWidth="1"
        />

        {categorySlug === 'coffee' ? (
          <g transform="translate(86, 36)">
            <path
              d="M14 28 H54 V66 C54 84 42 94 34 94 C26 94 14 84 14 66 Z"
              fill={palette.bowl}
              stroke={palette.accent}
              strokeOpacity="0.8"
              strokeWidth="1.8"
            />
            <path
              d="M54 36 C66 36 68 58 54 60"
              fill="none"
              stroke={palette.accent}
              strokeOpacity="0.7"
              strokeWidth="2.4"
            />
            <ellipse cx="34" cy="29" rx="19" ry="6" fill="#6F3E1D" />
            <path d="M26 30 Q34 25 42 30" stroke="#FDE68A" strokeWidth="1.5" fill="none" />
            <path
              d="M28 16 Q24 6 31 -2"
              stroke={palette.accent}
              strokeOpacity="0.5"
              strokeWidth="1.4"
              fill="none"
            />
            <path
              d="M40 14 Q36 4 43 -4"
              stroke={palette.accent}
              strokeOpacity="0.4"
              strokeWidth="1.4"
              fill="none"
            />
          </g>
        ) : categorySlug === 'beverages' ? (
          <g transform="translate(92, 34)">
            <path
              d="M10 18 H46 L41 92 C40 97 35 100 28 100 C21 100 16 97 15 92 Z"
              fill={palette.bowl}
              stroke={palette.accent}
              strokeOpacity="0.7"
              strokeWidth="1.6"
            />
            <path
              d="M14 42 H42 L39 88 C38 92 34 94 28 94 C22 94 18 92 17 88 Z"
              fill={palette.rim}
              opacity="0.75"
            />
            <path d="M35 8 L45 24" stroke="#FCD34D" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="24" cy="32" r="4" fill="#34D399" opacity="0.85" />
            <circle cx="32" cy="29" r="3" fill="#6EE7B7" opacity="0.8" />
          </g>
        ) : categorySlug === 'biryani' ? (
          <g>
            <path
              d="M72 95 C72 64 168 64 168 95 C168 112 146 122 120 122 C94 122 72 112 72 95 Z"
              fill="#B45309"
              opacity="0.88"
            />
            <path
              d="M80 90 C84 68 156 68 160 90 C145 83 95 83 80 90 Z"
              fill="#FCD34D"
              opacity="0.85"
            />
            <path d="M98 76 Q106 66 116 74" stroke="#DC2626" strokeWidth="2.2" fill="none" />
            <path d="M126 74 Q136 66 144 76" stroke="#34D399" strokeWidth="2" fill="none" />
            <path
              d="M104 52 Q100 40 108 30"
              stroke={palette.accent}
              strokeOpacity="0.45"
              strokeWidth="1.5"
              fill="none"
            />
            <path
              d="M124 48 Q120 36 128 26"
              stroke={palette.accent}
              strokeOpacity="0.45"
              strokeWidth="1.5"
              fill="none"
            />
          </g>
        ) : (
          <g>
            <ellipse cx="120" cy="96" rx="46" ry="20" fill={palette.rim} opacity="0.82" />
            <circle cx="104" cy="90" r="14" fill={palette.accent} opacity="0.85" />
            <circle cx="128" cy="87" r="15" fill="#D94E34" opacity="0.9" />
            <circle cx="118" cy="99" r="13" fill="#F59E0B" opacity="0.82" />
            <path d="M95 84 Q105 74 114 82" stroke="#6EE7B7" strokeWidth="2" fill="none" />
            <path d="M128 79 Q138 71 145 79" stroke="#6EE7B7" strokeWidth="2" fill="none" />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-1.5 text-[11px] font-medium text-[#F6F2EA]/75">
        {dietaryType === 'NON_VEG' ? (
          <Flame className="h-3.5 w-3.5 text-[#EB8A32]" />
        ) : (
          <UtensilsCrossed className="h-3.5 w-3.5 text-[#EB8A32]" />
        )}
        <span className="tracking-wide">{categorySlug.replace('-', ' ')}</span>
      </div>
    </div>
  );
}
