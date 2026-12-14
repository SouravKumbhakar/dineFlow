import { useQuery } from '@tanstack/react-query';
import { DEFAULT_RESTAURANT } from '@dineflow/shared';
import { ChefHat, LogIn, QrCode, ShieldCheck, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@web/components/ui/badge.tsx';
import { Button } from '@web/components/ui/button.tsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@web/components/ui/card.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { apiRequest } from '@web/lib/api-client.ts';

interface PublicRestaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  phone: string | null;
}

const platformPillars = [
  {
    icon: UtensilsCrossed,
    title: 'Heritage Digital Dining',
    description:
      'Editorial restaurant website, curated seasonal menu catalog, and multi-course presentation for Royal Bistro.',
  },
  {
    icon: QrCode,
    title: 'Secure QR Table Ordering',
    description:
      'Cryptographically verified table tokens enabling seamless table-side browsing, customization, and session ordering.',
  },
  {
    icon: ChefHat,
    title: 'Synchronized Floor & Kitchen',
    description:
      'Real-time order routing across Manager, Kitchen Display, Waiter, and Delivery roles with strict lifecycle transitions.',
  },
  {
    icon: ShieldCheck,
    title: 'Tenant-Isolated Architecture',
    description:
      'Multi-restaurant PostgreSQL data model, role-based access control, and verified payment webhooks.',
  },
];

export function FoundationPage() {
  const { session, activeMembership } = useAuth();
  const { data: restaurant } = useQuery({
    queryKey: ['public-restaurant', DEFAULT_RESTAURANT.slug],
    queryFn: () =>
      apiRequest<PublicRestaurant>(`/restaurants/${DEFAULT_RESTAURANT.slug}`),
  });

  const restaurantName = restaurant?.name ?? DEFAULT_RESTAURANT.name;
  const tagline = restaurant?.tagline ?? DEFAULT_RESTAURANT.tagline;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/80 bg-card/70 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-accent/50 bg-primary text-primary-foreground">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-xl font-bold tracking-wide text-primary">
                {restaurantName}
              </p>
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                Powered by DineFlow
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {session && activeMembership && (
              <Badge variant="default">{activeMembership.role}</Badge>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/login">
                <LogIn className="h-4 w-4" />
                {session ? 'Account' : 'Staff Sign In'}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <section className="mx-auto max-w-3xl text-center">
          <div className="mb-6 flex justify-center">
            <Badge variant="burgundy">Multi-Restaurant Hospitality Platform</Badge>
          </div>
          <h1 className="font-serif text-5xl font-semibold tracking-tight text-foreground sm:text-6xl">
            {restaurantName}
          </h1>
          <p className="mt-4 font-serif text-xl italic text-primary sm:text-2xl">{tagline}</p>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {restaurant?.description ??
              'An intimate vintage dining room celebrating slow-cooked heritage biryanis, charcoal-kissed starters, and bespoke hospitality.'}
          </p>
          {restaurant?.address && (
            <p className="mt-3 text-xs uppercase tracking-[0.15em] text-muted-foreground">
              {restaurant.address}
            </p>
          )}
        </section>

        <section className="mt-16 grid gap-6 sm:grid-cols-2">
          {platformPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Card key={pillar.title} className="border-border/90 bg-card/95">
                <CardHeader>
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-accent/40 bg-secondary text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-2xl">{pillar.title}</CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    {pillar.description}
                  </CardDescription>
                </CardHeader>
                <CardContent />
              </Card>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-border/80 bg-secondary/40">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row">
          <span>DineFlow Hospitality Platform</span>
          <span>Debut Flagship: {restaurantName}</span>
        </div>
      </footer>
    </div>
  );
}
