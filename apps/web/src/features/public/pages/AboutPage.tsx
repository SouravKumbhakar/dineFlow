import { DEFAULT_RESTAURANT } from '@dineflow/shared';
import { Flame, Clock, Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { Button } from '@web/components/ui/button.tsx';

const pillars = [
  {
    icon: Flame,
    title: '01. Charcoal & Copper-Pot Technique',
    copy: 'Whole spices are toasted each morning and ground in-house before simmering in heavy-bottomed copper lagans.',
  },
  {
    icon: Clock,
    title: '02. 24-Hour Patient Extraction',
    copy: 'Signature dals and dum biryanis rest over fading charcoal embers, allowing saffron and cardamom aromatics to deepen naturally.',
  },
  {
    icon: Award,
    title: '03. Seamless Table Hospitality',
    copy: 'Every table pairs vintage hospitality with effortless QR menu exploration and real-time kitchen pacing.',
  },
];

export function AboutPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
      <ParallaxBackdrop />
      <SiteHeader restaurantName={DEFAULT_RESTAURANT.name} />

      <main className="relative z-10 mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#EB8A32]">
          Our Heritage
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold text-[#F6F2EA] sm:text-5xl text-balance">
          A Quiet Tribute to Royal Indian Kitchens
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-[#A8A49B]">
          Founded in Connaught Place, Royal Bistro blends timeless Awadhi and North-Western frontier
          cooking with warm brass lighting, velvet booths, and thoughtful service.
        </p>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EB8A32]/15 text-[#EB8A32]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-serif text-2xl font-semibold text-[#F6F2EA]">
                  {p.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#A8A49B]">{p.copy}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-5 rounded-3xl border border-[#EB8A32]/30 bg-[#1C1D1A] p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA] sm:text-3xl">
              Ready for Dinner?
            </h2>
            <p className="mt-1 text-sm text-[#A8A49B]">
              Explore tonight&apos;s freshly updated seasonal courses.
            </p>
          </div>
          <Button asChild className="rounded-full bg-[#F6F2EA] text-[#141513] hover:bg-[#EB8A32] whitespace-nowrap">
            <Link to="/menu">Browse Menu</Link>
          </Button>
        </div>
      </main>

      <SiteFooter restaurantName={DEFAULT_RESTAURANT.name} />
    </div>
  );
}
