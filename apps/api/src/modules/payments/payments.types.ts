import type {
  CreatePaymentCheckoutDto,
  CreateRazorpayPaymentInput,
  FailRazorpayPaymentInput,
  PaymentRecordDto,
  PaymentStatus,
  RefundPaymentInput,
  VerifyPaymentResultDto,
  VerifyRazorpayPaymentInput,
} from '../../../../../packages/shared/src/index.ts';

export type {
  CreatePaymentCheckoutDto,
  CreateRazorpayPaymentInput,
  FailRazorpayPaymentInput,
  PaymentRecordDto,
  PaymentStatus,
  RefundPaymentInput,
  VerifyPaymentResultDto,
  VerifyRazorpayPaymentInput,
};

export interface OrderPaymentTargetRecord {
  id: string;
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  orderNumber: string;
  tableNumber: string | null;
  tableSessionId: string | null;
  tableSessionToken: string | null;
  orderStatus: string;
  paymentStatus: PaymentStatus;
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  tipPaise: number;
  totalPaise: number;
  currency: string;
}

export interface InternalPaymentLookupRecord extends PaymentRecordDto {
  tableSessionId: string | null;
  webhookEventId: string | null;
}

export interface RazorpayWebhookPayload {
  event?: string;
  created_at?: number;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        error_description?: string;
        error_reason?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
      };
    };
  };
}
