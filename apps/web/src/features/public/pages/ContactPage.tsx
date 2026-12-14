import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_RESTAURANT } from '@dineflow/shared';
import { CheckCircle2, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { SiteFooter } from '@web/components/layout/SiteFooter.tsx';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { ParallaxBackdrop } from '@web/components/parallax/ParallaxBackdrop.tsx';
import { apiRequest } from '@web/lib/api-client.ts';

interface PublicRestaurant {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  openingHours: Record<string, string> | null;
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const { data: restaurant } = useQuery({
    queryKey: ['public-restaurant', DEFAULT_RESTAURANT.slug],
    queryFn: () => apiRequest<PublicRestaurant>(`/restaurants/${DEFAULT_RESTAURANT.slug}`),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#141513] text-[#F6F2EA]">
      <ParallaxBackdrop />
      <SiteHeader restaurantName={restaurant?.name ?? DEFAULT_RESTAURANT.name} />

      <main className="relative z-10 mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#EB8A32]">
          Visit &amp; Inquiries
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold text-[#F6F2EA] sm:text-5xl">
          Contact {restaurant?.name ?? DEFAULT_RESTAURANT.name}
        </h1>

        <div className="mt-10 grid gap-8 md:grid-cols-12">
          <div className="space-y-5 md:col-span-5">
            <div className="rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-6 space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-[#EB8A32]" />
                <div>
                  <p className="text-sm font-semibold text-[#F6F2EA]">Address</p>
                  <p className="mt-1 text-sm text-[#A8A49B]">
                    {restaurant?.address ?? '14 Heritage Lane, Connaught Place, New Delhi 110001'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 text-[#EB8A32]" />
                <div>
                  <p className="text-sm font-semibold text-[#F6F2EA]">Telephone</p>
                  <p className="mt-1 text-sm text-[#A8A49B]">
                    {restaurant?.phone ?? '+91 11 4500 8900'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 text-[#EB8A32]" />
                <div>
                  <p className="text-sm font-semibold text-[#F6F2EA]">Email</p>
                  <p className="mt-1 text-sm text-[#A8A49B]">
                    {restaurant?.email ?? 'reservations@royalbistro.in'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 text-[#EB8A32]" />
                <div>
                  <p className="text-sm font-semibold text-[#F6F2EA]">Dining Hours</p>
                  <p className="mt-1 text-sm text-[#A8A49B]">
                    Mon–Thu: {restaurant?.openingHours?.mon_thu ?? '12:00 PM - 11:00 PM'}
                  </p>
                  <p className="text-sm text-[#A8A49B]">
                    Fri–Sun: {restaurant?.openingHours?.fri_sun ?? '12:00 PM - 11:45 PM'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="rounded-3xl border border-[#F6F2EA]/10 bg-[#1C1D1A] p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#F6F2EA]">
                Private Dining &amp; Table Inquiries
              </h2>

              {submitted && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Thank you! Our host desk has received your inquiry.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#D8D3C9]">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-sm text-[#F6F2EA] focus:border-[#EB8A32] focus:outline-none"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D8D3C9]">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-sm text-[#F6F2EA] focus:border-[#EB8A32] focus:outline-none"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D8D3C9]">Message</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#F6F2EA]/12 bg-[#141513] px-3.5 py-2.5 text-sm text-[#F6F2EA] focus:border-[#EB8A32] focus:outline-none"
                  placeholder="Preferred date, party size, or dietary requests..."
                />
              </div>

              <button
                type="submit"
                className="rounded-full bg-[#F6F2EA] px-6 py-2.5 text-sm font-semibold text-[#141513] hover:bg-[#EB8A32]"
              >
                Send Inquiry
              </button>
            </form>
          </div>
        </div>
      </main>

      <SiteFooter
        restaurantName={restaurant?.name ?? DEFAULT_RESTAURANT.name}
        address={restaurant?.address}
        phone={restaurant?.phone}
        email={restaurant?.email}
      />
    </div>
  );
}
