import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@web/components/ui/button.tsx';

const guestReviews = [
  {
    name: 'Ananya Deshmukh',
    context: 'Weekend Tasting Dinner · Table 4',
    quote:
      'The saffron pastry over the Awadhi dum biryani arrived steaming at our table, and the galouti melted effortlessly.',
  },
  {
    name: 'Rohan Malhotra',
    context: 'Family Celebration · Private Courtyard',
    quote:
      'Twenty-four-hour Dal Royal and charred paneer tikka had a smoky depth rarely matched outside heritage kitchens.',
  },
  {
    name: 'Meera Krishnan',
    context: 'Business Lunch · Window Alcove',
    quote:
      'Ordering right from the table while watching the kitchen pace our courses made the entire afternoon effortless.',
  },
];

export function LowerCreamParallaxSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const vegLayerY = useTransform(scrollYProgress, [0, 1], [50, -60]);
  const herbLayerY = useTransform(scrollYProgress, [0, 1], [80, -90]);
  const cutleryLayerY = useTransform(scrollYProgress, [0, 1], [110, -120]);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-[#FBF8F1] py-24 text-[#241715]"
    >
      {/* Layer 1: Floating vegetables (tomato, garlic, onion rings) */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: vegLayerY }}
        className="pointer-events-none absolute inset-0 will-change-transform"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 90 90"
          className="absolute left-[4%] top-12 h-20 w-20 text-[#B91C1C]/20"
        >
          <circle cx="45" cy="48" r="28" fill="currentColor" />
          <path d="M45 14 L49 24 L58 20 L50 28 L55 34 L45 29 L35 34 L40 28 L32 20 L41 24 Z" fill="#15803D" opacity="0.65" />
        </svg>

        <svg
          viewBox="0 0 90 90"
          className="absolute right-[7%] bottom-14 h-24 w-24 text-[#C59B43]/25"
        >
          <circle cx="45" cy="45" r="28" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="45" cy="45" r="19" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="45" cy="45" r="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </motion.div>

      {/* Layer 2: Floating herbs (coriander & mint sprigs) */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: herbLayerY }}
        className="pointer-events-none absolute inset-0 will-change-transform"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 120 120"
          className="absolute right-[5%] top-16 h-28 w-28 text-[#166534]/20"
        >
          <path d="M22 95 C30 56 58 30 98 22 C88 60 62 88 22 95 Z" fill="currentColor" />
          <path d="M24 92 Q60 58 94 24" stroke="#FBF8F1" strokeWidth="2" fill="none" />
        </svg>
        <svg
          viewBox="0 0 100 100"
          className="hidden md:block absolute left-[7%] bottom-20 h-24 w-24 text-[#15803D]/18"
        >
          <path d="M50 86 V18" stroke="currentColor" strokeWidth="2.5" />
          <ellipse cx="34" cy="54" rx="14" ry="8" transform="rotate(-25 34 54)" fill="currentColor" />
          <ellipse cx="66" cy="44" rx="14" ry="8" transform="rotate(25 66 44)" fill="currentColor" />
          <ellipse cx="50" cy="22" rx="10" ry="12" fill="currentColor" />
        </svg>
      </motion.div>

      {/* Layer 3: Floating spoon, fork & spork */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: cutleryLayerY }}
        className="pointer-events-none absolute inset-0 will-change-transform"
        aria-hidden="true"
      >
        {/* Spoon */}
        <svg
          viewBox="0 0 50 160"
          className="hidden lg:block absolute left-[2%] top-1/3 h-40 w-12 -rotate-12 text-[#5C1624]/18"
        >
          <ellipse cx="25" cy="28" rx="13" ry="20" fill="currentColor" />
          <rect x="22" y="46" width="6" height="104" rx="3" fill="currentColor" />
        </svg>

        {/* Fork */}
        <svg
          viewBox="0 0 50 160"
          className="hidden lg:block absolute right-[3%] top-1/2 h-40 w-12 rotate-12 text-[#5C1624]/18"
        >
          <path
            d="M14 10 V46 C14 56 22 60 22 70 V150 H28 V70 C28 60 36 56 36 46 V10 H31 V42 H27 V10 H23 V42 H19 V10 Z"
            fill="currentColor"
          />
        </svg>

        {/* Spork */}
        <svg
          viewBox="0 0 50 160"
          className="hidden md:block absolute left-[48%] top-6 h-32 w-10 rotate-45 text-[#C59B43]/25"
        >
          <path
            d="M15 10 L18 26 L22 10 L25 26 L28 10 L31 26 L35 10 C37 28 34 48 28 54 V150 H22 V54 C16 48 13 28 15 10 Z"
            fill="currentColor"
          />
        </svg>
      </motion.div>

      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#5C1624]">
              Heritage Kitchen · Fresh Botanicals
            </p>
            <h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#241715] sm:text-5xl text-balance">
              Slow-Simmered Craft, Served Warm at Your Table
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#57453F]">
              From 24-hour coal-simmered lentils to saffron-sealed Awadhi dum biryanis, every
              course at Royal Bistro begins with whole roasted spices, garden herbs, and copper-pot
              discipline.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button
                asChild
                size="lg"
                className="bg-[#5C1624] text-[#FBF8F1] hover:bg-[#49101C]"
              >
                <Link to="/menu">
                  Explore Full Menu
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-[#5C1624]/30 bg-transparent text-[#5C1624] hover:bg-[#5C1624]/5"
              >
                <Link to="/about">Our Story</Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-4 lg:col-span-6">
            {guestReviews.map((review) => (
              <div
                key={review.name}
                className="rounded-xl border border-[#DFD3BA] bg-[#FFFDF8] p-5 shadow-sm"
              >
                <div className="flex items-center gap-1 text-[#C59B43]">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <Star className="h-3.5 w-3.5 fill-current" />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#3B2320]">
                  &ldquo;{review.quote}&rdquo;
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs text-[#6B554E]">
                  <span className="font-semibold text-[#241715]">{review.name}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{review.context}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
