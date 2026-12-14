import { z } from 'zod';
import type { OrderStatus, PaymentStatus } from '../constants/orders.ts';

export const selectedCustomizationInputSchema = z.object({
  groupName: z.string().trim().min(1).max(80),
  optionIds: z.array(z.string().trim().min(1).max(60)).max(20),
});

export type SelectedCustomizationInput = z.infer<typeof selectedCustomizationInputSchema>;

export const orderLineItemInputSchema = z.object({
  menuItemId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(20),
  selectedCustomizations: z.array(selectedCustomizationInputSchema).max(10).default([]),
  specialInstructions: z.string().trim().max(250).optional(),
});

export type OrderLineItemInput = z.infer<typeof orderLineItemInputSchema>;

export const createOrderSchema = z.object({
  restaurantSlug: z.string().trim().min(1).max(80).default('royal-bistro'),
  tableToken: z.string().trim().min(8).max(128),
  sessionToken: z.string().trim().min(8).max(128).optional(),
  guestCount: z.coerce.number().int().min(1).max(24).optional(),
  tipPaise: z.coerce.number().int().min(0).max(5_000_000).default(0),
  specialInstructions: z.string().trim().max(500).optional(),
  items: z.array(orderLineItemInputSchema).min(1).max(50),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const updateSessionGuestsSchema = z.object({
  guestCount: z.coerce.number().int().min(1).max(24),
});

export type UpdateSessionGuestsInput = z.infer<typeof updateSessionGuestsSchema>;

export const confirmTableBookingSchema = z.object({
  guestCount: z.coerce.number().int().min(1).max(30).default(2),
  guestName: z.string().trim().max(80).optional(),
});

export type ConfirmTableBookingInput = z.infer<typeof confirmTableBookingSchema>;

export interface OrderTotalsBreakdown {
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  tipPaise: number;
  totalPaise: number;
}

export function calculateOrderTotals(
  subtotalPaise: number,
  taxRateBps: number,
  serviceChargeBps: number,
  tipPaise = 0
): OrderTotalsBreakdown {
  const safeSubtotal = Math.max(0, Math.round(subtotalPaise));
  const safeTip = Math.max(0, Math.round(tipPaise));
  const taxPaise = Math.round((safeSubtotal * taxRateBps) / 10000);
  const serviceChargePaise = Math.round((safeSubtotal * serviceChargeBps) / 10000);
  const totalPaise = safeSubtotal + taxPaise + serviceChargePaise + safeTip;

  return {
    subtotalPaise: safeSubtotal,
    taxPaise,
    serviceChargePaise,
    tipPaise: safeTip,
    totalPaise,
  };
}

export interface PublicRestaurantSummaryDto {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  currency: string;
  taxRateBps: number;
  serviceChargeBps: number;
}

export interface DiningTablePublicDto {
  tableNumber: string;
  label: string | null;
  capacity: number;
}

export interface TableSessionPublicDto {
  id: string;
  sessionToken: string;
  status: 'ACTIVE' | 'CLOSED';
  guestCount: number;
  startedAt: string;
  closedAt: string | null;
}

export interface OrderItemCustomizationSnapshotDto {
  groupName: string;
  optionLabel: string;
  priceDeltaPaise: number;
}

export interface OrderItemDto {
  id: string;
  menuItemId: string;
  itemNameSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  customizationsSnapshot: OrderItemCustomizationSnapshotDto[];
  specialInstructions: string | null;
}

export interface OrderDto {
  id: string;
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  orderNumber: string;
  tableNumber: string | null;
  tableLabel: string | null;
  tableSessionId: string | null;
  orderType: 'DINE_IN' | 'DELIVERY' | 'TAKEAWAY';
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  tipPaise: number;
  totalPaise: number;
  specialInstructions: string | null;
  confirmedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
}

export interface QrTableSessionResolutionDto {
  restaurant: PublicRestaurantSummaryDto;
  table: DiningTablePublicDto;
  session: TableSessionPublicDto;
  activeOrders: OrderDto[];
}

export interface TableSessionOrdersDto {
  restaurant: PublicRestaurantSummaryDto;
  table: DiningTablePublicDto;
  session: TableSessionPublicDto;
  orders: OrderDto[];
}

export interface CreateOrderResultDto {
  order: OrderDto;
  sessionToken: string;
  idempotentReplay: boolean;
}

export interface AdminDiningTableDto {
  id: string;
  restaurantId: string;
  tableNumber: string;
  label: string | null;
  capacity: number;
  qrToken: string;
  tokenRevokedAt: string | null;
  isActive: boolean;
}
