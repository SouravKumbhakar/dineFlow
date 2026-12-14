import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { UtensilsCrossed } from 'lucide-react';

export function VintageIntroOverlay({ restaurantName }: { restaurantName: string }) {
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem('rb_intro_seen') !== '1';
  });

  useEffect(() => {
    if (!visible) return;
    const timeout = window.setTimeout(
      () => {
        window.sessionStorage.setItem('rb_intro_seen', '1');
        setVisible(false);
      },
      prefersReducedMotion ? 100 : 1050
    );
    return () => window.clearTimeout(timeout);
  }, [visible, prefersReducedMotion]);

  const dismiss = () => {
    window.sessionStorage.setItem('rb_intro_seen', '1');
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0D0907] px-6 text-center"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#F28C28]/45 bg-[#1D1510] text-[#F28C28] shadow-[0_0_40px_rgba(242,140,40,0.25)]">
              <UtensilsCrossed className="h-7 w-7" />
            </div>
            <h2 className="mt-5 font-serif text-4xl font-semibold tracking-wide text-[#FAF4EA]">
              {restaurantName}
            </h2>
            <p className="mt-1.5 text-xs uppercase tracking-[0.26em] text-[#C59B43]">
              Heritage Dining Room
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="mt-8 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Skip intro
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
