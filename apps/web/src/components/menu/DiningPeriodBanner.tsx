import { useEffect, useState } from 'react';
import { Coffee, Clock, Moon, Sun, Sunrise, Utensils } from 'lucide-react';
import {
  ALL_DINING_PERIODS,
  getDiningPeriod,
  getDiningPeriodMetadata,
  type DiningPeriod,
} from '@dineflow/shared';

interface DiningPeriodBannerProps {
  period: DiningPeriod;
  isAuto: boolean;
  onChangePeriod: (period: DiningPeriod | 'auto') => void;
  compact?: boolean;
}

function getPeriodIcon(period: DiningPeriod) {
  switch (period) {
    case 'morning':
      return Sunrise;
    case 'lunch':
      return Sun;
    case 'evening':
      return Coffee;
    case 'night':
      return Moon;
  }
}

export function useLiveDiningPeriod() {
  const [manualPeriod, setManualPeriod] = useState<DiningPeriod | null>(null);
  const [livePeriod, setLivePeriod] = useState<DiningPeriod>(() => getDiningPeriod());

  useEffect(() => {
    const id = window.setInterval(() => {
      setLivePeriod(getDiningPeriod());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const activePeriod = manualPeriod ?? livePeriod;

  const setPeriodSelection = (selection: DiningPeriod | 'auto') => {
    if (selection === 'auto') {
      setManualPeriod(null);
      setLivePeriod(getDiningPeriod());
    } else {
      setManualPeriod(selection);
    }
  };

  return {
    activePeriod,
    livePeriod,
    isAuto: manualPeriod === null,
    setPeriodSelection,
  };
}

export function DiningPeriodBanner({
  period,
  isAuto,
  onChangePeriod,
  compact = false,
}: DiningPeriodBannerProps) {
  const meta = getDiningPeriodMetadata(period);
  const ActiveIcon = getPeriodIcon(period);

  return (
    <div
      className={`rounded-2xl border border-[#F6F2EA]/12 bg-[#1C1D1A] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#EB8A32]">
            <ActiveIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold uppercase tracking-[0.18em]">
              {isAuto ? 'Live Time Preference' : 'Previewing Menu Window'}
            </span>
            <span aria-hidden="true" className="text-[#7E7A72]">
              &middot;
            </span>
            <span className="text-[#D8D3C9] tabular-nums">{meta.timeRangeLabel}</span>
          </div>

          <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
            {meta.headline}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#A8A49B] sm:text-sm">
            {meta.subtitle}
          </p>
        </div>

        {/* Interactive Dining Window Selector */}
        <div
          className="flex flex-wrap items-center gap-1 self-start rounded-xl border border-[#F6F2EA]/12 bg-[#141513] p-1 lg:self-center"
          role="group"
          aria-label="Menu time preference"
        >
          <button
            type="button"
            onClick={() => onChangePeriod('auto')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isAuto
                ? 'bg-[#EB8A32] text-[#141513]'
                : 'text-[#A8A49B] hover:text-[#F6F2EA]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Auto</span>
          </button>

          {ALL_DINING_PERIODS.map((slot) => {
            const SlotIcon = getPeriodIcon(slot);
            const selected = !isAuto && period === slot;
            const slotMeta = getDiningPeriodMetadata(slot);
            return (
              <button
                key={slot}
                type="button"
                onClick={() => onChangePeriod(slot)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[#F6F2EA] text-[#141513]'
                    : period === slot && isAuto
                      ? 'text-[#EB8A32]'
                      : 'text-[#A8A49B] hover:text-[#F6F2EA]'
                }`}
              >
                <SlotIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{slotMeta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!compact && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#F6F2EA]/8 pt-3 text-xs text-[#8F8B82]">
          <span className="inline-flex items-center gap-1.5 text-[#D8D3C9]">
            <Utensils className="h-3.5 w-3.5 text-[#EB8A32]" />
            <span>Top Priorities Right Now:</span>
          </span>
          {meta.priorityCategorySlugs.slice(0, 4).map((slug, idx) => (
            <span key={slug} className="capitalize text-[#A8A49B]">
              {idx > 0 && <span className="mr-4 text-[#5A574F]">&middot;</span>}
              {slug.replace('-', ' & ')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
