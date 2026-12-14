import { z } from 'zod';
import type { PaymentStatus } from '../constants/orders.ts';

export const createRazorpayPaymentSchema = z.object({
  orderId: z.string().uuid(),
  tipPaise: z.number().int().min(0).max(500_000).optional(),
  sessionToken: z.string().min(8).max(128).optional(),
});

export const verifyRazorpayPaymentSchema = z.object({
  orderId: z.string().uuid(),
  razorpayOrderId: z.string().trim().min(3).max(128),
  razorpayPaymentId: z.string().trim().min(3).max(128),
  razorpaySignature: z.string().trim().min(16).max(256),
  sessionToken: z.string().min(8).max(128).optional(),
});

export const failRazorpayPaymentSchema = z.object({
  orderId: z.string().uuid(),
  razorpayOrderId: z.string().trim().min(3).max(128),
  reason: z.string().trim().max(500).optional(),
  sessionToken: z.string().min(8).max(128).optional(),
});

export const refundPaymentSchema = z.object({
  amountPaise: z.number().int().min(100).max(10_000_000).optional(),
  reason: z.string().trim().max(300).optional(),
});

export type CreateRazorpayPaymentInput = z.infer<typeof createRazorpayPaymentSchema>;
export type VerifyRazorpayPaymentInput = z.infer<typeof verifyRazorpayPaymentSchema>;
export type FailRazorpayPaymentInput = z.infer<typeof failRazorpayPaymentSchema>;
export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;

export interface PaymentRecordDto {
  id: string;
  restaurantId: string;
  orderId: string;
  orderNumber: string;
  tableNumber: string | null;
  provider: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  amountPaise: number;
  tipPaise: number;
  refundedPaise: number;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePaymentCheckoutDto {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  keyId: string;
  amountPaise: number;
  tipPaise: number;
  currency: string;
  restaurantName: string;
  receipt: string;
}

export interface VerifyPaymentResultDto {
  payment: PaymentRecordDto;
  orderPaymentStatus: PaymentStatus;
}
