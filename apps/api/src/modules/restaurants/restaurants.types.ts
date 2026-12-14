export interface PublicRestaurantDto {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  openingHours: Record<string, string> | null;
  currency: string;
  taxRateBps: number;
  serviceChargeBps: number;
}
