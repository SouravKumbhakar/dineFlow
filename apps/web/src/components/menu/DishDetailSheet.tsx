import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Coffee,
  Flame,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import {
  buildDefaultRequiredCustomizations,
  formatPaiseToINR,
  isBiryaniItem,
  isCoffeeItem,
  resolveBiryaniPairings,
  resolveCoffeePairings,
  type MenuItemDto,
  type SelectedCustomizationInput,
} from '@dineflow/shared';
import { DishArtwork } from './DishArtwork.tsx';

export interface AddToCartSheetPayload {
  item: MenuItemDto;
  quantity: number;
  selectedCustomizations: SelectedCustomizationInput[];
  selectedOptionLabels: string[];
  unitTotalPaise: number;
  specialInstructions?: string;
}

interface DishDetailSheetProps {
  item: MenuItemDto | null;
  catalogItems?: MenuItemDto[];
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onClose: () => void;
  onAddToCart?: (payload: AddToCartSheetPayload) => void;
  onAddItemsToCart?: (payloads: AddToCartSheetPayload[]) => void;
}

interface PairingGroupBlockProps {
  title: string;
  subtitle?: string;
  items: MenuItemDto[];
  selectedCompanionIds: Record<string, boolean>;
  onToggleCompanion: (id: string) => void;
  isBiryaniOnionHint?: boolean;
}

function PairingGroupBlock({
  title,
  subtitle,
  items,
  selectedCompanionIds,
  onToggleCompanion,
  isBiryaniOnionHint = false,
}: PairingGroupBlockProps) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EB8A32]">{title}</p>
        {subtitle && <span className="text-[11px] text-[#8F8B82]">{subtitle}</span>}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((companion) => {
          const active = Boolean(selectedCompanionIds[companion.id]);
          const displayLabel =
            isBiryaniOnionHint && /onion salad/i.test(companion.name)
              ? 'Onion Salad (Salted Onion)'
              : companion.name;

          return (
            <button
              key={companion.id}
              type="button"
              onClick={() => onToggleCompanion(companion.id)}
              aria-pressed={active}
              className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                active
                  ? 'border-[#EB8A32] bg-[#EB8A32]/14 text-[#F6F2EA]'
                  : 'border-[#F6F2EA]/12 bg-[#141513] text-[#E7E2D8] hover:border-[#F6F2EA]/28'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#F6F2EA]">{displayLabel}</p>
                <p className="mt-0.5 text-[11px] tabular-nums text-[#A8A49B]">
                  +{formatPaiseToINR(companion.pricePaise)}
                </p>
              </div>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs transition-colors ${
                  active
                    ? 'border-[#EB8A32] bg-[#EB8A32] text-[#141513]'
                    : 'border-[#F6F2EA]/20 bg-white/5 text-[#A8A49B]'
                }`}
              >
                {active ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : <Plus className="h-3.5 w-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DishDetailSheet({
  item,
  catalogItems = [],
  isFavorite,
  onToggleFavorite,
  onClose,
  onAddToCart,
  onAddItemsToCart,
}: DishDetailSheetProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [selectedCompanionIds, setSelectedCompanionIds] = useState<Record<string, boolean>>({});
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [savedFeedback, setSavedFeedback] = useState(false);

  const isBiryani = item ? isBiryaniItem(item) : false;
  const isCoffee = item ? !isBiryani && isCoffeeItem(item) : false;

  useEffect(() => {
    if (!item) return;
    setQuantity(1);
    setSpecialInstructions('');
    setSavedFeedback(false);
    setSelectedCompanionIds({});
    const defaults: Record<string, string[]> = {};
    for (const group of item.customizations) {
      if (group.required && group.options.length > 0) {
        defaults[group.name] = [group.options[0].id];
      } else {
        defaults[group.name] = [];
      }
    }
    setSelectedOptions(defaults);
  }, [item]);

  const biryaniPairings = useMemo(() => {
    if (!item || !isBiryani) return null;
    return resolveBiryaniPairings(catalogItems.filter((c) => c.id !== item.id));
  }, [catalogItems, isBiryani, item]);

  const coffeePairings = useMemo(() => {
    if (!item || !isCoffee) return null;
    return resolveCoffeePairings(catalogItems.filter((c) => c.id !== item.id));
  }, [catalogItems, isCoffee, item]);

  const selectedCompanions = useMemo(() => {
    const pool = isBiryani && biryaniPairings
      ? [
          ...biryaniPairings.raitaAndOnion,
          ...biryaniPairings.desserts,
          ...biryaniPairings.drinks,
        ]
      : isCoffee && coffeePairings
        ? [...coffeePairings.desserts, ...coffeePairings.bites, ...coffeePairings.drinks]
        : [];
    const seen = new Set<string>();
    return pool.filter((comp) => {
      if (!selectedCompanionIds[comp.id] || seen.has(comp.id)) return false;
      seen.add(comp.id);
      return true;
    });
  }, [biryaniPairings, coffeePairings, isBiryani, isCoffee, selectedCompanionIds]);

  const unitTotalPaise = useMemo(() => {
    if (!item) return 0;
    let delta = 0;
    for (const group of item.customizations) {
      const chosenIds = selectedOptions[group.name] ?? [];
      for (const opt of group.options) {
        if (chosenIds.includes(opt.id)) {
          delta += opt.priceDeltaPaise;
        }
      }
    }
    return item.pricePaise + delta;
  }, [item, selectedOptions]);

  const companionsTotalPaise = useMemo(
    () => selectedCompanions.reduce((sum, c) => sum + c.pricePaise, 0),
    [selectedCompanions]
  );

  const combinedTotalPaise = unitTotalPaise * quantity + companionsTotalPaise;

  const missingRequiredGroup = useMemo(() => {
    if (!item) return null;
    for (const group of item.customizations) {
      if (group.required && (selectedOptions[group.name]?.length ?? 0) === 0) {
        return group.name;
      }
    }
    return null;
  }, [item, selectedOptions]);

  if (!item) return null;

  const toggleOption = (groupName: string, optionId: string, maxSelect: number) => {
    setSelectedOptions((prev) => {
      const current = prev[groupName] ?? [];
      if (maxSelect === 1) {
        return { ...prev, [groupName]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupName]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSelect) {
        return { ...prev, [groupName]: [...current.slice(1), optionId] };
      }
      return { ...prev, [groupName]: [...current, optionId] };
    });
  };

  const toggleCompanion = (id: string) => {
    setSelectedCompanionIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handlePrimaryAction = () => {
    if (!item.isAvailable || missingRequiredGroup) return;

    if (!onAddToCart && !onAddItemsToCart) {
      setSavedFeedback(true);
      return;
    }

    const selectedCustomizations: SelectedCustomizationInput[] = [];
    const selectedOptionLabels: string[] = [];

    for (const group of item.customizations) {
      const optionIds = selectedOptions[group.name] ?? [];
      if (optionIds.length > 0) {
        selectedCustomizations.push({
          groupName: group.name,
          optionIds,
        });
        for (const opt of group.options) {
          if (optionIds.includes(opt.id)) {
            selectedOptionLabels.push(opt.label);
          }
        }
      }
    }

    const payloads: AddToCartSheetPayload[] = [
      {
        item,
        quantity,
        selectedCustomizations,
        selectedOptionLabels,
        unitTotalPaise,
        specialInstructions: specialInstructions.trim() || undefined,
      },
    ];

    for (const companion of selectedCompanions) {
      const requiredCustomizations = buildDefaultRequiredCustomizations(companion);
      const optionLabels: string[] = [];
      let compDelta = 0;
      for (const selection of requiredCustomizations) {
        const group = companion.customizations.find((g) => g.name === selection.groupName);
        const opt = group?.options.find((o) => selection.optionIds.includes(o.id));
        if (opt) {
          optionLabels.push(opt.label);
          compDelta += opt.priceDeltaPaise;
        }
      }

      payloads.push({
        item: companion,
        quantity: 1,
        selectedCustomizations: requiredCustomizations,
        selectedOptionLabels: optionLabels,
        unitTotalPaise: companion.pricePaise + compDelta,
        specialInstructions: isBiryani
          ? `Paired with ${item.name}`
          : isCoffee
            ? `Paired with ${item.name}`
            : undefined,
      });
    }

    if (onAddItemsToCart) {
      onAddItemsToCart(payloads);
    } else if (onAddToCart) {
      for (const payload of payloads) {
        onAddToCart(payload);
      }
    }
    onClose();
  };

  const customizerTitle = isBiryani
    ? 'Royal Biryani Customizer & Meal Builder'
    : isCoffee
      ? 'Barista Coffee Customizer'
      : 'Customize Your Course';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#F6F2EA]/14 bg-[#141513] shadow-2xl sm:rounded-3xl">
        {/* Top Hero Image Frame */}
        <div className="relative h-52 w-full shrink-0 sm:h-60">
          <DishArtwork
            name={item.name}
            categorySlug={item.categorySlug}
            dietaryType={item.dietaryType}
            imageUrl={item.imageUrl}
            variant="smoky-box"
            blendHex="#1C1D1A"
            className="h-full w-full rounded-none"
          />

          <div className="absolute inset-x-4 top-4 z-30 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dish details"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#F6F2EA]/18 bg-[#141513]/80 text-[#F6F2EA] backdrop-blur-md hover:border-[#EB8A32]/50"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              aria-label="Toggle favorite"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#F6F2EA]/18 bg-[#141513]/80 backdrop-blur-md hover:border-[#EB8A32]/50"
            >
              <Heart
                className={`h-4 w-4 ${
                  isFavorite ? 'fill-[#D94E34] text-[#D94E34]' : 'text-[#F6F2EA]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Sheet Body */}
        <div className="-mt-6 relative z-30 flex-1 overflow-y-auto rounded-t-3xl border-t border-[#F6F2EA]/12 bg-[#1C1D1A] p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8A49B]">
            <span>{item.categoryName}</span>
            <span aria-hidden="true">&middot;</span>
            <span className="tabular-nums">{item.prepTimeMinutes} min prep</span>
            {(isBiryani || isCoffee) && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-medium text-[#EB8A32]">
                  {isBiryani ? 'Handi Dum Sealed' : 'Artisan Pour'}
                </span>
              </>
            )}
          </div>

          <div className="mt-2 flex items-start justify-between gap-4">
            <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
              {item.name}
            </h2>
            <span className="shrink-0 text-lg font-bold tabular-nums text-[#EB8A32] sm:text-xl">
              {formatPaiseToINR(unitTotalPaise)}
            </span>
          </div>

          {item.description && (
            <p className="mt-2.5 text-sm leading-relaxed text-[#A8A49B]">{item.description}</p>
          )}

          {/* Customizer Header Banner (Tailored distinctly for Biryani vs Coffee vs Standard) */}
          {(item.customizations.length > 0 || isBiryani || isCoffee) && (
            <div className="mt-5 flex items-center gap-2.5 border-t border-[#F6F2EA]/10 pt-5">
              {isBiryani ? (
                <Flame className="h-4 w-4 shrink-0 text-[#EB8A32]" />
              ) : isCoffee ? (
                <Coffee className="h-4 w-4 shrink-0 text-[#EB8A32]" />
              ) : (
                <Utensils className="h-4 w-4 shrink-0 text-[#EB8A32]" />
              )}
              <p className="text-sm font-semibold text-[#F6F2EA]">{customizerTitle}</p>
            </div>
          )}

          {/* Dish-Level Customization Options */}
          {item.customizations.length > 0 && (
            <div className="mt-4 space-y-5">
              {item.customizations.map((group) => {
                const chosen = selectedOptions[group.name] ?? [];
                const isSingleSelect = group.maxSelect === 1;

                return (
                  <div key={group.name} className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[#A8A49B]">
                      <span className="font-medium text-[#E7E2D8]">{group.name}</span>
                      <span>{group.required ? 'Required' : `Up to ${group.maxSelect}`}</span>
                    </div>

                    {isSingleSelect ? (
                      <div className="flex flex-wrap gap-2">
                        {group.options.map((opt) => {
                          const active = chosen.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => toggleOption(group.name, opt.id, group.maxSelect)}
                              className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-all whitespace-nowrap ${
                                active
                                  ? 'border-[#F6F2EA] bg-[#F6F2EA] text-[#141513]'
                                  : 'border-[#F6F2EA]/14 bg-[#141513] text-[#E7E2D8] hover:border-[#F6F2EA]/30'
                              }`}
                            >
                              {opt.label}
                              {opt.priceDeltaPaise > 0 &&
                                ` (+${formatPaiseToINR(opt.priceDeltaPaise)})`}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {group.options.map((opt) => {
                          const active = chosen.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="switch"
                              aria-checked={active}
                              onClick={() => toggleOption(group.name, opt.id, group.maxSelect)}
                              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-left text-sm transition-colors hover:border-[#F6F2EA]/25"
                            >
                              <div className="pr-3">
                                <span className="text-[#F6F2EA]">{opt.label}</span>
                                {opt.priceDeltaPaise > 0 && (
                                  <span className="ml-2 text-xs tabular-nums text-[#EB8A32]">
                                    +{formatPaiseToINR(opt.priceDeltaPaise)}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                                  active ? 'bg-[#EB8A32]' : 'bg-white/15'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                    active ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Dedicated Biryani Combination Builder (Raita, Salted Onion, Desserts, Drinks) */}
          {isBiryani && biryaniPairings && (
            <div className="mt-6 space-y-5 border-t border-[#F6F2EA]/12 pt-5">
              <div>
                <p className="text-sm font-semibold text-[#F6F2EA]">
                  Complete Your Biryani Combination
                </p>
                <p className="mt-1 text-xs text-[#A8A49B]">
                  Pair with extra raita, salted onion rings, traditional desserts, or digestive
                  drinks — added straight to your order.
                </p>
              </div>

              <PairingGroupBlock
                title="Raita & Salted Onion"
                subtitle="Chilled accompaniments"
                items={biryaniPairings.raitaAndOnion}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
                isBiryaniOnionHint
              />

              <PairingGroupBlock
                title="Royal Desserts"
                subtitle="Sweet finish"
                items={biryaniPairings.desserts}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
              />

              <PairingGroupBlock
                title="Drinks & Lassi"
                subtitle="Refreshers & digestives"
                items={biryaniPairings.drinks}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
              />
            </div>
          )}

          {/* Dedicated Coffee Bar Combination Builder */}
          {isCoffee && coffeePairings && (
            <div className="mt-6 space-y-5 border-t border-[#F6F2EA]/12 pt-5">
              <div>
                <p className="text-sm font-semibold text-[#F6F2EA]">Pair With Your Coffee</p>
                <p className="mt-1 text-xs text-[#A8A49B]">
                  Add warm custards, kulfis, or café bites to enjoy alongside your brew.
                </p>
              </div>

              <PairingGroupBlock
                title="Café Desserts"
                subtitle="Sweet pairings"
                items={coffeePairings.desserts}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
              />

              <PairingGroupBlock
                title="Quick Café Bites"
                subtitle="Crisp small plates"
                items={coffeePairings.bites}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
              />

              <PairingGroupBlock
                title="Extra Shakes & Iced Teas"
                subtitle="For the table"
                items={coffeePairings.drinks}
                selectedCompanionIds={selectedCompanionIds}
                onToggleCompanion={toggleCompanion}
              />
            </div>
          )}

          {(onAddToCart || onAddItemsToCart) && (
            <div className="mt-5 border-t border-[#F6F2EA]/10 pt-4">
              <label
                htmlFor="dish-special-instructions"
                className="block text-xs font-medium text-[#D8D3C9]"
              >
                Special Kitchen Instructions (optional)
              </label>
              <input
                id="dish-special-instructions"
                type="text"
                maxLength={250}
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder={
                  isBiryani
                    ? 'e.g. Extra crispy birista, serve salted onion with lemon'
                    : isCoffee
                      ? 'e.g. Light ice, extra foam, serve cinnamon separately'
                      : 'e.g. Medium spice, serve chutney on side'
                }
                className="mt-1.5 w-full rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-sm text-[#F6F2EA] placeholder:text-[#7E7A72] focus:border-[#EB8A32] focus:outline-none"
              />
            </div>
          )}

          {/* Bottom Stepper & Action */}
          <div className="mt-6 flex flex-col gap-3 border-t border-[#F6F2EA]/10 pt-5 sm:flex-row sm:items-center">
            <div className="flex items-center justify-between gap-3 rounded-full border border-[#F6F2EA]/15 bg-[#141513] px-3 py-1.5 sm:justify-start">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#F6F2EA] hover:bg-white/10"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums text-[#F6F2EA]">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#F6F2EA] hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={!item.isAvailable || Boolean(missingRequiredGroup)}
              onClick={handlePrimaryAction}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#F6F2EA] px-5 py-3 text-sm font-semibold text-[#141513] shadow-[0_8px_24px_rgba(0,0,0,0.4)] transition-colors hover:bg-[#EB8A32] disabled:opacity-40 whitespace-nowrap"
            >
              {onAddToCart || onAddItemsToCart ? (
                <>
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  <span>
                    {!item.isAvailable
                      ? 'Currently Sold Out'
                      : selectedCompanions.length > 0
                        ? `Add + ${selectedCompanions.length} Pairing${selectedCompanions.length > 1 ? 's' : ''}`
                        : 'Add to Cart'}
                  </span>
                  {item.isAvailable && (
                    <span className="tabular-nums">
                      &middot; {formatPaiseToINR(combinedTotalPaise)}
                    </span>
                  )}
                </>
              ) : savedFeedback ? (
                <>
                  <Check className="h-4 w-4 shrink-0" />
                  <span>Scan Table QR to Place Order</span>
                </>
              ) : (
                <>
                  <span>Preview Total</span>
                  <span className="tabular-nums">{formatPaiseToINR(combinedTotalPaise)}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
