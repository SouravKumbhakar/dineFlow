import { useId } from 'react';

interface FoodDoodlePatternProps {
  className?: string;
  opacity?: number;
}

/**
 * Monochrome fine-line culinary doodle tile inspired by editorial dark restaurant boards.
 * Renders tomatoes, chilies, mushrooms, basil sprigs, garlic, onion rings, star anise, and bowls.
 */
export function FoodDoodlePattern({
  className = '',
  opacity = 0.085,
}: FoodDoodlePatternProps) {
  const patternId = useId().replace(/:/g, '');

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <svg className="h-full w-full" style={{ opacity }}>
        <defs>
          <pattern
            id={`doodle-${patternId}`}
            width="320"
            height="320"
            patternUnits="userSpaceOnUse"
          >
            <g
              fill="none"
              stroke="#F6F2EA"
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* 1. Tomato top-left */}
              <g transform="translate(36, 36) rotate(-14)">
                <ellipse cx="24" cy="28" rx="18" ry="15" />
                <path d="M24 13 C20 6 15 10 18 14 M24 13 C28 6 33 10 30 14 M24 13 L24 5" />
                <path d="M12 25 Q16 19 22 20" strokeOpacity="0.6" />
              </g>

              {/* 2. Onion slice rings top-center */}
              <g transform="translate(148, 22) rotate(12)">
                <circle cx="28" cy="28" r="22" />
                <circle cx="28" cy="28" r="15" strokeDasharray="4 3" />
                <circle cx="28" cy="28" r="8" />
                <path d="M28 6 L28 12 M50 28 L44 28" strokeOpacity="0.55" />
              </g>

              {/* 3. Basil leaf sprig top-right */}
              <g transform="translate(244, 34) rotate(20)">
                <path d="M24 54 V24" />
                <path d="M24 26 C12 20 8 8 24 2 C40 8 36 20 24 26 Z" />
                <path d="M24 38 C10 38 4 28 10 22 C18 22 22 30 24 38 Z" />
                <path d="M24 38 C38 38 44 28 38 22 C30 22 26 30 24 38 Z" />
              </g>

              {/* 4. Mushroom mid-left */}
              <g transform="translate(26, 134) rotate(-18)">
                <path d="M8 28 C8 12 40 12 40 28 Z" />
                <path d="M19 28 V42 C19 46 29 46 29 42 V28" />
                <path d="M14 25 H34" strokeOpacity="0.65" />
              </g>

              {/* 5. Handi clay bowl + rising steam center */}
              <g transform="translate(132, 132) rotate(-6)">
                <path d="M10 30 H52 C50 48 40 54 31 54 C22 54 12 48 10 30 Z" />
                <path d="M12 30 Q31 24 50 30" />
                <path d="M22 20 Q18 12 24 6" strokeOpacity="0.7" />
                <path d="M33 18 Q29 10 35 4" strokeOpacity="0.7" />
                <path d="M43 21 Q40 14 45 8" strokeOpacity="0.7" />
              </g>

              {/* 6. Red chili pod mid-right */}
              <g transform="translate(248, 138) rotate(26)">
                <path d="M12 10 C18 32 34 46 52 50 C44 36 32 22 18 8 Z" />
                <path d="M15 9 Q10 2 18 0" />
              </g>

              {/* 7. Garlic bulb bottom-left */}
              <g transform="translate(46, 232) rotate(14)">
                <path d="M24 6 C18 14 8 24 10 36 C12 44 36 44 38 36 C40 24 30 14 24 6 Z" />
                <path d="M24 8 C20 20 18 32 20 42" strokeOpacity="0.7" />
                <path d="M24 8 C28 20 30 32 28 42" strokeOpacity="0.7" />
              </g>

              {/* 8. Star anise spice bottom-center */}
              <g transform="translate(148, 234) rotate(8)">
                <path d="M28 4 L33 20 L50 16 L38 28 L50 40 L33 36 L28 52 L23 36 L6 40 L18 28 L6 16 L23 20 Z" />
                <circle cx="28" cy="28" r="4" />
              </g>

              {/* 9. Flatbread slice & fork bottom-right */}
              <g transform="translate(242, 236) rotate(-14)">
                <path d="M8 42 L26 8 L44 42 Q26 48 8 42 Z" />
                <circle cx="26" cy="28" r="3" />
                <circle cx="20" cy="36" r="2.2" />
                <circle cx="32" cy="35" r="2.2" />
              </g>
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#doodle-${patternId})`} />
      </svg>
    </div>
  );
}
