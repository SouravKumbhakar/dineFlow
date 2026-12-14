import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.ts';
import { AppError } from '../../utils/api-response.ts';

export interface CreateGatewayOrderParams {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
}

export interface CreateGatewayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
}

export interface CreateGatewayRefundParams {
  razorpayPaymentId: string;
  amountPaise: number;
  notes?: Record<string, string>;
}

export interface CreateGatewayRefundResult {
  id: string;
  payment_id: string;
  amount: number;
  status: string;
}

function safeHexCompare(expectedHex: string, providedHex: string): boolean {
  const cleanProvided = providedHex.trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(cleanProvided)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(cleanProvided, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

function sanitizeEnvSecret(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  return trimmed.replace(/^['"]+|['"]+$/g, '').trim();
}

function parseRazorpayErrorMessage(rawText: string): { code?: string; description?: string } {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { code?: string; description?: string };
    };
    return {
      code: parsed.error?.code,
      description: parsed.error?.description,
    };
  } catch {
    return {};
  }
}

export class RazorpayClient {
  getKeyCredentials(): { keyId: string; keySecret: string } {
    const keyId = sanitizeEnvSecret(process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID);
    const keySecret = sanitizeEnvSecret(
      process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET
    );

    if (!keyId || !keySecret) {
      throw new AppError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Razorpay payment keys are not configured on the server yet.'
      );
    }

    if (!/^rzp_(test|live)_/i.test(keyId)) {
      throw new AppError(
        503,
        'PAYMENT_GATEWAY_INVALID_KEY',
        'RAZORPAY_KEY_ID must be a valid Razorpay Test (rzp_test_...) or Live (rzp_live_...) key.'
      );
    }

    return { keyId, keySecret };
  }

  getWebhookSecret(): string {
    const secret = sanitizeEnvSecret(
      process.env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_WEBHOOK_SECRET
    );
    if (!secret) {
      throw new AppError(
        503,
        'WEBHOOK_SECRET_NOT_CONFIGURED',
        'Razorpay webhook secret is not configured on the server.'
      );
    }
    return secret;
  }

  verifyCheckoutSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string
  ): boolean {
    const { keySecret } = this.getKeyCredentials();
    const expected = createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    return safeHexCompare(expected, razorpaySignature);
  }

  verifyWebhookSignature(rawBody: Buffer, razorpaySignature: string): boolean {
    const webhookSecret = this.getWebhookSecret();
    const expected = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    return safeHexCompare(expected, razorpaySignature);
  }

  async createOrder(params: CreateGatewayOrderParams): Promise<CreateGatewayOrderResult> {
    const { keyId, keySecret } = this.getKeyCredentials();
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'DineFlow-Server/1.0',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt,
        notes: params.notes,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const parsed = parseRazorpayErrorMessage(errorText);
      const isAccessDenied = parsed.description?.toLowerCase().includes('access denied');

      console.warn(
        `Razorpay createOrder rejected (${response.status}):`,
        parsed.description || parsed.code || 'Gateway rejection'
      );

      if (isAccessDenied) {
        const message = keyId.startsWith('rzp_live_')
          ? 'Razorpay denied order creation for this Live key. Use Test Mode keys (rzp_test_...) in Secrets or complete Razorpay KYC activation and disable IP Whitelisting.'
          : 'Razorpay denied order creation (Access Denied). Check your Razorpay Dashboard to disable IP Whitelisting and ensure Test Mode API keys are active.';
        throw new AppError(502, 'RAZORPAY_ACCESS_DENIED', message);
      }

      throw new AppError(
        502,
        'RAZORPAY_ORDER_FAILED',
        parsed.description
          ? `Razorpay error: ${parsed.description}`
          : 'Unable to initialize payment with Razorpay. Please try again.'
      );
    }

    return (await response.json()) as CreateGatewayOrderResult;
  }

  async createRefund(params: CreateGatewayRefundParams): Promise<CreateGatewayRefundResult> {
    const { keyId, keySecret } = this.getKeyCredentials();
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.razorpayPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'DineFlow-Server/1.0',
        },
        body: JSON.stringify({
          amount: params.amountPaise,
          notes: params.notes ?? {},
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const parsed = parseRazorpayErrorMessage(errorText);
      console.warn(
        `Razorpay createRefund rejected (${response.status}):`,
        parsed.description || parsed.code || 'Gateway rejection'
      );
      throw new AppError(
        502,
        'RAZORPAY_REFUND_FAILED',
        parsed.description
          ? `Razorpay refund error: ${parsed.description}`
          : 'Unable to process refund with Razorpay. Please verify payment state.'
      );
    }

    return (await response.json()) as CreateGatewayRefundResult;
  }
}
