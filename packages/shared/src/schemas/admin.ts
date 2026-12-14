import { z } from 'zod';
import type { UserRole } from '../constants/roles.ts';

export const adminAnalyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(90).default(14),
});

export type AdminAnalyticsQueryInput = z.infer<typeof adminAnalyticsQuerySchema>;

export const createDiningTableSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(20),
  label: z.string().trim().max(80).nullable().optional(),
  capacity: z.coerce.number().int().min(1).max(30).default(4),
  isActive: z.boolean().default(true),
});

export type CreateDiningTableInput = z.infer<typeof createDiningTableSchema>;

export const updateDiningTableSchema = z.object({
  label: z.string().trim().max(80).nullable().optional(),
  capacity: z.coerce.number().int().min(1).max(30).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateDiningTableInput = z.infer<typeof updateDiningTableSchema>;

export interface AdminAnalyticsOverviewDto {
  todaySalesPaise: number;
  todayOrdersCount: number;
  totalRevenuePaise: number;
  totalOrdersCount: number;
  activeTablesCount: number;
  pendingOrdersCount: number;
  averageOrderValuePaise: number;
  totalTipsPaise: number;
  cancelledOrdersCount: number;
  cancelledRevenuePaise: number;
  paidRevenuePaise: number;
  refundedPaise: number;
}

export interface RevenueSeriesPointDto {
  bucketKey: string;
  label: string;
  ordersCount: number;
  revenuePaise: number;
  tipsPaise: number;
}

export interface BestSellingDishDto {
  menuItemId: string;
  itemName: string;
  quantitySold: number;
  revenuePaise: number;
  ordersCount: number;
}

export interface PeakHourDto {
  hour: number;
  label: string;
  ordersCount: number;
  revenuePaise: number;
}

export interface CancelledOrderSummaryDto {
  id: string;
  orderNumber: string;
  tableNumber: string | null;
  totalPaise: number;
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface AdminAnalyticsResponseDto {
  overview: AdminAnalyticsOverviewDto;
  dailySales: RevenueSeriesPointDto[];
  weeklySales: RevenueSeriesPointDto[];
  monthlySales: RevenueSeriesPointDto[];
  bestSellingDishes: BestSellingDishDto[];
  peakOrderingHours: PeakHourDto[];
  recentCancelledOrders: CancelledOrderSummaryDto[];
}

export interface StaffMemberDto {
  membershipId: string;
  restaurantId: string;
  userId: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface RestaurantSettingsDto {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  openingHours: Record<string, string> | null;
  currency: string;
  taxRateBps: number;
  serviceChargeBps: number;
  isActive: boolean;
}
