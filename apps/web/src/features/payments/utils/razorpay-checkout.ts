import type { CreatePaymentCheckoutDto } from '@dineflow/shared';

interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailurePayload {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (payload: RazorpayFailurePayload) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout SDK. Please check your connection.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function openRazorpayCheckout(
  checkout: CreatePaymentCheckoutDto
): Promise<RazorpaySuccessPayload> {
  await loadRazorpayScript();

  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay Checkout is unavailable in this browser.');
  }

  return new Promise<RazorpaySuccessPayload>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: checkout.keyId,
      amount: checkout.amountPaise,
      currency: checkout.currency,
      name: checkout.restaurantName,
      description: `Order ${checkout.orderNumber}`,
      order_id: checkout.razorpayOrderId,
      theme: {
        color: '#F28C28',
      },
      modal: {
        ondismiss: () => {
          if (!settled) {
            settled = true;
            reject(new Error('Payment window closed before completion.'));
          }
        },
      },
      handler: (response: RazorpaySuccessPayload) => {
        if (!settled) {
          settled = true;
          resolve(response);
        }
      },
    });

    rzp.on('payment.failed', (failure) => {
      if (!settled) {
        settled = true;
        reject(
          new Error(
            failure.error?.description ||
              failure.error?.reason ||
              'Payment declined by bank or card issuer.'
          )
        );
      }
    });

    rzp.open();
  });
}
