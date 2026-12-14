import { useEffect } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface BookingConfirmedTransitionProps {
  tableNumber: string;
  guestCount: number;
  guestName?: string;
  restaurantName?: string;
  onContinueToMenu: () => void;
}

/**
 * Classy, refined "Thank You for Booking" transition card displayed right after a guest
 * confirms their dining table via QR code, smoothly leading into the live food menu.
 */
export function BookingConfirmedTransition({
  tableNumber,
  guestCount,
  guestName,
  restaurantName = 'Royal Bistro',
  onContinueToMenu,
}: BookingConfirmedTransitionProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onContinueToMenu();
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [onContinueToMenu]);

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-3xl border border-[#F6F2EA]/14 bg-[#1C1D1A] p-8 text-center shadow-[0_30px_70px_rgba(0,0,0,0.55)] sm:p-12"
      aria-live="polite"
    >
      {/* Subtle warm radial glow behind checkmark */}
      <div
        className="pointer-events-none absolute left-1/2 top-12 h-44 w-44 -translate-x-1/2 rounded-full bg-[#EB8A32]/14 blur-3xl"
        aria-hidden="true"
      />

      {/* Animated Check Emblem */}
      <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
        {!prefersReducedMotion && (
          <motion.span
            initial={{ scale: 0.6, opacity: 0.7 }}
            animate={{ scale: 1.55, opacity: 0 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-[#EB8A32]/60"
            aria-hidden="true"
          />
        )}
        <motion.div
          initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-[#EB8A32]/45 bg-[#141513] text-[#EB8A32] shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
        >
          <Check className="h-7 w-7 stroke-[2.2]" />
        </motion.div>
      </div>

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-[#EB8A32]">
          {restaurantName} · Table {tableNumber}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#F6F2EA] sm:text-5xl text-balance">
          Thank You for Booking
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#A8A49B] sm:text-base">
          {guestName ? `Welcome, ${guestName}. ` : ''}
          Your table for{' '}
          <strong className="font-semibold tabular-nums text-[#F6F2EA]">
            {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'}
          </strong>{' '}
          is confirmed and ready for your order.
        </p>

        {/* Subtle progress bar indicating automatic transition to menu */}
        <div className="mx-auto mt-7 h-[2px] w-40 overflow-hidden rounded-full bg-[#F6F2EA]/10">
          <motion.div
            initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 3.1, ease: 'linear' }}
            style={{ originX: 0 }}
            className="h-full w-full bg-[#EB8A32]"
          />
        </div>

        <div className="mt-7 flex justify-center">
          <button
            type="button"
            onClick={onContinueToMenu}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#F6F2EA] px-7 py-2.5 text-sm font-semibold text-[#141513] shadow-[0_10px_28px_rgba(0,0,0,0.4)] transition-colors hover:bg-[#EB8A32] whitespace-nowrap"
          >
            <span>Open Menu &amp; Order</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </motion.section>
  );
}
