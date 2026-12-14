import { useScroll, useTransform, useReducedMotion, motion } from 'motion/react';

export function ParallaxBackdrop() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();

  const slowGlowY = useTransform(scrollY, [0, 1200], [0, -80]);
  const midBotanicalY = useTransform(scrollY, [0, 1200], [0, -160]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Layer 1: Matte charcoal + warm roasted ember radial depth */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: slowGlowY }}
        className="absolute inset-0 will-change-transform"
      >
        <div className="absolute -left-36 -top-28 h-[520px] w-[520px] rounded-full bg-[#EB8A32]/8 blur-[130px]" />
        <div className="absolute -right-24 top-32 h-[480px] w-[480px] rounded-full bg-[#D94E34]/9 blur-[140px]" />
        <div className="absolute bottom-8 left-1/3 h-[440px] w-[440px] rounded-full bg-[#2B2D28]/35 blur-[130px]" />
      </motion.div>

      {/* Layer 2: Delicate monochrome spice & culinary outlines */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: midBotanicalY }}
        className="absolute inset-0 will-change-transform opacity-[0.14]"
      >
        <svg viewBox="0 0 80 80" className="absolute left-[3%] top-[16%] h-16 w-16 text-[#F6F2EA]">
          <path
            d="M40 6 L47 28 L70 22 L54 40 L70 58 L47 52 L40 74 L33 52 L10 58 L26 40 L10 22 L33 28 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>

        <svg viewBox="0 0 100 100" className="hidden md:block absolute right-[4%] top-[24%] h-20 w-20 text-[#F6F2EA]">
          <path
            d="M20 75 C22 40 50 18 82 18 C80 50 56 76 20 75 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
          />
          <path d="M22 73 Q50 48 80 20" stroke="currentColor" strokeWidth="1.1" fill="none" />
        </svg>
      </motion.div>
    </div>
  );
}
